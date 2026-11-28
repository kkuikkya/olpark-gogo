import { evaluateHomeTrip, formatHomeTime } from './home-trip-model.js';
const terminals = [
  ['서울역', '서울역'],
  ['수서역', '수서역 SRT'],
  ['서울고속버스터미널 · 경부·영동선', '서울고속버스터미널'],
  ['센트럴시티터미널 · 호남선', '센트럴시티터미널'],
  ['동서울종합터미널', '동서울종합터미널'],
];
export function initHomeTrip() {
  const section = document.createElement('section');
  section.id = 'home-trip';
  section.className = 'home-trip';
  section.setAttribute('aria-labelledby', 'home-title');
  section.innerHTML = `<div class="home-heading"><div><p class="home-eyebrow">공연의 여운은 챙기고, 귀가편은 놓치지 않게</p><h2 id="home-title">공연 끝나고, 집에 갈 수 있을까?</h2><p>공연 종료부터 기차·버스 탑승까지, 남는 시간을 확인하세요.</p></div><span class="home-chip">귀가 시간 체크</span></div>
 <div class="home-layout"><div class="home-form">
 <label for="home-terminal">어디에서 귀가편을 타시나요?</label><select id="home-terminal">${terminals.map((t, i) => `<option value="${i}">${t[0]}</option>`).join('')}</select>
 <div class="home-times"><label>공연 종료 예정<input id="home-end" type="datetime-local" required></label><label>기차·버스 출발<input id="home-departure" type="datetime-local" required></label></div>
 <p class="home-help">한국 시각 기준입니다. 자정 이후 출발편은 다음 날 날짜를 선택해 주세요.</p>
 <div class="home-route"><div><strong>먼저, 이동시간을 확인하세요</strong><p id="home-route-note"></p></div><a id="home-map" target="_blank" rel="noopener noreferrer">네이버 지도 열기<span class="home-sr"> (새 창)</span></a></div>
 <label for="home-travel">지도에서 확인한 총 이동시간</label><div class="home-number"><input id="home-travel" type="number" min="1" max="720" step="1" placeholder="예: 65" inputmode="numeric" required><span>분</span></div>
 <p class="home-help">공연장 출구부터 역·터미널까지 도보·환승을 포함해 입력해 주세요. 실제 이용 시각의 경로와 막차 운행도 지도에서 확인해 주세요.</p>
 <details class="home-buffer"><summary>여유시간 조정 <span id="home-buffer-summary">퇴장 20분 · 탑승 준비 20분</span></summary><div class="home-times"><label>퇴장·이동 준비 (분)<input id="home-exit" type="number" min="0" max="180" step="1" value="20" inputmode="numeric"></label><label>역·터미널 탑승 준비 (분)<input id="home-boarding" type="number" min="0" max="180" step="1" value="20" inputmode="numeric"></label></div><p>각 20분은 계획용 기본값입니다. 퇴장 시간, 짐, 동행인, 승강장까지 이동을 고려해 조절해 주세요.</p></details>
 </div><div class="home-result" id="home-result" role="status" aria-live="polite" aria-atomic="true"></div></div>
 <p class="home-footnote">입력한 시간으로 계산하는 계획 도구입니다. 실시간 운행·좌석·막차 조회나 탑승 보장 기능은 아닙니다.</p>`;
  document.getElementById('about').before(section);
  const el = (id) => section.querySelector('#home-' + id);
  const number = (id) => (el(id).value.trim() === '' ? NaN : Number(el(id).value));
  function routeInfo() {
    const target = terminals[Number(el('terminal').value)];
    el('map').href = 'https://map.naver.com/p/search/' + encodeURIComponent(target[1]);
    el('route-note').textContent =
      `목적지: ${target[0]}. 지도에서 길찾기를 누르고 출발지를 관람하실 공연장으로 설정하세요.`;
  }
  function draw() {
    el('buffer-summary').textContent =
      `퇴장 ${el('exit').value || '—'}분 · 탑승 준비 ${el('boarding').value || '—'}분`;
    const target = terminals[Number(el('terminal').value)][0];
    const result = evaluateHomeTrip({
      end: el('end').value,
      departure: el('departure').value,
      travel: number('travel'),
      exitBuffer: number('exit'),
      boardingBuffer: number('boarding'),
    });
    const box = el('result');
    if (!el('end').value || !el('departure').value || !el('travel').value) {
      box.className = 'home-result home-empty';
      box.innerHTML =
        '<span class="home-result-kicker">나의 귀가 계획</span><h3>귀가편까지의 여유를<br>함께 계산해 볼까요?</h3><p>공연 종료와 귀가편 출발 시각,<br>지도에서 확인한 이동시간을 입력해 주세요.</p><div class="home-empty-route">공연장 <span>·</span> 역·터미널 <span>·</span> 집으로</div>';
      return;
    }
    if (result.error) {
      box.className = 'home-result home-invalid';
      box.innerHTML =
        '<span class="home-result-kicker">입력 확인</span><h3>시간을 다시 확인해 주세요</h3><p></p>';
      box.querySelector('p').textContent = result.error;
      return;
    }
    const m = result.margin;
    box.className = 'home-result home-' + result.status;
    box.innerHTML = `<span class="home-result-kicker">${target} 탑승 계획</span><h3>${result.label}</h3><div class="home-margin">${Math.abs(m)}<span>분 ${m < 0 ? '부족' : '여유'}</span></div><p class="home-margin-note">${m < 0 ? '예상 도착이 탑승 준비 시작 시각보다 늦습니다. 더 늦은 귀가편이나 다른 이동 경로를 확인해 주세요.' : m < 15 ? '설정한 준비시간은 확보되지만 추가 지연 여유가 적습니다. 공연 연장이나 환승 대기에 유의해 주세요.' : '퇴장과 탑승 준비시간을 제외하고 남는 여유입니다. 공연이 늦게 끝나면 결과가 달라집니다.'}</p><ol class="home-timeline"><li><span>공연장 출발 예상</span><strong>${formatHomeTime(result.leaveAt)}</strong></li><li><span>역·터미널 도착 예상</span><strong>${formatHomeTime(result.arriveAt)}</strong></li><li><span>탑승 준비 시작 목표</span><strong>${formatHomeTime(result.boardingAt)}</strong></li><li><span>귀가편 출발</span><strong>${formatHomeTime(result.departureAt)}</strong></li></ol><p class="home-deadline">공연장에서는 늦어도 <strong>${formatHomeTime(result.latestLeaveAt)}</strong>에 이동을 시작하는 계획입니다.</p><p class="home-result-rule">준비시간 제외 후 15분 이상: 여유 있음 · 0~14분: 빠듯함 · 0분 미만: 시간 조정 필요</p>`;
  }
  for (const id of ['end', 'departure', 'travel', 'exit', 'boarding']) el(id).addEventListener('input', draw);
  el('terminal').addEventListener('change', () => {
    el('travel').value = '';
    routeInfo();
    draw();
  });
  routeInfo();
  draw();
}
