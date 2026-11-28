import { initHomeTrip } from './home-trip.js';
import { calculate, venues, hubs, FARE_PER_PERSON } from './engine.js';
import { setupLocation, showRoute } from './location.js';
const $ = (id) => document.getElementById(id),
  money = (n) => Math.round(n).toLocaleString('ko-KR');
let people = 2;
let live = null,
  routeData = null,
  origin = null;
let selectedMode = null,
  routeView = null;
const row = (a, b, cls = '') => `<div class="${cls}"><dt>${a}</dt><dd>${b}</dd></div>`;
function reset() {
  selectedMode = null;
  people = 2;
  $('venue').value = '0';
  $('arrival').value = '17:00';
  $('stay').value = '180';
  $('discount').value = '0';
  render();
}
function render() {
  routeView = null;
  for (const mode of ['direct', 'pnr']) {
    $('route-' + mode).disabled = true;
    $('route-' + mode).setAttribute('aria-pressed', 'false');
  }
  const [hh, mm] = ($('arrival').value || '17:00').split(':').map(Number);
  const input = {
    directDriveMinutes: routeData?.direct.driveMinutes ?? 0,
    venue: +$('venue').value,
    stay: +$('stay').value,
    people,
    discount: +$('discount').value,
    arrival: hh * 60 + mm,
  };
  const occupancy = live?.park?.status === 'LIVE' ? (live.park.rawOccupancy ?? live.park.occupancy) : null;
  // 경로가 조회된 후보만, 실시간 잔여석·요금이 있으면 덮어쓰기
  const activeHubs = hubs.flatMap((h) => {
    const route = routeData?.hubs.find((r) => r.id === h.id);
    if (!route) return [];
    const remote = live?.parking?.hubs?.find((x) => x.id === h.id);
    const realtime =
      remote?.status === 'LIVE'
        ? { available: remote.available, capacity: remote.capacity, tariff: remote.tariff, live: true }
        : { live: false };
    return [{ ...h, route, roundTripDriveMinutes: route.driveMinutes, ...realtime }];
  });
  const { direct: d, pnr: p, options, recommendPnr: recommended } = calculate(input, occupancy, activeHubs);
  $('people-value').textContent = people + '명';
  $('minus').disabled = people === 1;
  $('plus').disabled = people === 5;
  $('stay-value').textContent = `${Math.floor(input.stay / 60)}시간${input.stay % 60 ? ' 30분' : ''}`;
  const est = d.estimate;
  const utilization =
    live?.park?.status === 'LIVE' ? ` (이용률 ${live.park.utilizationPercent}% · ${live.park.congestion})` : '';
  $('context-note').innerHTML =
    (est.fallback
      ? '주차정보 조회 불가 · 기본 주차대수 1,662대와 관람객 2만 명으로 추정합니다.'
      : `현재 주차대수 <b>${money(est.now)}대</b>${utilization} · 관람객 2만 명 고정 기준`) +
    `<br>예상 입·출차 지연 <b>${Math.round(est.total)}분 · ${est.level.label}</b>`;

  if (!routeData) {
    $('verdict').className = 'verdict';
    $('verdict').innerHTML =
      '<h2>어디서 출발하시나요?</h2><p>현재 위치로 경로 찾기를 누르면 직행과 환승주차를 비교해 드립니다.</p>';
    $('direct').innerHTML = '';
    $('pnr').innerHTML = '';
    $('candidates').textContent = '현재 위치 확인 후 추천 후보가 표시됩니다.';
    $('warning').innerHTML = '';
    return;
  }
  if (!p) {
    $('verdict').innerHTML =
      '<h2>현재 조건에 맞는 환승 후보가 없습니다.</h2><p>확인된 잔여석 10면 이상인 주차장이 없습니다. 잠시 후 현재 위치로 경로 찾기를 다시 눌러 주세요.</p>';
    $('direct').innerHTML = '';
    $('pnr').innerHTML = '';
    $('candidates').innerHTML = '';
    $('warning').innerHTML = '';
    return;
  }
  const headline = recommended
    ? `${p.h.name.replace(' 공영주차장', '').replace(' 환승주차장', '')}에 세우고, 갈아타세요.`
    : '이번에는 올림픽공원으로 바로 가세요.';
  const cost = recommended ? p.savedCost : -p.savedCost,
    time = recommended ? p.savedTime : -p.savedTime;
  $('verdict').className = 'verdict' + (recommended ? '' : ' direct-mode');
  $('verdict').innerHTML =
    `<span class="verdict-tag">${recommended ? '환승주차 추천' : '올림픽공원 직행 추천'}</span><h2>${headline}</h2><p>${d.cutoff ? '선택한 도착 시각은 공원 입차 가능 시간 밖입니다.' : recommended ? `공원 출차 대기 예상 ${d.exit}분. ${cost < 0 ? '비용은 더 들지만 이동시간을 줄일 수 있습니다.' : '이동시간과 총비용을 함께 비교한 결과입니다.'}` : '탑승 인원과 할인 조건을 고려하면 직행이 더 합리적입니다.'}</p><div class="metrics"><div class="metric"><small>${recommended ? '직행 대비' : '환승 대비'} ${time >= 0 ? '시간 단축' : '시간 추가'}</small><strong>${Math.abs(time)}<span>분</span></strong></div><div class="metric"><small>총비용 ${cost >= 0 ? '절약' : '추가'}</small><strong>${money(Math.abs(cost))}<span>원</span></strong></div></div>`;
  $('warning').innerHTML =
    '<div class="warning">현재 주차대수(조회 불가 시 1,662대)에 관람객 2만 명의 예상 유입 차량을 더한 계획용 추정입니다. 미래 시점의 실제 주차 가능 여부를 보장하지 않습니다.</div>' +
    (d.cutoff
      ? '<div class="warning">선택한 도착 시각에는 공원 입차가 제한됩니다. 명세서상 입차 가능 시간은 06:00~22:00입니다. 아래 직행 비용은 계산 참고값입니다.</div>'
      : '');
  $('direct').className = 'receipt' + (!recommended ? ' recommended' : '');
  $('pnr').className = 'receipt' + (recommended ? ' recommended' : '');
  $('direct').innerHTML =
    `<div class="receipt-title"><h3><button type="button" class="receipt-route" data-route="direct" aria-controls="route-map" aria-pressed="false">공원으로 바로 가기<span>지도에서 경로 보기</span></button></h3>${d.estimate.fullRisk ? '<span class="full-risk-badge">만차 위험</span>' : ''}${!recommended ? '<span class="recommend-badge">추천 선택</span>' : ''}</div><p class="receipt-sub">올림픽공원 주차장 · ${venues[input.venue][0]}</p><div class="total">${money(d.fee)}<span>원</span></div><div class="time-total">왕복 이동·대기 <b>${d.time}분</b></div><dl>${row('차량 주행', d.driveMinutes + '분')}${row('왕복 도보', 2 * venues[input.venue][1] + '분')}${row('입차 대기', d.entry + '분')}${row('출차 대기', d.exit + '분')}${row('주차 과금 시간', d.duration + '분')}${row('주차비', money(d.fee) + '원')}${row('대기 때문에 추가된 요금', money(d.extra) + '원', 'extra')}</dl><p class="receipt-note">추가 요금은 위 주차비에 포함됩니다.<br>입·출차 지연을 포함한 주차비 추정입니다.</p><a class="map-link" href="https://map.naver.com/p/search/${encodeURIComponent(routeData.direct.name)}" target="_blank" rel="noopener noreferrer">공원 주차장 지도 보기</a>`;
  $('pnr').innerHTML =
    `<div class="receipt-title"><h3><button type="button" class="receipt-route" data-route="pnr" aria-controls="route-map" aria-pressed="false">주차하고 갈아타기<span>지도에서 경로 보기</span></button></h3>${recommended ? '<span class="recommend-badge">추천 선택</span>' : ''}</div><p class="receipt-sub">${p.h.name}</p><div class="total">${money(p.cost)}<span>원</span></div><div class="time-total">왕복 이동·대기 <b>${p.time}분</b></div><dl>${row('차량 주행', p.h.roundTripDriveMinutes + '분')}${row('왕복 도보', 2 * (p.h.walk + venues[input.venue][2]) + '분')}${row('왕복 지하철', p.h.subway * 2 + '분')}${row('주차·환승 여유', '5분')}${row('주차 과금 시간', p.duration + '분')}${row('주차비', money(p.fee) + '원')}${row(`교통비 · 성인 ${people}명`, money(people * FARE_PER_PERSON) + '원')}</dl><p class="receipt-note">${p.rule}<br>${p.h.line} · ${p.h.station} 하차</p><a class="map-link" href="https://map.naver.com/p/search/${encodeURIComponent(p.h.name)}" target="_blank" rel="noopener noreferrer">네이버 지도에서 주차장 찾기</a>`;
  $('candidates').innerHTML = options
    .map(
      (o, i) =>
        `<div class="candidate"><div><strong>${o.h.name}${i === 0 ? ' · 최적 후보' : ''}</strong><p>${o.h.line} · ${o.h.live ? '실시간' : '예시'} 잔여 ${o.h.available}면 / ${money(o.h.capacity)}면</p></div><div class="candidate-cost">${money(o.cost)}원<small>왕복 ${o.time}분</small></div></div>`,
    )
    .join('');
  routeView = {
    direct: routeData.direct,
    pnr: p.h.route,
    hub: p.h,
    recommended: recommended ? 'pnr' : 'direct',
  };
  updateRouteView();
}

function updateRouteView() {
  if (!routeView) return;
  const mode = selectedMode || routeView.recommended,
    destination = routeView[mode];
  for (const key of ['direct', 'pnr']) {
    const active = key === mode,
      control = $('route-' + key);
    control.disabled = false;
    control.setAttribute('aria-pressed', String(active));
    $(key).classList.toggle('route-selected', active);
    const button = $(key).querySelector('[data-route]');
    button?.setAttribute('aria-pressed', String(active));
    if (button) button.querySelector('span').textContent = active ? '지도에 표시 중' : '지도에서 경로 보기';
  }
  showRoute(origin, destination, routeData, mode);
  const summary = (mode === 'direct' ? '공원으로 바로 가기' : '주차하고 갈아타기') + ' · ' + destination.name;
  const distance = Number.isFinite(destination.outbound.distance)
    ? ' · ' + (destination.outbound.distance / 1000).toFixed(1) + 'km'
    : '';
  $('route-title').textContent = mode === 'direct' ? '공원 직행 경로' : '환승주차장으로 가는 경로';
  const description = document.createElement('span');
  description.className = 'route-description';
  description.textContent =
    summary +
    ' / 지도: 가는 편 자동차 ' +
    destination.outbound.minutes +
    '분' +
    distance +
    ' / ' +
    (mode === 'pnr'
      ? routeView.hub.line +
        ' · ' +
        routeView.hub.station +
        ' 하차 · 지하철·도보는 예상시간 안내이며 지도 선에는 포함하지 않습니다.'
      : '올림픽공원 남2문주차장 도착');
  const timestamp = document.createElement('span');
  timestamp.className = 'route-timestamp';
  timestamp.textContent =
    '경로 조회 ' +
    new Date(routeData.updatedAt).toLocaleTimeString('ko-KR', { timeZone: 'Asia/Seoul' }) +
    ' (KST)';
  $('route-caption').replaceChildren(description, timestamp);
}
function selectRoute(mode, scroll = false) {
  if (!routeView) return;
  selectedMode = mode;
  updateRouteView();
  if (scroll) {
    $('route-title').focus({ preventScroll: true });
    $('route-title').scrollIntoView({
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
      block: 'start',
    });
  }
}
for (const mode of ['direct', 'pnr']) {
  $('route-' + mode).onclick = () => selectRoute(mode);
  $(mode).addEventListener('click', (event) => {
    if (event.target.closest('a')) return;
    if (event.target.closest('button') && !event.target.closest('[data-route]')) return;
    selectRoute(mode, true);
  });
}

['venue', 'arrival', 'stay', 'discount'].forEach((id) => $(id).addEventListener('input', render));
$('minus').onclick = () => {
  people = Math.max(1, people - 1);
  render();
};
$('plus').onclick = () => {
  people = Math.min(5, people + 1);
  render();
};
$('reset').onclick = reset;
async function refresh() {
  try {
    const response = await fetch('/api/context', { signal: AbortSignal.timeout(22000) });
    if (!response.ok) throw new Error();
    live = await response.json();
  } catch {
    live = null;
  }
  render();
}
initHomeTrip();
setupLocation((routes, position) => {
  routeData = routes;
  origin = position;
  selectedMode = null;
  render();
});
render();
refresh();
