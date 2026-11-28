import { hubs, PARK_CAPACITY } from '../web/engine.js';

const number = (value) =>
  value === null || value === undefined || String(value).trim() === ''
    ? null
    : Number.isFinite(Number(value))
      ? Number(value)
      : null;
export function weatherBase(now = Date.now()) {
  const d = new Date(now + 9 * 3600000 - 3600000);
  return {
    base_date: d.toISOString().slice(0, 10).replaceAll('-', ''),
    base_time: d.toISOString().slice(11, 13) + '00',
  };
}
export function parseWeather(json) {
  const r = json.response;
  if (!r || !['00', '0'].includes(String(r.header?.resultCode))) throw new Error('API_REJECTED');
  const items = r.body?.items?.item;
  if (!Array.isArray(items)) throw new Error('NO_DATA');
  const vals = Object.fromEntries(items.map((x) => [x.category, number(x.obsrValue)]));
  if (vals.PTY == null || vals.RN1 == null || vals.T1H == null) throw new Error('NO_DATA');
  return {
    status: 'LIVE',
    rain: vals.PTY > 0 || vals.RN1 >= 1,
    temperature: vals.T1H,
    rainMm: vals.RN1,
    observedAt: items[0].baseDate + ' ' + items[0].baseTime,
  };
}
export function parseParking(json) {
  const data = json.GetParkingInfo;
  if (data?.RESULT?.CODE !== 'INFO-000' || !Array.isArray(data.row)) throw new Error('API_REJECTED');
  return data.row
    .map((r) => ({
      code: String(r.PKLT_CD ?? r.PARKING_CODE ?? ''),
      name: String(r.PKLT_NM ?? r.PARKING_NAME ?? ''),
      capacity: number(r.TPKCT ?? r.CAPACITY),
      occupied: number(r.NOW_PRK_VHCL_CNT ?? r.CUR_PARKING),
      realtime:
        String(r.PRK_STTS_YN ?? r.CUR_PARKING_YN ?? '') === '1' ||
        String(r.PRK_STTS_YN ?? r.CUR_PARKING_YN ?? '') === 'Y',
      updatedAt: String(r.NOW_PRK_VHCL_UPDT_TM ?? r.CUR_PARKING_TIME ?? ''),
      baseFee: number(r.BSC_PRK_CRG ?? r.RATES),
      baseMinutes: number(r.BSC_PRK_HR ?? r.TIME_RATE),
      addFee: number(r.ADD_PRK_CRG ?? r.ADD_RATES),
      addMinutes: number(r.ADD_PRK_HR ?? r.ADD_TIME_RATE),
      dayMax: number(r.DAY_MAX_CRG ?? r.DAY_MAXIMUM),
    }))
    .filter((r) => r.code && r.name);
}
const clean = (name) => name.replace(/\([^)]*\)|공영|주차장|환승|\s/g, '');
export function matchHubs(rows, now = Date.now()) {
  return hubs.map(({ id, aliases }) => {
    const matches = rows.filter((r) => aliases.includes(clean(r.name)));
    if (matches.length !== 1) return { id, status: 'UNMATCHED' };
    const r = matches[0];
    const timestamp = Date.parse(
      r.updatedAt.replace(' ', 'T') + (r.updatedAt && !/[Z+]|\+\d\d:\d\d$/.test(r.updatedAt) ? '+09:00' : ''),
    );
    const fresh =
      Number.isFinite(timestamp) && now - timestamp <= 30 * 60000 && now - timestamp >= -5 * 60000;
    const valid = r.realtime && fresh && r.capacity > 0 && r.occupied >= 0;
    const validFee =
      r.baseFee !== null &&
      r.addFee !== null &&
      r.baseFee >= 0 &&
      r.baseMinutes > 0 &&
      r.addFee >= 0 &&
      r.addMinutes > 0 &&
      r.dayMax > 0;
    return {
      id,
      status: valid ? 'LIVE' : 'UNAVAILABLE',
      name: r.name,
      code: r.code,
      updatedAt: r.updatedAt,
      capacity: r.capacity,
      available: valid ? Math.max(0, r.capacity - r.occupied) : null,
      tariff: validFee
        ? {
            baseFee: r.baseFee,
            baseMinutes: r.baseMinutes,
            addFee: r.addFee,
            addMinutes: r.addMinutes,
            dayMax: r.dayMax,
          }
        : null,
    };
  });
}
export function parsePark(json, now = Date.now()) {
  if (!Array.isArray(json) || json.length !== 1) throw new Error('INVALID_RESPONSE');
  const raw = json[0]?.parking_sum;
  if (!['number', 'string'].includes(typeof raw)) throw new Error('INVALID_RESPONSE');
  const count = number(raw);
  if (count === null || !Number.isSafeInteger(count) || count < 0) throw new Error('INVALID_RESPONSE');
  const capacity = PARK_CAPACITY,
    occupancy = Math.min(capacity, count),
    utilizationPercent = Math.round((occupancy / capacity) * 1000) / 10;
  const congestion =
    occupancy >= capacity * 0.9
      ? '만차 수준'
      : occupancy >= capacity * 0.7
        ? '혼잡'
        : occupancy >= capacity * 0.5
          ? '다소 혼잡'
          : '여유';
  return {
    status: 'LIVE',
    rawOccupancy: count,
    occupancy,
    capacity,
    available: capacity - occupancy,
    utilizationPercent,
    congestion,
    clamped: count > capacity,
    retrievedAt: new Date(now).toISOString(),
    observedAt: null,
    attendance: null,
  };
}
async function readJson(url, timeout = 8000) {
  let timer;
  const controller = new AbortController();
  try {
    return await Promise.race([
      (async () => {
        const response = await fetch(url, { signal: controller.signal });
        if (!response.ok) throw new Error('HTTP_ERROR');
        try {
          return await response.json();
        } catch {
          throw new Error('INVALID_RESPONSE');
        }
      })(),
      new Promise((_, reject) => {
        timer = setTimeout(() => {
          reject(new Error('TIMEOUT'));
          controller.abort();
        }, timeout);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}
const safeError = (e) =>
  ['API_REJECTED', 'NO_DATA', 'HTTP_ERROR', 'INVALID_RESPONSE', 'MISSING_KEY', 'TIMEOUT'].includes(e.message)
    ? e.message
    : typeof e.message === 'string' && /not defined|not a function|undefined/.test(e.message)
      ? 'RUNTIME_UNSUPPORTED'
      : 'CONNECTION_FAILED';
export async function fetchContext(env) {
  const results = await Promise.allSettled([
    (async () => {
      if (!env.SEOUL_OPEN_DATA_API_KEY) throw new Error('MISSING_KEY');
      const rows = parseParking(
        await readJson(
          `http://openapi.seoul.go.kr:8088/${encodeURIComponent(env.SEOUL_OPEN_DATA_API_KEY)}/json/GetParkingInfo/1/1000/`,
        ),
      );
      return { status: 'LIVE', count: rows.length, hubs: matchHubs(rows) };
    })(),
    (async () => {
      if (!env.KMA_SERVICE_KEY) throw new Error('MISSING_KEY');
      const p = new URLSearchParams({
        serviceKey: env.KMA_SERVICE_KEY,
        pageNo: '1',
        numOfRows: '100',
        dataType: 'JSON',
        ...weatherBase(),
        nx: '62',
        ny: '126',
      });
      return parseWeather(
        await readJson('https://apis.data.go.kr/1360000/VilageFcstInfoService_2.0/getUltraSrtNcst?' + p),
      );
    })(),
    (async () => {
      if (!env.KSPO_PARKING_API_KEY) throw new Error('MISSING_KEY');
      const p = new URLSearchParams({ apiKey: env.KSPO_PARKING_API_KEY });
      return parsePark(await readJson('https://www.ksponco.or.kr/online/main/parkingorsApi.do?' + p, 2800));
    })(),
  ]);
  const get = (i) =>
    results[i].status === 'fulfilled'
      ? results[i].value
      : { status: 'UNAVAILABLE', error: safeError(results[i].reason) };
  return { updatedAt: new Date().toISOString(), parking: get(0), weather: get(1), park: get(2) };
}

// 인스턴스 메모리 캐시: 모두 정상이면 5분, 일부 실패면 1분 재사용
let cached = null,
  expires = 0,
  pending = null;
export async function getCachedContext(env) {
  if (cached && Date.now() <= expires) return cached;
  pending ??= fetchContext(env)
    .then((data) => {
      const allLive = [data.parking, data.weather, data.park].every((s) => s.status === 'LIVE');
      cached = data;
      expires = Date.now() + (allLive ? 300000 : 60000);
      return data;
    })
    .finally(() => {
      pending = null;
    });
  return pending;
}
