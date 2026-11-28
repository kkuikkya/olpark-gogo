import test from 'node:test';
import assert from 'node:assert/strict';
import { calculate, hubFee, hubs, parkingEstimate, delayLevel } from '../web/engine.js';

const base = { directDriveMinutes: 28, venue: 0, stay: 180, people: 2, discount: 0, arrival: 1020 };
const candidates = hubs.map((h) => ({ ...h, roundTripDriveMinutes: 10 }));
const bokjeong = hubs.find((h) => h.id === 'hub-2');

test('지정 환승 특례와 중복 할인 방지', () => {
  assert.equal(hubFee(bokjeong, 230, 1).fee, 560);
  assert.equal(hubFee(hubs[0], 200, 1).fee, 7200);
});

test('운영시간과 후보 잔여석', () => {
  for (const arrival of [359, 1321])
    assert.equal(calculate({ ...base, arrival }, 660, candidates).direct.cutoff, true);
  assert.equal(calculate({ ...base, arrival: 1320 }, 660, candidates).direct.cutoff, false);
  const full = candidates.map((h) => ({ ...h, available: 0 }));
  assert.equal(calculate(base, 2150, full).pnr, undefined);
});

test('모든 점유·할인·인원 조합은 유효한 결과 반환', () => {
  for (const occupancy of [2150, 1980, 660, null])
    for (let discount = 0; discount < 5; discount++)
      for (let people = 1; people <= 5; people++) {
        const r = calculate({ ...base, discount, people }, occupancy, candidates);
        assert.ok(Number.isFinite(r.pnr.cost) && r.pnr.cost >= 0);
        assert.ok(r.direct.extra >= 0);
      }
});

test('user supplied fallback formula and inclusive full capacity', () => {
  const e = parkingEstimate(null);
  assert.equal(e.peak, 2882);
  assert.ok(Math.abs(e.entry - 21.4) < 0.0001);
  assert.ok(Math.abs(e.exit - 41.433962264) < 0.0001);
  assert.equal(e.level.label, '매우 혼잡');
  assert.equal(e.fallback, true);
  assert.equal(parkingEstimate(0).fallback, false);
  assert.equal(parkingEstimate(979).fullRisk, false);
  assert.equal(parkingEstimate(980).fullRisk, true);
  assert.equal(parkingEstimate(650).entry, 3);
});

test('four delay thresholds', () => {
  for (const [n, label] of [
    [19.9, '여유'],
    [20, '보통'],
    [40, '혼잡'],
    [60, '매우 혼잡'],
  ])
    assert.equal(delayLevel(n).label, label);
});

test('both delays are charged and utility chooses the lower total cost', () => {
  const r = calculate(base, null, candidates);
  assert.equal(r.direct.fee, 15000);
  assert.equal(r.direct.extra, 4200);
  assert.equal(r.direct.duration, 243);
  assert.equal(r.direct.time, 107);
  assert.equal(r.recommendPnr, r.pnr.utility > 0);
  assert.equal(calculate({ ...base, stay: 600 }, null, candidates).direct.fee, 20000);
});

test('실제 왕복 주행시간으로 비교', () => {
  const r = calculate({ ...base, directDriveMinutes: 60 }, 660, [{ ...bokjeong, roundTripDriveMinutes: 20 }]);
  assert.equal(r.direct.time, 121);
  assert.equal(r.pnr.time, 73);
  assert.equal(r.pnr.h.id, 'hub-2');
});
