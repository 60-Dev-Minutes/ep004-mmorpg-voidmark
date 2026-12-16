import ws from 'k6/ws';
import { check } from 'k6';
import { Rate, Trend, Counter } from 'k6/metrics';
import { SharedArray } from 'k6/data';
const pilots = new SharedArray('sessions', () => JSON.parse(open('./pilots.json')));
const seconds = Number(__ENV.SESSION_SECONDS || 45);
const received = new Counter('game_ticks');
const authenticated = new Rate('authenticated');
const tickGap = new Trend('tick_gap_ms', true);
const inputLatency = new Trend('input_ack_ms', true);
const errors = new Counter('game_errors');
export const options = {
  scenarios: {
    flight: {
      executor: 'per-vu-iterations',
      vus: pilots.length,
      iterations: 1,
      maxDuration: seconds + 40 + 's',
    },
  },
  thresholds: {
    authenticated: ['rate==1'],
    game_errors: ['count==0'],
    tick_gap_ms: ['p(95)<350'],
    input_ack_ms: ['p(95)<300'],
    checks: ['rate>0.99'],
  },
};
export default function () {
  let ready = false,
    last = 0,
    ticks = 0,
    moved = false;
  const pending = [];
  const response = ws.connect('ws://host.docker.internal:4198/ws', {}, (socket) => {
    socket.on('open', () => socket.send(JSON.stringify({ type: 'auth', ...pilots[__VU - 1] })));
    socket.on('message', (raw) => {
      const { type, payload } = JSON.parse(raw);
      if (type === 'snapshot') {
        ready = payload.character.characterId === pilots[__VU - 1].characterId;
        if (ready) socket.send(JSON.stringify({ type: 'chathistory', channel: 'SECTOR' }));
      }
      if (type === 'error') errors.add(1);
      if (type === 'pilotResult' && pending.length) inputLatency.add(Date.now() - pending.shift());
      if (type === 'tick') {
        if (last) tickGap.add(Date.now() - last);
        last = Date.now();
        if (Math.abs(payload.characterRealtime?.position?.z || 0) > 0) moved = true;
        ticks++;
        received.add(1);
      }
    });
    socket.on('error', () => errors.add(1));
    socket.setInterval(() => {
      if (!ready) return;
      const t = Date.now() / 3400 + __VU;
      pending.push(Date.now());
      socket.send(
        JSON.stringify({ type: 'pilot', x: Math.sin(t), y: Math.cos(t), z: 0.42 * Math.cos(2 * t) }),
      );
    }, 400);
    socket.setTimeout(
      () => {
        if (ready) socket.send(JSON.stringify({ type: 'chat', channel: 'SECTOR', text: 'Flight ' + __VU }));
      },
      2000 + __VU * 5,
    );
    socket.setTimeout(() => socket.close(), seconds * 1000);
  });
  errors.add(0);
  authenticated.add(ready);
  check(response, {
    'WS 101': (r) => r && r.status === 101,
    '3D movement': () => moved,
    'at least 4 ticks/sec': () => ticks >= seconds * 4,
  });
}
