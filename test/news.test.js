const { test } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const db = require('../src/services/dbService');
const { normalizeEmail } = require('../src/services/newsService');
const { createApp } = require('../src/http/app');

test('news email normalization preserves tags and rejects ambiguous input', () => {
  assert.equal(normalizeEmail('  Star.Pilot+Alpha@Dev.Example.org '), 'star.pilot+alpha@dev.example.org');
  for (const value of [
    null,
    {},
    ['a@b.co'],
    'a@@b.cc',
    'm..e@site.co',
    'x@.org',
    'a@b',
    'x@-b.org',
    '<tag>@b.com',
    'foo@b.c\nBcc:all',
    'a'.repeat(65) + '@test.net',
  ]) {
    assert.equal(normalizeEmail(value), null);
  }
});

async function fixture(t) {
  const app = createApp(() => Date.now());
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const base = 'http://127.0.0.1:' + server.address().port + '/api/news/';
  return (path, body) =>
    fetch(
      base + path,
      body === undefined
        ? {}
        : {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          },
    );
}

test('news is opt-in, idempotent and separate from accounts, with no public list or token leaks', async (t) => {
  const post = await fixture(t);
  const rows = new Map();
  t.mock.method(db, 'isEnabled', () => true);
  t.mock.method(db, 'query', async (sql, [key, value]) => {
    if (sql.startsWith('DELETE')) {
      for (const [email, token] of rows) if (token === key) rows.delete(email);
    } else {
      assert.match(sql, /INSERT INTO project_news.*ON CONFLICT.*DO NOTHING/);
      if (!rows.has(key)) rows.set(key, value);
    }
  });
  const email = 'pilot+news@example.test';
  assert.equal((await post('subscribe', { email })).status, 400);
  assert.equal((await post('subscribe', { email, consent: 'false' })).status, 400);
  assert.equal(rows.size, 0);
  for (const address of [email, email.toUpperCase()]) {
    const r = await post('subscribe', { email: address, consent: true });
    assert.equal(r.status, 200);
    assert.equal(r.headers.get('cache-control'), 'no-store');
    assert.deepEqual(await r.json(), { ok: true });
  }
  assert.equal(rows.size, 1);
  const token = rows.get(email);
  assert.match(token, /^[a-f0-9]{64}$/);
  assert.equal((await post('')).status, 404);
  assert.equal((await post('unsubscribe')).status, 404);
  assert.equal((await post('unsubscribe', { email })).status, 400);
  await post('unsubscribe', { token: '0'.repeat(64) });
  assert.equal(rows.size, 1);
  assert.equal((await post('unsubscribe', { token })).status, 200);
  assert.equal(rows.size, 0);
});

test('news limits input and reports database failures without echoing details', async (t) => {
  const post = await fixture(t);
  const form = { email: 'pilot@example.org', consent: true };
  t.mock.method(db, 'isEnabled', () => false);
  assert.equal((await post('subscribe', form)).status, 503);
  db.isEnabled.mock.mockImplementation(() => true);
  t.mock.method(db, 'query', async () => {
    throw Error(form.email);
  });
  const failure = await post('subscribe', form);
  assert.equal(failure.status, 503);
  assert.ok(!(await failure.text()).includes(form.email));
  assert.equal((await post('subscribe', { email: 'a'.repeat(2200) })).status, 413);
  assert.equal((await post('subscribe/', {})).status, 400);
  assert.equal((await post('subscribe/', {})).status, 400);
  const response = await post('SUBSCRIBE', {});
  assert.equal(response.status, 429);
  assert.ok(response.headers.has('retry-after'));
});
