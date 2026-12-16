const crypto = require('crypto');
const { promisify } = require('util');
const { sessionTtlMs } = require('../config');
const { state, createAccountId } = require('./store');
const dbPersistenceService = require('./dbPersistenceService');

const scrypt = promisify(crypto.scrypt);

function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

function normalizeUsername(username) {
  return String(username || '').trim();
}

function validateCredentials({ email, username, password }) {
  if (!email || !email.includes('@')) {
    throw new Error('Valid email is required.');
  }

  if (!username || username.length < 3 || username.length > 24) {
    throw new Error('Username must be 3-24 characters.');
  }

  if (!password || password.length < 8) {
    throw new Error('Password must be at least 8 characters.');
  }
}

async function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const key = await scrypt(password, salt, 64);
  return `${salt}:${key.toString('hex')}`;
}

async function verifyPassword(password, encodedHash) {
  const [salt, keyHex] = String(encodedHash || '').split(':');
  if (!salt || !keyHex) {
    return false;
  }

  const derived = await scrypt(password, salt, 64);
  const stored = Buffer.from(keyHex, 'hex');
  return crypto.timingSafeEqual(derived, stored);
}

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function sanitizeAccount(account) {
  return {
    accountId: account.accountId,
    email: account.email,
    username: account.username,
    membership: account.membership,
    createdAt: account.createdAt,
    lastLoginAt: account.lastLoginAt
  };
}

function createSession(accountId) {
  const rawToken = crypto.randomBytes(24).toString('hex');
  const tokenHash = hashToken(rawToken);
  state.sessions.set(tokenHash, {
    accountId,
    expiresAt: Date.now() + sessionTtlMs
  });

  return rawToken;
}

async function register({ email, username, password }) {
  validateCredentials({ email, username, password });

  const normalizedEmail = normalizeEmail(email);
  const normalizedUsername = normalizeUsername(username);

  if (state.accountsByEmail.has(normalizedEmail)) {
    throw new Error('Email is already in use.');
  }

  if (state.accountsByUsername.has(normalizedUsername.toLowerCase())) {
    throw new Error('Username is already in use.');
  }

  const passwordHash = await hashPassword(password);
  // A simultaneous sign-up may have reserved the identity during hashing.
  if (state.accountsByEmail.has(normalizedEmail) || state.accountsByUsername.has(normalizedUsername.toLowerCase())) {
    throw new Error('Email or username is already in use.');
  }
  const account = {
    accountId: createAccountId(),
    email: normalizedEmail,
    username: normalizedUsername,
    passwordHash,
    membership: { tier: 'FREE', expiresAt: null },
    createdAt: Date.now(),
    lastLoginAt: Date.now()
  };

  state.accounts.set(account.accountId, account);
  state.accountsByEmail.set(normalizedEmail, account.accountId);
  state.accountsByUsername.set(normalizedUsername.toLowerCase(), account.accountId);

  const token = createSession(account.accountId);

  // Persist account to DB — awaited; if DB fails, roll back in-memory state
  try {
    await dbPersistenceService.saveAccount(account);
  } catch (err) {
    // Roll back in-memory state so the user can retry registration
    state.accounts.delete(account.accountId);
    state.accountsByEmail.delete(normalizedEmail);
    state.accountsByUsername.delete(normalizedUsername.toLowerCase());
    const tokenHash = hashToken(token);
    state.sessions.delete(tokenHash);
    throw new Error('Registration failed: could not save account. Please try again.');
  }

  const tokenHash = hashToken(token);
  const session = state.sessions.get(tokenHash);
  if (session) {
    dbPersistenceService.saveSession(tokenHash, session).catch((saveErr) => {
      console.error('Failed to persist session after register:', saveErr.message || saveErr);
    });
  }

  return {
    token,
    account: sanitizeAccount(account)
  };
}

async function login({ identity, password }) {
  const normalizedIdentity = String(identity || '').trim();
  if (!normalizedIdentity || !password) {
    throw new Error('Identity and password are required.');
  }

  const accountId = normalizedIdentity.includes('@')
    ? state.accountsByEmail.get(normalizedIdentity.toLowerCase())
    : state.accountsByUsername.get(normalizedIdentity.toLowerCase());

  if (!accountId) {
    throw new Error('Invalid credentials.');
  }

  const account = state.accounts.get(accountId);
  if (!account) {
    throw new Error('Account not found.');
  }

  const valid = await verifyPassword(password, account.passwordHash);
  if (!valid) {
    throw new Error('Invalid credentials.');
  }

  account.lastLoginAt = Date.now();
  const token = createSession(account.accountId);

  // Fire-and-forget: persist updated lastLoginAt and the new session
  dbPersistenceService.saveAccount(account).catch((err) => {
    console.error('Failed to persist account after login:', err.message || err);
  });
  const tokenHash = hashToken(token);
  const session = state.sessions.get(tokenHash);
  if (session) {
    dbPersistenceService.saveSession(tokenHash, session).catch((err) => {
      console.error('Failed to persist session after login:', err.message || err);
    });
  }

  return {
    token,
    account: sanitizeAccount(account)
  };
}

function getAccountByToken(token) {
  if (!token) {
    return null;
  }

  const tokenHash = hashToken(token);
  const session = state.sessions.get(tokenHash);
  if (!session) {
    return null;
  }

  if (session.expiresAt < Date.now()) {
    state.sessions.delete(tokenHash);
    return null;
  }

  return state.accounts.get(session.accountId) || null;
}

module.exports = {
  register,
  login,
  getAccountByToken,
  sanitizeAccount
};
