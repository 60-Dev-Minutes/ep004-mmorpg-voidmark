import http from 'k6/http';
import ws from 'k6/ws';
import { check, sleep } from 'k6';
import { Counter, Rate, Trend } from 'k6/metrics';

const TARGET_VUS = Number(__ENV.TARGET_VUS || 500);
const HOLD_SECONDS = Number(__ENV.HOLD_SECONDS || 180);
const WARMUP_SECONDS = Number(__ENV.WARMUP_SECONDS || 90);
const RAMP_DOWN_SECONDS = Number(__ENV.RAMP_DOWN_SECONDS || 60);
const SESSION_SECONDS = Number(__ENV.SESSION_SECONDS || 55);

export const options = {
  scenarios: {
    realtime: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: `${WARMUP_SECONDS}s`, target: TARGET_VUS },
        { duration: `${HOLD_SECONDS}s`, target: TARGET_VUS },
        { duration: `${RAMP_DOWN_SECONDS}s`, target: 0 }
      ],
      gracefulRampDown: '10s'
    }
  },
  thresholds: {
    checks: ['rate>0.98'],
    http_req_failed: ['rate<0.02'],
    ws_auth_success_rate: ['rate>0.98'],
    ws_message_error_rate: ['rate<0.02'],
    ws_session_ms: ['p(95)<70000'],
    ws_tick_lag_ms: ['p(95)<900']
  }
};

const wsAuthSuccessRate = new Rate('ws_auth_success_rate');
const wsMessageErrorRate = new Rate('ws_message_error_rate');
const wsSessionMs = new Trend('ws_session_ms');
const wsTickLagMs = new Trend('ws_tick_lag_ms');
const wsTickCount = new Counter('ws_tick_count');
const wsSnapshotCount = new Counter('ws_snapshot_count');

const BASE_URL = (__ENV.BASE_URL || 'http://localhost:4173').replace(/\/$/, '');
const WS_URL = toWebSocketUrl(BASE_URL);

function toWebSocketUrl(baseUrl) {
  if (baseUrl.startsWith('https://')) {
    return `wss://${baseUrl.slice('https://'.length)}/ws`;
  }
  if (baseUrl.startsWith('http://')) {
    return `ws://${baseUrl.slice('http://'.length)}/ws`;
  }
  return `ws://${baseUrl}/ws`;
}

function uniqueIdentity() {
  const vu = __VU;
  const iter = __ITER;
  const nonce = Math.floor(Math.random() * 1e9);
  return `vu${vu}_it${iter}_${nonce}`;
}

function registerAndCreateCharacter() {
  const id = uniqueIdentity();
  const email = `load-${id}@example.com`;
  const username = `load_${id}`;
  const password = 'Password123';

  const register = http.post(
    `${BASE_URL}/api/register`,
    JSON.stringify({ email, username, password }),
    { headers: { 'Content-Type': 'application/json' } }
  );

  const regOk = check(register, {
    'register status is 201': (r) => r.status === 201,
    'register has token': (r) => Boolean(r.json('token'))
  });

  if (!regOk) {
    return null;
  }

  const token = register.json('token');
  const create = http.post(
    `${BASE_URL}/api/characters`,
    JSON.stringify({ name: `Pilot_${__VU}_${__ITER}`, faction: 'AURORA_LEAGUE' }),
    {
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      }
    }
  );

  const createOk = check(create, {
    'create character status is 201': (r) => r.status === 201
  });

  if (!createOk) {
    return null;
  }

  const me = http.get(`${BASE_URL}/api/me`, {
    headers: { Authorization: `Bearer ${token}` }
  });

  const meOk = check(me, {
    'me status is 200': (r) => r.status === 200
  });

  if (!meOk) {
    return null;
  }

  const characterId = Number(me.json('characters.0.characterId'));
  if (!Number.isFinite(characterId) || characterId <= 0) {
    return null;
  }

  return { token, characterId };
}

export default function () {
  const session = registerAndCreateCharacter();
  if (!session) {
    sleep(1);
    return;
  }

  const startedAt = Date.now();
  let authAcked = false;
  let tickSeen = false;

  const response = ws.connect(WS_URL, {}, (socket) => {
    socket.on('open', () => {
      socket.send(
        JSON.stringify({
          type: 'auth',
          token: session.token,
          characterId: session.characterId
        })
      );
    });

    socket.on('message', (data) => {
      let message;
      try {
        message = JSON.parse(data);
      } catch (_error) {
        wsMessageErrorRate.add(1);
        return;
      }

      const type = String(message.type || '').toLowerCase();

      if (type === 'error') {
        wsMessageErrorRate.add(1);
        return;
      }

      wsMessageErrorRate.add(0);

      if (type === 'snapshot') {
        authAcked = true;
        wsSnapshotCount.add(1);
      }

      if (type === 'tick') {
        tickSeen = true;
        wsTickCount.add(1);
        const now = Date.now();
        const serverNow = Number(message.payload?.now || now);
        const lag = Math.max(0, now - serverNow);
        wsTickLagMs.add(lag);
      }
    });

    socket.setInterval(() => {
      // Keep pilot input active to simulate real movement traffic.
      const phase = (Date.now() / 1000) % (Math.PI * 2);
      const x = Math.cos(phase);
      const y = Math.sin(phase);
      socket.send(JSON.stringify({ type: 'pilot', x, y }));
    }, 350);

    socket.setInterval(() => {
      socket.send(JSON.stringify({ type: 'chathistory', channel: 'SECTOR', limit: 25 }));
    }, 5000);

    socket.setInterval(() => {
      socket.send(JSON.stringify({ type: 'chat', channel: 'SECTOR', text: `load ping ${__VU}:${__ITER}` }));
    }, 11000);

    socket.setTimeout(() => {
      socket.send(JSON.stringify({ type: 'stoppilot' }));
      socket.close();
    }, SESSION_SECONDS * 1000);
  });

  check(response, {
    'ws handshake status 101': (r) => r && r.status === 101
  });

  wsAuthSuccessRate.add(authAcked && tickSeen ? 1 : 0);
  wsSessionMs.add(Date.now() - startedAt);

  sleep(0.25);
}
