import http from 'k6/http';
import { check, sleep } from 'k6';

// Multi-tenant staging load & noisy-neighbor test.
// Run against staging:
//   k6 run -e BASE_URL=https://gym1.gymflow.it -e EMAIL=admin@gym1.it -e PASSWORD=Secret perf/k6-multitenant.js

export const options = {
  scenarios: {
    steady_staff_traffic: {
      executor: 'ramping-vus',
      startVUs: 1,
      stages: [
        { duration: '30s', target: 15 },
        { duration: '1m', target: 30 },
        { duration: '20s', target: 0 },
      ],
    },
  },
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<500'],
  },
};

const BASE_URL = __ENV.BASE_URL || 'http://localhost:8080';
const EMAIL = __ENV.EMAIL || 'admin@gymflow.it';
const PASSWORD = __ENV.PASSWORD || 'Admin1234!';
const GYM_SLUG = __ENV.GYM_SLUG || 'legion';

export function setup() {
  const res = http.post(`${BASE_URL}/api/auth/login`, JSON.stringify({
    email: EMAIL,
    password: PASSWORD,
  }), {
    headers: { 'Content-Type': 'application/json' },
  });
  check(res, { 'login ok': (r) => r.status === 200 });
  return { cookies: res.cookies };
}

export default function (data) {
  const jar = http.cookieJar();
  if (data.cookies && data.cookies.gf_access && data.cookies.gf_access[0]) {
    jar.set(BASE_URL, 'gf_access', data.cookies.gf_access[0].value);
  }

  const usersRes = http.get(`${BASE_URL}/api/users?page=0&size=20`);
  check(usersRes, { 'users 200': (r) => r.status === 200 });

  const publicRes = http.get(`${BASE_URL}/api/public/booking/${GYM_SLUG}/info`);
  check(publicRes, { 'public booking info 200': (r) => r.status === 200 });

  sleep(0.5);
}
