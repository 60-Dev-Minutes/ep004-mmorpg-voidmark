'use strict';

// ---------------------------------------------------------------------------
// Rate Limiting (in-memory, no external dependencies)
// ---------------------------------------------------------------------------

// Map<string, { count: number, windowStart: number }>
// Keep the general API and stricter endpoint budgets independent.
const rateLimitStore = new Map();
let limiterId = 0;

// Cleanup stale entries every 60 seconds
setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of rateLimitStore) {
    if (now - entry.windowStart > 120_000) {
      rateLimitStore.delete(key);
    }
  }
}, 60_000).unref();

/**
 * Returns an Express middleware that enforces per-IP rate limiting.
 * @param {object} opts
 * @param {number} opts.maxRequests  - max requests within the window (default 60)
 * @param {number} opts.windowMs    - sliding window size in ms (default 60000)
 */
function rateLimit({ maxRequests = 60, windowMs = 60_000 } = {}) {
  const id = ++limiterId;
  return function rateLimitMiddleware(req, res, next) {
    const ip = req.ip || req.socket?.remoteAddress || 'unknown';
    const endpoint = req.method + ':' + req.path.toLowerCase().replace(/\/$/, '');
    const key = id + ':' + ip + ':' + endpoint;
    const now = Date.now();

    let entry = rateLimitStore.get(key);
    if (!entry || now - entry.windowStart > windowMs) {
      entry = { count: 1, windowStart: now };
      rateLimitStore.set(key, entry);
      return next();
    }

    entry.count += 1;

    if (entry.count > maxRequests) {
      const retryAfterSec = Math.ceil((entry.windowStart + windowMs - now) / 1000);
      res.set('Retry-After', String(retryAfterSec));
      return res.status(429).json({
        error: 'Too many requests. Please try again later.',
        retryAfterSeconds: retryAfterSec
      });
    }

    return next();
  };
}

// Pre-built middleware instances for common tiers
const apiRateLimit = rateLimit({ maxRequests: 60, windowMs: 60_000 });
const authRateLimit = rateLimit({ maxRequests: 10, windowMs: 60_000 });

// ---------------------------------------------------------------------------
// Input sanitization helpers
// ---------------------------------------------------------------------------

/**
 * Strip characters that could enable HTML/script injection.
 * Removes < > and encodes & as a safety measure.
 * Returns trimmed string or empty string for falsy input.
 */
function sanitize(str) {
  if (!str) return '';
  return String(str)
    .replace(/[<>]/g, '')
    .replace(/&/g, '&amp;')
    .trim();
}

/**
 * Validate a username string.
 * Rules: 3-20 characters, alphanumeric + underscore only.
 * Returns the validated string or throws.
 */
function validateUsername(raw) {
  const value = sanitize(raw);
  if (value.length < 3 || value.length > 20) {
    throw new Error('Username must be 3-20 characters.');
  }
  if (!/^[a-zA-Z0-9_]+$/.test(value)) {
    throw new Error('Username may only contain letters, numbers, and underscores.');
  }
  return value;
}

/**
 * Validate an email string.
 * Basic format check: non-empty local part, @, domain with dot.
 * Returns the validated string or throws.
 */
function validateEmail(raw) {
  const value = sanitize(raw).toLowerCase();
  if (value.length > 254) {
    throw new Error('Email is too long.');
  }
  // RFC-5321 simplified: local@domain.tld
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
    throw new Error('Invalid email format.');
  }
  return value;
}

/**
 * Validate a clan / character name.
 * Rules: 3-30 characters, letters, numbers, spaces, hyphens, underscores.
 */
function validateDisplayName(raw, label = 'Name') {
  const value = sanitize(raw);
  if (value.length < 3 || value.length > 30) {
    throw new Error(`${label} must be 3-30 characters.`);
  }
  if (!/^[a-zA-Z0-9 _-]+$/.test(value)) {
    throw new Error(`${label} may only contain letters, numbers, spaces, hyphens, and underscores.`);
  }
  return value;
}

/**
 * Validate a positive integer within bounds.
 * @param {*} raw         - value to validate
 * @param {string} label  - field name for error messages
 * @param {number} max    - upper bound (default 1,000,000)
 * Returns the validated integer or throws.
 */
function validatePositiveInt(raw, label = 'Value', max = 1_000_000) {
  const num = Number(raw);
  if (!Number.isInteger(num) || num <= 0) {
    throw new Error(`${label} must be a positive integer.`);
  }
  if (num > max) {
    throw new Error(`${label} exceeds maximum allowed value (${max}).`);
  }
  return num;
}

/**
 * Validate a positive number (int or float) within bounds.
 * @param {*} raw         - value to validate
 * @param {string} label  - field name for error messages
 * @param {number} max    - upper bound (default 1,000,000)
 * Returns the validated number or throws.
 */
function validatePositiveNumber(raw, label = 'Value', max = 1_000_000) {
  const num = Number(raw);
  if (!Number.isFinite(num) || num <= 0) {
    throw new Error(`${label} must be a positive number.`);
  }
  if (num > max) {
    throw new Error(`${label} exceeds maximum allowed value (${max}).`);
  }
  return num;
}

/**
 * Enforce a maximum length on arbitrary string inputs.
 * Returns the sanitized and truncated string.
 */
function validateStringLength(raw, maxLen = 200, label = 'Input') {
  const value = sanitize(raw);
  if (value.length > maxLen) {
    throw new Error(`${label} is too long (max ${maxLen} characters).`);
  }
  return value;
}

// ---------------------------------------------------------------------------
// WebSocket message validation
// ---------------------------------------------------------------------------

const ALLOWED_WS_TYPES = new Set([
  'auth',
  'move',
  'warp',
  'pilot',
  'stoppilot',
  'dock',
  'mine',
  'jump',
  'selectweapon',
  'chat',
  'chathistory',
  'fire',
  'snapshot',
  'upgradeskill',
  'buymodule',
  'removemodule',
  'scannode',
  'abandonquest'
]);

const WS_MAX_MESSAGE_BYTES = 1024; // 1 KB
const WS_RATE_LIMIT_PER_SECOND = 30;

// Map<WebSocket, { count: number, windowStart: number }>
const wsRateLimitStore = new WeakMap();

/**
 * Validate and rate-limit an incoming WebSocket message.
 * Returns { valid: true, message } on success.
 * Returns { valid: false, reason } on failure.
 */
function validateWsMessage(ws, rawData) {
  // --- Payload size check ---
  const rawStr = String(rawData);
  const byteLen = Buffer.byteLength(rawStr, 'utf8');
  if (byteLen > WS_MAX_MESSAGE_BYTES) {
    return { valid: false, reason: `Message too large (${byteLen} bytes, max ${WS_MAX_MESSAGE_BYTES}).` };
  }

  // --- Rate limiting per connection ---
  const now = Date.now();
  let bucket = wsRateLimitStore.get(ws);
  if (!bucket || now - bucket.windowStart > 1000) {
    bucket = { count: 1, windowStart: now };
    wsRateLimitStore.set(ws, bucket);
  } else {
    bucket.count += 1;
    if (bucket.count > WS_RATE_LIMIT_PER_SECOND) {
      return { valid: false, reason: 'WebSocket rate limit exceeded (max 30 messages/second).' };
    }
  }

  // --- JSON parse ---
  let message;
  try {
    message = JSON.parse(rawStr);
  } catch {
    return { valid: false, reason: 'Invalid JSON.' };
  }

  if (typeof message !== 'object' || message === null || Array.isArray(message)) {
    return { valid: false, reason: 'Message must be a JSON object.' };
  }

  // --- Type whitelist ---
  const type = String(message.type || '').toLowerCase();
  if (!type) {
    return { valid: false, reason: 'Missing message type.' };
  }
  if (!ALLOWED_WS_TYPES.has(type)) {
    return { valid: false, reason: `Unknown message type: ${type}` };
  }

  // --- Sanitize string fields commonly sent via WS ---
  if (message.text !== undefined) {
    message.text = sanitize(String(message.text));
  }
  if (message.channel !== undefined) {
    message.channel = sanitize(String(message.channel));
  }
  if (message.sectorCode !== undefined) {
    message.sectorCode = sanitize(String(message.sectorCode));
  }
  if (message.nodeCode !== undefined) {
    message.nodeCode = sanitize(String(message.nodeCode));
  }
  if (message.weaponCode !== undefined) {
    message.weaponCode = sanitize(String(message.weaponCode));
  }
  if (message.targetCode !== undefined) {
    message.targetCode = sanitize(String(message.targetCode));
  }
  if (message.resourceCode !== undefined) {
    message.resourceCode = sanitize(String(message.resourceCode));
  }

  return { valid: true, message };
}

// ---------------------------------------------------------------------------
// Security response headers middleware
// ---------------------------------------------------------------------------

function securityHeaders(_req, res, next) {
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('X-Frame-Options', 'DENY');
  res.set('X-XSS-Protection', '1; mode=block');
  res.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
  // Remove Express fingerprint
  res.removeHeader('X-Powered-By');
  next();
}

// ---------------------------------------------------------------------------
// Exports
// ---------------------------------------------------------------------------

module.exports = {
  // Rate limiting
  rateLimit,
  apiRateLimit,
  authRateLimit,

  // Input validation
  sanitize,
  validateUsername,
  validateEmail,
  validateDisplayName,
  validatePositiveInt,
  validatePositiveNumber,
  validateStringLength,

  // WebSocket
  ALLOWED_WS_TYPES,
  validateWsMessage,

  // Headers
  securityHeaders
};
