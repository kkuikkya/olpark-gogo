import test from 'node:test';
import assert from 'node:assert/strict';
import { validPosition, normalizeRoute, routeRequest } from '../lib/routes.js';

const keys = { NAVER_MAP_CLIENT_ID: 'test', NAVER_MAP_CLIENT_SECRET: 'test' };
const post = (body, origin = 'https://example.test') =>
  new Request('https://example.test/api/routes', {
    method: 'POST',
    headers: { Origin: origin },
    body: JSON.stringify(body),
  });
async function withFetch(mock, fn) {
  const original = globalThis.fetch;
  globalThis.fetch = mock;
  try {
    await fn();
  } finally {
    globalThis.fetch = original;
  }
}

test('위치 값 검증', () => {
  assert.equal(validPosition({ lat: 37.5, lng: 127 }), true);
  assert.equal(validPosition({ lat: Infinity, lng: 127 }), false);
  assert.equal(validPosition({ lat: '37.5', lng: 127 }), false);
  assert.equal(validPosition({ lat: 0, lng: 0 }), false);
  assert.equal(validPosition(null), false);
});

test('네이버 응답의 시간과 경로 정규화', () => {
  const r = normalizeRoute({
    code: 0,
    route: {
      traoptimal: [
        {
          summary: { duration: 601000, distance: 3000 },
          path: [
            [127, 37],
            [127.1, 37.1],
          ],
        },
      ],
    },
  });
  assert.equal(r.minutes, 11);
  assert.deepEqual(r.geometry, [
    [127, 37],
    [127.1, 37.1],
  ]);
  assert.throws(() => normalizeRoute({ code: 1 }));
});

test('위치는 같은 사이트의 POST로만 처리하고 서버 키 미설정 안내', async () => {
  const r = await routeRequest(post({ lat: 37.5, lng: 127 }), {});
  assert.equal(r.status, 503);
  assert.equal((await r.json()).error, 'KEY_REQUIRED');
  assert.equal((await routeRequest(post({ lat: 37.5, lng: 127 }, 'https://evil.test'), keys)).status, 403);
  assert.equal((await routeRequest(post({ lat: 1, lng: 1 }), keys)).status, 400);
});

test('네이버 인증 실패를 경로 없음으로 숨기지 않음', async () => {
  await withFetch(
    async () => new Response('', { status: 403 }),
    async () => {
      const env = {
        ...keys,
        NAVER_ROUTE_DESTINATIONS_JSON: JSON.stringify([
          { id: 'park-south', lat: 37.515, lng: 127.124, verified: true },
        ]),
      };
      assert.equal(
        (await (await routeRequest(post({ lat: 37.5, lng: 127 }), env)).json()).error,
        'NAVER_AUTH',
      );
    },
  );
});

test('왕복 경로를 합산하고 검증되지 않은 목적지를 제외', async () => {
  let calls = 0;
  const route = {
    code: 0,
    route: { traoptimal: [{ summary: { duration: 600000, distance: 3000 }, path: [] }] },
  };
  await withFetch(
    async () => {
      calls++;
      return new Response(JSON.stringify(route));
    },
    async () => {
      const env = {
        ...keys,
        NAVER_ROUTE_DESTINATIONS_JSON: JSON.stringify([
          { id: 'park-south', lat: 37.515, lng: 127.124, verified: true },
          { id: 'hub-0', lat: 37.538, lng: 127.125, verified: false },
        ]),
      };
      const data = await (await routeRequest(post({ lat: 37.5, lng: 127 }), env)).json();
      assert.equal(data.direct.driveMinutes, 20);
      assert.equal(data.hubs.length, 0);
      assert.equal(calls, 2);
    },
  );
});
