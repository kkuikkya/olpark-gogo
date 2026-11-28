import {parkingEstimate} from './engine.js';
import {clockLabel,dayType,seoulToday} from './history-model.js';
let context={park:null,arrival:1020,walk:8,entryWait:null};
const byId=id=>document.getElementById(id);
export function initHistory(){
 const section=document.createElement('section');section.className='history-panel';section.id='history-guide';section.setAttribute('aria-labelledby','history-title');
 section.innerHTML=`<div class="history-heading"><div><p class="history-kicker">공연 가는 날, 주차 미리보기</p><h2 id="history-title">방문 예정일의 혼잡도를 미리 확인하세요</h2><p>관람객 2만 명과 현재 주차현황으로 입·출차 지연을 추정합니다.</p></div><span class="history-tag">관람객 2만 명 고정 · 추정</span></div>
 <div class="history-inputs"><label>방문 예정일<input id="history-date" type="date" min="${seoulToday()}" value="${seoulToday()}" required><small>방문 계획용 · 날짜별 보정은 적용하지 않습니다.</small></label><div id="history-arrival-slot"></div></div>
 <div class="congestion-summary" role="status" aria-live="polite"><span>방문 예정 시간대 예상 혼잡도</span><strong id="history-level" class="congestion-level">확인 중</strong><p id="history-level-note">입·출차 예상 지연시간의 합계로 표시합니다.</p></div>`;
 document.querySelector('.workspace').before(section);
 byId('history-arrival-slot').append(byId('arrival').closest('label'));
 byId('history-date').addEventListener('change',drawHistory);

 drawHistory();
}
export function updateHistoryContext(next){context=next;if(byId('history-level'))drawHistory();}
function drawHistory(){
 const visitDate=byId('history-date').value,validDate=!!dayType(visitDate)&&visitDate>=seoulToday();
 const estimate=parkingEstimate(context.park?.status==='LIVE'?(context.park.rawOccupancy??context.park.occupancy):null),level=estimate.level;
 byId('history-level').textContent=validDate?level.label:'방문 날짜를 확인해 주세요';byId('history-level').className='congestion-level'+(validDate?' congestion-'+level.id:'');
 byId('history-level-note').textContent=validDate?`${visitDate} ${clockLabel(context.arrival)} 방문 계획 · ${estimate.fallback?'기본 주차대수 1,662대 사용':'현재 주차현황 사용'} · 관람객 2만 명 기준. 날짜·시간별 보정 없는 추정이며 실제 만차·대기시간과 다를 수 있습니다.`:'오늘 이후의 방문 예정일을 선택해 주세요.';
}
