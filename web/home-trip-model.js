// User-entered local timestamps are always interpreted in Korea, not the device timezone.
export function koreanTime(value) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value || '')) return null;
  const utc = Date.parse(value + ':00Z');
  if (!Number.isFinite(utc) || new Date(utc).toISOString().slice(0, 16) !== value) return null;
  return utc - 9 * 60 * 60000;
}
export function evaluateHomeTrip({ end, departure, travel, exitBuffer, boardingBuffer }) {
  const endAt = koreanTime(end),
    departureAt = koreanTime(departure);
  if (endAt === null || departureAt === null)
    return { error: '공연 종료와 귀가편 출발 날짜·시각을 모두 입력해 주세요.' };
  if (departureAt <= endAt)
    return {
      error: '귀가편 출발이 공연 종료보다 늦어야 합니다. 자정 이후 출발이면 다음 날 날짜를 선택해 주세요.',
    };
  const values = [travel, exitBuffer, boardingBuffer];
  if (
    values.some((v) => typeof v !== 'number' || !Number.isInteger(v)) ||
    travel < 1 ||
    travel > 720 ||
    exitBuffer < 0 ||
    exitBuffer > 180 ||
    boardingBuffer < 0 ||
    boardingBuffer > 180
  )
    return { error: '이동시간은 1~720분, 여유시간은 0~180분의 정수로 입력해 주세요.' };
  const leaveAt = endAt + exitBuffer * 60000,
    arriveAt = leaveAt + travel * 60000,
    boardingAt = departureAt - boardingBuffer * 60000,
    margin = (boardingAt - arriveAt) / 60000;
  const status = margin >= 15 ? 'easy' : margin >= 0 ? 'tight' : 'adjust';
  return {
    status,
    label: { easy: '여유 있음', tight: '빠듯함', adjust: '시간 조정 필요' }[status],
    margin,
    leaveAt,
    arriveAt,
    boardingAt,
    departureAt,
    latestLeaveAt: boardingAt - travel * 60000,
  };
}
export function formatHomeTime(timestamp) {
  return new Intl.DateTimeFormat('ko-KR', {
    timeZone: 'Asia/Seoul',
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(timestamp);
}
