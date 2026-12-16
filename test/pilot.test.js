const test = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { spawn, spawnSync } = require('node:child_process');
const { randomBytes } = require('node:crypto');
const WebSocket = require('ws');

const origin = 'https://flight.example.test';
const env = {
  ...process.env,
  PORT: '0',
  PILOT_MODE: '1',
  PUBLIC_ORIGIN: origin,
  MAX_PLAYERS: '1',
  DATABASE_URL: 'postgres://localhost/test',
  PILOT_INVITE: randomBytes(16).toString('hex'),
};

test('pilot configuration fails closed', () => {
  for (const override of [
    { PILOT_INVITE: '' },
    { DATABASE_URL: '' },
    { PUBLIC_ORIGIN: 'http://localhost' },
    { MAX_PLAYERS: '0' },
    { SNAPSHOT_SAVE_MS: '0' },
    { SUBSCRIBER_URL: 'javascript:alert(1)' },
  ]) {
    const result = spawnSync(process.execPath, ['-e', "require('./src/config')"], {
      env: { ...env, ...override },
    });
    assert.equal(result.status, 1);
  }
});

test(
  'private pilot requires invitations and origin, enforces capacity and allows reconnects',
  { timeout: 15000 },
  async (t) => {
    // Exercise real HTTP and WebSockets with no external services or shared database.
    const child = spawn(
      process.execPath,
      [
        '-e',
        `
    const db = require('./src/services/dbService');
    db.init = async () => {};
    db.query = async () => ({rows:[]});
    const http = require('node:http');
    const create = http.createServer;
    http.createServer = (...args) => {
      const server = create(...args);
      server.once('listening', () => process.send(server.address().port));
      return server;
    };
    require('./src/server');
  `,
      ],
      { env, stdio: ['ignore', 'ignore', 'inherit', 'ipc'] },
    );
    const sockets = [];
    t.after(async () => {
      for (const ws of sockets) ws.terminate();
      if (child.exitCode === null) {
        const exit = once(child, 'exit');
        child.kill();
        await exit;
      }
    });
    const [port] = await once(child, 'message');
    const address = '127.0.0.1:' + port;
    const get = async (path, body, token, expected = 200) => {
      const r = await fetch('http://' + address + '/api/' + path, {
        method: body ? 'POST' : 'GET',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: 'Bearer ' + token } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
      });
      assert.equal(r.status, expected, path);
      return r.json();
    };
    const health = await get('health');
    assert.ok(health.inviteOnly && health.lastSaveAt);
    assert.equal(health.capacity, 1);
    assert.ok(!JSON.stringify(health).includes(env.PILOT_INVITE));
    await get('news/subscribe', { email: 'follower@example.test', consent: true });
    await get('register', { email: 'follower@example.test' }, null, 403);
    await get('register', {}, null, 403);
    await get('register', { invite: 'x'.repeat(32) }, null, 403);
    const pilot = async (name) => {
      const { token } = await get(
        'register',
        {
          invite: env.PILOT_INVITE,
          email: name + '@example.test',
          username: name,
          password: 'sample-password',
        },
        null,
        201,
      );
      const { character } = await get('characters', { name, faction: 'AURORA_LEAGUE' }, token, 201);
      return { token, characterId: character.characterId };
    };
    const a = await pilot('TestOne'),
      b = await pilot('TestTwo');
    await get('membership/upgrade', {}, a.token, 403);
    const socket = (site = origin) => {
      const ws = new WebSocket('ws://' + address + '/ws', { origin: site });
      sockets.push(ws);
      return ws;
    };
    const bad = socket('https://another.example.test');
    const [error] = await once(bad, 'error');
    assert.match(error.message, /403/);
    const join = async (auth) => {
      const ws = socket();
      await once(ws, 'message'); // hello
      ws.send(JSON.stringify({ type: 'auth', ...auth }));
      const [message] = await once(ws, 'message');
      return { ws, ...JSON.parse(message) };
    };
    const current = await join(a);
    assert.equal(current.type, 'snapshot');
    const full = await join(b);
    assert.equal(full.type, 'error');
    assert.match(full.payload.message, /server full/);
    const closed = once(current.ws, 'close');
    assert.equal((await join(a)).type, 'snapshot');
    assert.equal((await closed)[0], 4001);
    assert.equal((await get('health')).online, 1);
  },
);
