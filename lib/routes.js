import { hubs } from '../web/engine.js';

// 경로를 조회할 목적지. 좌표는 NAVER_ROUTE_DESTINATIONS_JSON 환경변수에서 id로 찾습니다.
const ROUTE_DESTINATIONS = [
  { id: 'park-south', name: '올림픽공원 남2문주차장', kind: 'park' },
  ...hubs.map((h) => ({ id: h.id, name: h.name, kind: 'hub' })),
];
const KNOWN_ERRORS = [
  'NAVER_AUTH',
  'NAVER_UNAVAILABLE',
  'DESTINATION_UNVERIFIED',
  'NO_PARK_ROUTE',
  'NO_ROUTE',
  'TIMEOUT',
];

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });

export function validPosition(p) {
  return (
    !!p &&
    typeof p.lat === 'number' &&
    typeof p.lng === 'number' &&
    Number.isFinite(p.lat) &&
    Number.isFinite(p.lng) &&
    p.lat >= 33 &&
    p.lat <= 39 &&
    p.lng >= 124 &&
    p.lng <= 132
  );
}

async function naverJson(url, env) {
  const r = await fetch(url, {
    headers: {
      'x-ncp-apigw-api-key-id': env.NAVER_MAP_CLIENT_ID,
      'x-ncp-apigw-api-key': env.NAVER_MAP_CLIENT_SECRET,
    },
    signal: AbortSignal.timeout(10000),
  }).catch((e) => {
    throw new Error(e.name === 'TimeoutError' ? 'TIMEOUT' : 'NAVER_UNAVAILABLE');
  });
  if (!r.ok) throw new Error(r.status === 401 || r.status === 403 ? 'NAVER_AUTH' : 'NAVER_UNAVAILABLE');
  return r.json();
}

function destinations(env) {
  let configured;
  try {
    configured = JSON.parse(env.NAVER_ROUTE_DESTINATIONS_JSON || '[]');
  } catch {
    throw new Error('DESTINATION_UNVERIFIED');
  }
  if (!Array.isArray(configured)) throw new Error('DESTINATION_UNVERIFIED');
  const found = ROUTE_DESTINATIONS.flatMap((target) => {
    const matches = configured.filter((p) => p.id === target.id && validPosition(p) && p.verified === true);
    return matches.length === 1 ? [{ ...target, lat: matches[0].lat, lng: matches[0].lng }] : [];
  });
  if (!found.some((p) => p.kind === 'park')) throw new Error('DESTINATION_UNVERIFIED');
  return found;
}

export function normalizeRoute(data) {
  const r = data.route?.traoptimal?.[0];
  if (data.code !== 0 || !r || !Number.isFinite(r.summary?.duration) || r.summary.duration < 0)
    throw new Error('NO_ROUTE');
  const geometry = (r.path || []).filter(
    (p) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite),
  );
  return { minutes: Math.ceil(r.summary.duration / 60000), distance: r.summary.distance, geometry };
}

async function driving(from, to, env) {
  const p = new URLSearchParams({
    start: from.lng + ',' + from.lat,
    goal: to.lng + ',' + to.lat,
    option: 'traoptimal',
  });
  return normalizeRoute(await naverJson('https://maps.apigw.ntruss.com/map-direction/v1/driving?' + p, env));
}

// 같은 사이트에서 보낸 요청인지 확인 (프록시 뒤에서도 동작하도록 host로 비교)
function sameOrigin(request) {
  const origin = request.headers.get('Origin');
  if (!origin) return false;
  const host =
    request.headers.get('x-forwarded-host') || request.headers.get('host') || new URL(request.url).host;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export async function routeRequest(request, env) {
  if (request.method !== 'POST') return json({ error: 'METHOD_NOT_ALLOWED' }, 405);
  if (!sameOrigin(request)) return json({ error: 'ORIGIN_NOT_ALLOWED' }, 403);
  if (!env.NAVER_MAP_CLIENT_ID || !env.NAVER_MAP_CLIENT_SECRET) return json({ error: 'KEY_REQUIRED' }, 503);

  let position;
  try {
    const text = await request.text();
    position = text.length <= 200 ? JSON.parse(text) : null;
  } catch {
    position = null;
  }
  if (!validPosition(position)) return json({ error: 'INVALID_POSITION' }, 400);

  try {
    const results = await Promise.allSettled(
      destinations(env).map(async (destination) => {
        const [outbound, inbound] = await Promise.all([
          driving(position, destination, env),
          driving(destination, position, env),
        ]);
        return { ...destination, outbound, inbound, driveMinutes: outbound.minutes + inbound.minutes };
      }),
    );
    const routes = results.filter((r) => r.status === 'fulfilled').map((r) => r.value);
    const park = routes.find((r) => r.kind === 'park');
    if (!park) {
      const failure = results.find(
        (r) =>
          r.status === 'rejected' &&
          ['NAVER_AUTH', 'NAVER_UNAVAILABLE', 'TIMEOUT'].includes(r.reason?.message),
      );
      throw new Error(failure?.reason.message || 'NO_PARK_ROUTE');
    }
    return json({
      updatedAt: new Date().toISOString(),
      direct: park,
      hubs: routes.filter((r) => r.kind === 'hub'),
    });
  } catch (e) {
    return json({ error: KNOWN_ERRORS.includes(e.message) ? e.message : 'ROUTE_UNAVAILABLE' }, 502);
  }
}
