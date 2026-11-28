import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateHomeTrip, koreanTime, formatHomeTime } from '../web/home-trip-model.js';
const input = {
  end: '2026-12-05T21:00',
  departure: '2026-12-05T23:00',
  travel: 60,
  exitBuffer: 20,
  boardingBuffer: 20,
};
test('both preparation buffers are counted exactly once', () => {
  const r = evaluateHomeTrip(input);
  assert.equal(r.margin, 20);
  assert.equal(r.label, '여유 있음');
  assert.equal(r.arriveAt, koreanTime('2026-12-05T22:20'));
  assert.equal(r.latestLeaveAt, koreanTime('2026-12-05T21:40'));
});
test('exact boundary at 15 and zero minutes', () => {
  for (const [travel, status, margin] of [
    [65, 'easy', 15],
    [66, 'tight', 14],
    [80, 'tight', 0],
    [81, 'adjust', -1],
  ]) {
    const r = evaluateHomeTrip({ ...input, travel });
    assert.equal(r.status, status);
    assert.equal(r.margin, margin);
  }
});
test('next day departure and a year boundary remain chronological in Korea', () => {
  const r = evaluateHomeTrip({ ...input, end: '2026-12-31T23:00', departure: '2027-01-01T01:00' });
  assert.equal(r.margin, 20);
  assert.ok(formatHomeTime(r.arriveAt).includes('1. 1.'));
  assert.equal(koreanTime('2026-12-05T21:00'), Date.parse('2026-12-05T12:00:00Z'));
});
test('invalid times and implausible durations never produce a recommendation', () => {
  for (const delta of [
    { end: '' },
    { end: '2026-02-30T21:00' },
    { departure: '2026-12-05T20:00' },
    { travel: NaN },
    { travel: 0 },
    { travel: 721 },
    { travel: 1.5 },
    { exitBuffer: -1 },
    { boardingBuffer: 181 },
  ])
    assert.ok(evaluateHomeTrip({ ...input, ...delta }).error);
});
