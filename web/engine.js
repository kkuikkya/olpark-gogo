// 화면(web)과 서버(lib)가 함께 쓰는 계산 모듈입니다. DOM에 의존하지 않습니다.

// [이름, 직행 시 주차장→공연장 도보(분), 환승 시 역→공연장 도보(분)]
export const venues = [
  ['KSPO DOME', 8, 6],
  ['핸드볼경기장', 9, 8],
  ['올림픽홀', 7, 5],
  ['우리금융아트홀', 6, 7],
  ['88잔디마당', 10, 9],
  ['공원 나들이', 8, 6],
];

// 환승주차장 후보. id는 NAVER_ROUTE_DESTINATIONS_JSON의 id와 같아야 합니다.
// aliases: 서울시 주차장 API 이름(괄호·공영·주차장·환승·공백 제거 후)과 일치시킬 값
export const hubs = [
  {
    id: 'hub-0',
    name: '천호역 공영주차장',
    aliases: ['천호', '천호역'],
    line: '5호선',
    station: '올림픽공원역',
    capacity: 1431,
    available: 420,
    fee: 360,
    max: 25900,
    transfer: true,
    special: false,
    walk: 4,
    subway: 7,
  },
  {
    id: 'hub-2',
    name: '복정역 환승주차장',
    aliases: ['복정', '복정역'],
    line: '8호선',
    station: '몽촌토성역',
    capacity: 362,
    available: 110,
    fee: 280,
    max: 20100,
    transfer: true,
    special: true,
    walk: 4,
    subway: 14,
  },
  {
    id: 'hub-3',
    name: '잠실역 공영주차장',
    aliases: ['잠실역'],
    line: '8호선',
    station: '몽촌토성역',
    capacity: 357,
    available: 85,
    fee: 440,
    max: 31600,
    transfer: true,
    special: false,
    walk: 5,
    subway: 5,
  },
  {
    id: 'hub-4',
    name: '신천유수지 공영주차장',
    aliases: ['신천유수지'],
    line: '9호선 급행',
    station: '올림픽공원역',
    capacity: 210,
    available: 65,
    fee: 440,
    max: 31600,
    transfer: true,
    special: false,
    walk: 7,
    subway: 6,
  },
];

export const PARK_CAPACITY = 2200;
export const FALLBACK_OCCUPANCY = 1662;
export const ATTENDANCE = 20000;
export const FARE_PER_PERSON = 3100; // 성인 지하철 왕복
export const TIME_VALUE = 250; // 원/분
const TRANSFER_BUFFER = 5; // 주차·환승 여유(분)
const MIN_AVAILABLE = 10; // 환승 후보 최소 잔여석

const trunc = (x) => Math.floor(x / 10) * 10;
const parkRate = (minutes) => Math.min(20000, 600 * Math.ceil(minutes / 10));

export function hubFee(h, minutes, category) {
  const raw = (t) => {
    if (t <= 0) return 0;
    const fee = h.tariff
      ? t <= h.tariff.baseMinutes
        ? h.tariff.baseFee
        : h.tariff.baseFee + Math.ceil((t - h.tariff.baseMinutes) / h.tariff.addMinutes) * h.tariff.addFee
      : Math.ceil(t / 5) * h.fee;
    return Math.min(h.tariff?.dayMax ?? h.max, fee);
  };
  if (h.special && (category === 1 || category === 2)) {
    return {
      fee: trunc(raw(Math.max(0, minutes - 180)) * 0.2),
      rule: '지정 환승 · 최초 3시간 면제 후 80% 감면',
    };
  }
  const d = Math.max(h.transfer ? 0.5 : 0, [0, 0.5, 0.8, 0.5, 0][category]);
  return {
    fee: trunc(raw(minutes) * (1 - d)),
    rule: d ? `최대 단일 감면 ${Math.round(d * 100)}% 적용` : '일반 요금 적용',
  };
}

/**
 * input: { directDriveMinutes, venue, stay, people, discount, arrival }
 * candidates: roundTripDriveMinutes가 채워진 환승 후보 목록
 */
export function calculate(input, occupancy, candidates) {
  const { directDriveMinutes, venue, stay, people, discount, arrival } = input;
  const [, directWalk, stationWalk] = venues[venue];
  const estimate = parkingEstimate(occupancy);
  const duration = stay + estimate.entry + estimate.exit;
  const rate = 1 - [0, 0.5, 0.5, 0.5, 0.3][discount];
  const fee = trunc(parkRate(duration) * rate);

  const direct = {
    driveMinutes: directDriveMinutes,
    time: Math.round(directDriveMinutes + estimate.entry + 2 * directWalk + estimate.exit),
    entry: Math.round(estimate.entry),
    exit: Math.round(estimate.exit),
    duration: Math.ceil(duration),
    fee,
    extra: fee - trunc(parkRate(stay) * rate),
    cutoff: arrival < 360 || arrival > 1320,
    estimate,
  };

  const options = candidates
    .filter((h) => h.available >= MIN_AVAILABLE)
    .map((h) => {
      const transit = 2 * (h.walk + h.subway + stationWalk) + TRANSFER_BUFFER;
      const parked = stay + transit;
      const f = hubFee(h, parked, discount);
      const cost = f.fee + people * FARE_PER_PERSON;
      const time = h.roundTripDriveMinutes + transit;
      const savedTime = direct.time - time;
      const savedCost = fee - cost;
      return {
        h,
        duration: parked,
        ...f,
        cost,
        time,
        savedTime,
        savedCost,
        utility: savedCost + savedTime * TIME_VALUE,
      };
    })
    .sort((a, b) => b.utility - a.utility);

  const pnr = options[0];
  return { direct, pnr, options, recommendPnr: Boolean(pnr && pnr.utility > 0) };
}

export function delayLevel(minutes) {
  if (minutes < 20) return { id: 'easy', label: '여유' };
  if (minutes < 40) return { id: 'normal', label: '보통' };
  if (minutes < 60) return { id: 'busy', label: '혼잡' };
  return { id: 'heavy', label: '매우 혼잡' };
}

// 사용자 지정 수식: 현재 점유 + 관람객 2만 명 × 차량 전환계수 0.061
export function parkingEstimate(occupancy) {
  const fallback = !Number.isFinite(occupancy) || occupancy < 0;
  const now = fallback ? FALLBACK_OCCUPANCY : occupancy;
  const inflow = 0.061 * ATTENDANCE;
  const peak = now + inflow;
  const entry = 3 + 40 * Math.max(0, peak / PARK_CAPACITY - 0.85);
  const exit = (1.8 * inflow) / 26.5 / 2;
  const total = entry + exit;
  return {
    now,
    fallback,
    peak,
    entry,
    exit,
    total,
    fullRisk: peak >= PARK_CAPACITY,
    level: delayLevel(total),
  };
}
