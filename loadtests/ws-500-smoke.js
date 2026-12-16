import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  vus: 50,
  duration: '60s',
  thresholds: {
    http_req_duration: ['p(95)<400'],
    http_req_failed: ['rate<0.02']
  }
};

const BASE_URL = __ENV.BASE_URL || 'http://localhost:4173';

function randomId() {
  return Math.random().toString(36).slice(2, 10);
}

export default function () {
  const id = randomId();
  const reg = http.post(
    `${BASE_URL}/api/register`,
    JSON.stringify({
      email: `load-${id}@example.com`,
      username: `load_${id}`,
      password: 'Password123'
    }),
    { headers: { 'Content-Type': 'application/json' } }
  );

  check(reg, { 'register status 201': (r) => r.status === 201 });
  if (reg.status !== 201) {
    sleep(1);
    return;
  }

  const token = reg.json('token');
  const create = http.post(
    `${BASE_URL}/api/characters`,
    JSON.stringify({ name: `Pilot${id.slice(0, 4)}`, faction: 'AURORA_LEAGUE' }),
    {
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      }
    }
  );

  check(create, { 'create character status 201': (r) => r.status === 201 });

  const me = http.get(`${BASE_URL}/api/me`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  check(me, { 'me status 200': (r) => r.status === 200 });

  sleep(1);
}
