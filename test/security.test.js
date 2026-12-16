'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const security = require('../src/middleware/security');

// ---------------------------------------------------------------------------
// sanitize()
// ---------------------------------------------------------------------------

describe('sanitize', () => {
  it('strips angle brackets from input', () => {
    assert.equal(security.sanitize('<script>alert(1)</script>'), 'scriptalert(1)/script');
  });

  it('encodes ampersands', () => {
    assert.equal(security.sanitize('foo & bar'), 'foo &amp; bar');
  });

  it('returns empty string for falsy input', () => {
    assert.equal(security.sanitize(null), '');
    assert.equal(security.sanitize(undefined), '');
    assert.equal(security.sanitize(''), '');
  });

  it('trims whitespace', () => {
    assert.equal(security.sanitize('  hello  '), 'hello');
  });
});

// ---------------------------------------------------------------------------
// validateUsername()
// ---------------------------------------------------------------------------

describe('validateUsername', () => {
  it('accepts valid usernames', () => {
    assert.equal(security.validateUsername('player_1'), 'player_1');
    assert.equal(security.validateUsername('AceHunter'), 'AceHunter');
  });

  it('rejects too short usernames', () => {
    assert.throws(() => security.validateUsername('ab'), /3-20 characters/);
  });

  it('rejects too long usernames', () => {
    assert.throws(() => security.validateUsername('a'.repeat(21)), /3-20 characters/);
  });

  it('rejects special characters', () => {
    assert.throws(() => security.validateUsername('player@1'), /letters, numbers, and underscores/);
    assert.throws(() => security.validateUsername('player 1'), /letters, numbers, and underscores/);
  });

  it('strips HTML tags before validation', () => {
    // "<b>ace</b>" becomes "bace/b" after sanitize strips < >, which fails alphanumeric
    assert.throws(() => security.validateUsername('<b>ace</b>'), /letters, numbers, and underscores/);
  });
});

// ---------------------------------------------------------------------------
// validateEmail()
// ---------------------------------------------------------------------------

describe('validateEmail', () => {
  it('accepts valid emails', () => {
    assert.equal(security.validateEmail('test@example.com'), 'test@example.com');
    assert.equal(security.validateEmail('USER@Domain.ORG'), 'user@domain.org');
  });

  it('rejects invalid formats', () => {
    assert.throws(() => security.validateEmail('notanemail'), /Invalid email format/);
    assert.throws(() => security.validateEmail('foo@'), /Invalid email format/);
    assert.throws(() => security.validateEmail('@bar.com'), /Invalid email format/);
  });

  it('rejects overly long emails', () => {
    const longEmail = 'a'.repeat(250) + '@b.co';
    assert.throws(() => security.validateEmail(longEmail), /too long/);
  });
});

// ---------------------------------------------------------------------------
// validateDisplayName()
// ---------------------------------------------------------------------------

describe('validateDisplayName', () => {
  it('accepts valid names', () => {
    assert.equal(security.validateDisplayName('Star Fleet'), 'Star Fleet');
    assert.equal(security.validateDisplayName('Alpha-Bravo_1'), 'Alpha-Bravo_1');
  });

  it('rejects too short or long names', () => {
    assert.throws(() => security.validateDisplayName('ab', 'Clan name'), /3-30 characters/);
    assert.throws(() => security.validateDisplayName('x'.repeat(31), 'Clan name'), /3-30 characters/);
  });

  it('rejects special characters', () => {
    assert.throws(() => security.validateDisplayName('Clan!@#'), /letters, numbers/);
  });
});

// ---------------------------------------------------------------------------
// validatePositiveInt()
// ---------------------------------------------------------------------------

describe('validatePositiveInt', () => {
  it('accepts valid positive integers', () => {
    assert.equal(security.validatePositiveInt(42, 'Amount'), 42);
    assert.equal(security.validatePositiveInt('100', 'Amount'), 100);
  });

  it('rejects zero, negative, and non-integers', () => {
    assert.throws(() => security.validatePositiveInt(0, 'Amount'), /positive integer/);
    assert.throws(() => security.validatePositiveInt(-5, 'Amount'), /positive integer/);
    assert.throws(() => security.validatePositiveInt(3.14, 'Amount'), /positive integer/);
    assert.throws(() => security.validatePositiveInt('abc', 'Amount'), /positive integer/);
  });

  it('rejects values exceeding max', () => {
    assert.throws(() => security.validatePositiveInt(999999999, 'Amount', 1000), /exceeds maximum/);
  });
});

// ---------------------------------------------------------------------------
// validatePositiveNumber()
// ---------------------------------------------------------------------------

describe('validatePositiveNumber', () => {
  it('accepts valid positive numbers', () => {
    assert.equal(security.validatePositiveNumber(3.14, 'Price'), 3.14);
    assert.equal(security.validatePositiveNumber(100, 'Price'), 100);
  });

  it('rejects non-positive or non-finite values', () => {
    assert.throws(() => security.validatePositiveNumber(0, 'Price'), /positive number/);
    assert.throws(() => security.validatePositiveNumber(-1, 'Price'), /positive number/);
    assert.throws(() => security.validatePositiveNumber(Infinity, 'Price'), /positive number/);
    assert.throws(() => security.validatePositiveNumber(NaN, 'Price'), /positive number/);
  });
});

// ---------------------------------------------------------------------------
// validateStringLength()
// ---------------------------------------------------------------------------

describe('validateStringLength', () => {
  it('accepts strings within limit', () => {
    assert.equal(security.validateStringLength('hello', 10), 'hello');
  });

  it('rejects strings exceeding max length', () => {
    assert.throws(() => security.validateStringLength('a'.repeat(201), 200, 'Input'), /too long/);
  });
});

// ---------------------------------------------------------------------------
// validateWsMessage()
// ---------------------------------------------------------------------------

describe('validateWsMessage', () => {
  // Minimal fake WebSocket object for WeakMap keying
  function fakeWs() {
    return {};
  }

  it('accepts valid messages with known types', () => {
    const ws = fakeWs();
    const result = security.validateWsMessage(ws, JSON.stringify({ type: 'pilot', x: 1, y: 0 }));
    assert.equal(result.valid, true);
    assert.equal(result.message.type, 'pilot');
  });

  it('rejects unknown message types', () => {
    const ws = fakeWs();
    const result = security.validateWsMessage(ws, JSON.stringify({ type: 'hackTheServer' }));
    assert.equal(result.valid, false);
    assert.match(result.reason, /Unknown message type/);
  });

  it('rejects oversized messages', () => {
    const ws = fakeWs();
    const big = JSON.stringify({ type: 'chat', text: 'x'.repeat(2000) });
    const result = security.validateWsMessage(ws, big);
    assert.equal(result.valid, false);
    assert.match(result.reason, /too large/i);
  });

  it('rejects invalid JSON', () => {
    const ws = fakeWs();
    const result = security.validateWsMessage(ws, 'not json at all');
    assert.equal(result.valid, false);
    assert.match(result.reason, /Invalid JSON/);
  });

  it('rejects non-object payloads', () => {
    const ws = fakeWs();
    const result = security.validateWsMessage(ws, JSON.stringify([1, 2, 3]));
    assert.equal(result.valid, false);
    assert.match(result.reason, /JSON object/);
  });

  it('rejects messages without a type field', () => {
    const ws = fakeWs();
    const result = security.validateWsMessage(ws, JSON.stringify({ data: 'hello' }));
    assert.equal(result.valid, false);
    assert.match(result.reason, /Missing message type/);
  });

  it('sanitizes string fields in message payload', () => {
    const ws = fakeWs();
    const result = security.validateWsMessage(ws, JSON.stringify({
      type: 'chat',
      text: '<script>alert(1)</script>',
      channel: 'GLOBAL'
    }));
    assert.equal(result.valid, true);
    assert.ok(!result.message.text.includes('<'));
    assert.ok(!result.message.text.includes('>'));
  });

  it('rate limits when too many messages in one second', () => {
    const ws = fakeWs();
    const payload = JSON.stringify({ type: 'snapshot' });

    // Send 30 valid messages (should all pass)
    for (let i = 0; i < 30; i++) {
      const r = security.validateWsMessage(ws, payload);
      assert.equal(r.valid, true, `message ${i + 1} should pass`);
    }

    // 31st should be rejected
    const rejected = security.validateWsMessage(ws, payload);
    assert.equal(rejected.valid, false);
    assert.match(rejected.reason, /rate limit/i);
  });
});

// ---------------------------------------------------------------------------
// Rate limit middleware
// ---------------------------------------------------------------------------

describe('rateLimit middleware', () => {
  function mockReqRes(ip = '127.0.0.1', method = 'GET', path = '/api/test') {
    const req = { ip, method, path };
    let statusCode = 200;
    const headers = {};
    const res = {
      status(code) { statusCode = code; return res; },
      set(key, val) { headers[key] = val; return res; },
      json(data) { res._data = data; return res; },
      _getStatus() { return statusCode; },
      _getHeaders() { return headers; },
    };
    return { req, res };
  }

  it('allows requests under the limit', (_, done) => {
    const limiter = security.rateLimit({ maxRequests: 3, windowMs: 60_000 });
    const { req, res } = mockReqRes('10.0.0.1', 'GET', '/api/unique-test');

    let callCount = 0;
    const next = () => { callCount++; };

    limiter(req, res, next);
    limiter(req, res, next);
    limiter(req, res, next);

    assert.equal(callCount, 3);
    done();
  });

  it('blocks requests over the limit with 429', (_, done) => {
    const limiter = security.rateLimit({ maxRequests: 2, windowMs: 60_000 });
    const { req, res } = mockReqRes('10.0.0.2', 'POST', '/api/unique-test-2');

    let callCount = 0;
    const next = () => { callCount++; };

    limiter(req, res, next);
    limiter(req, res, next);
    limiter(req, res, next); // 3rd should be blocked

    assert.equal(callCount, 2);
    assert.equal(res._getStatus(), 429);
    assert.ok(res._data.error.includes('Too many requests'));
    assert.ok(res._getHeaders()['Retry-After']);
    done();
  });
});
