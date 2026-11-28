import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parsePark,
  parseWeather,
  parseParking,
  matchHubs,
  weatherBase,
  fetchContext,
} from '../lib/context.js';
import { hubFee, hubs } from '../web/engine.js';
test('기상청 관측값 정규화와 누락 거부', () => {
  const json = {
    response: {
      header: { resultCode: '00' },
      body: {
        items: {
          item: [
            { category: 'PTY', obsrValue: '1', baseDate: '20261127', baseTime: '2200' },
            { category: 'RN1', obsrValue: '0.5' },
            { category: 'T1H', obsrValue: '3.2' },
          ],
        },
      },
    },
  };
  assert.equal(parseWeather(json).rain, true);
  assert.equal(parseWeather(json).temperature, 3.2);
  assert.throws(() => parseWeather({ response: { header: { resultCode: '30' } } }));
});
test('한국시간 날짜 경계', () => {
  assert.deepEqual(weatherBase(Date.parse('2026-11-27T15:30:00Z')), {
    base_date: '20261127',
    base_time: '2300',
  });
});
test('주차장 유일 이름·최신성·음수 잔여석 처리', () => {
  const now = Date.parse('2026-11-27T14:00:00Z');
  const rows = parseParking({
    GetParkingInfo: {
      RESULT: { CODE: 'INFO-000' },
      row: [
        {
          PKLT_CD: '1',
          PKLT_NM: '천호(시)',
          TPKCT: 100,
          NOW_PRK_VHCL_CNT: 110,
          PRK_STTS_YN: 'Y',
          NOW_PRK_VHCL_UPDT_TM: '2026-11-27 22:55:00',
          BSC_PRK_CRG: 500,
          BSC_PRK_HR: 10,
          ADD_PRK_CRG: 300,
          ADD_PRK_HR: 5,
          DAY_MAX_CRG: 20000,
        },
      ],
    },
  });
  assert.equal(matchHubs(rows, now)[0].available, 0);
  assert.equal(matchHubs(rows, now + 3600000)[0].status, 'UNAVAILABLE');
  assert.equal(matchHubs([...rows, ...rows], now)[0].status, 'UNMATCHED');
});
test('서로 다른 기본·추가 요금 단위', () => {
  const h = {
    ...hubs[0],
    transfer: false,
    tariff: { baseFee: 500, baseMinutes: 10, addFee: 300, addMinutes: 5, dayMax: 20000 },
  };
  assert.equal(hubFee(h, 11, 0).fee, 800);
  assert.equal(hubFee(h, 10, 0).fee, 500);
});
test('키 누락 부분실패는 안전한 상태만 반환', async () => {
  const r = await fetchContext({});
  assert.equal(r.parking.error, 'MISSING_KEY');
  assert.equal(r.weather.error, 'MISSING_KEY');
  assert.equal(r.park.status, 'UNAVAILABLE');
  assert.equal(r.park.error, 'MISSING_KEY');
});

test('공원 점유대수와 혼잡도 경계 및 초과 보존', () => {
  const p = parsePark([{ parking_sum: 1067 }], 0);
  assert.equal(p.occupancy, 1067);
  assert.equal(p.utilizationPercent, 48.5);
  assert.equal(p.congestion, '여유');
  assert.equal(p.observedAt, null);
  assert.equal(p.attendance, null);
  assert.equal(p.retrievedAt, '1970-01-01T00:00:00.000Z');
  for (const [count, label] of [
    [0, '여유'],
    [1099, '여유'],
    [1100, '다소 혼잡'],
    [1540, '혼잡'],
    [1980, '만차 수준'],
    [2200, '만차 수준'],
  ])
    assert.equal(parsePark([{ parking_sum: count }]).congestion, label);
  const over = parsePark([{ parking_sum: 2300 }]);
  assert.equal(over.rawOccupancy, 2300);
  assert.equal(over.occupancy, 2200);
  assert.equal(over.clamped, true);
});
test('공원 누락·음수·소수·잘못된 응답은 0대로 처리하지 않음', () => {
  for (const input of [
    [],
    {},
    [{ parking_sum: null }],
    [{ parking_sum: '' }],
    [{ parking_sum: -1 }],
    [{ parking_sum: 1.5 }],
    [{ parking_sum: true }],
    [{ error: 'unauthorized' }],
    [{ parking_sum: 1 }, { parking_sum: 2 }],
  ])
    assert.throws(() => parsePark(input));
  assert.equal(parsePark([{ parking_sum: '100' }]).occupancy, 100);
});
test('공원 API 값을 컨텍스트로 전달하고 다른 소스 실패를 격리', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async () =>
    new Response('[{"parking_sum":1980}]', { headers: { 'Content-Type': 'text/html' } });
  try {
    const r = await fetchContext({ KSPO_PARKING_API_KEY: 'test' });
    assert.equal(r.park.occupancy, 1980);
    assert.equal(r.park.congestion, '만차 수준');
    assert.equal(r.parking.status, 'UNAVAILABLE');
    assert.equal(r.weather.status, 'UNAVAILABLE');
  } finally {
    globalThis.fetch = original;
  }
});
