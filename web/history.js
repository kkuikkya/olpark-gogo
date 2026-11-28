import {bands,historicalSummary,clockLabel,congestionLevel,dayType,seoulToday} from './history-model.js';
let history=null,context={park:null,arrival:1020,walk:8,entryWait:null};
const byId=id=>document.getElementById(id);
export function initHistory(){
 const section=document.createElement('section');section.className='history-panel';section.id='history-guide';section.setAttribute('aria-labelledby','history-title');
 section.innerHTML=`<div class="history-heading"><div><p class="history-kicker">공연 가는 날, 주차 미리보기</p><h2 id="history-title">방문 예정일의 혼잡도를 미리 확인하세요</h2><p>날짜·도착 시간·예상 관람객 규모로 과거 유사일을 비교합니다.</p></div><span class="history-tag">2025년 일부 기록 · 참고용</span></div>
 <div class="history-inputs"><label>방문 예정일<input id="history-date" type="date" min="${seoulToday()}" value="${seoulToday()}" required><small>한국 날짜 기준 · 평일/주말을 반영합니다.</small></label><label>공원 전체 관람객 규모<select id="history-band"><option value="">규모를 선택해 주세요</option>${bands.map(b=>`<option value="${b.id}">${b.label}</option>`).join('')}</select><small>동시 공연을 포함한 직접 선택값입니다.</small></label><div id="history-arrival-slot"></div></div>
 <div class="congestion-summary" role="status" aria-live="polite"><span>방문 예정 시간대 예상 혼잡도</span><strong id="history-level" class="congestion-level">규모를 선택해 주세요</strong><p id="history-level-note">과거 입차 흐름을 기준으로 표시합니다.</p></div>`;
 document.querySelector('.workspace').before(section);
 byId('history-arrival-slot').append(byId('arrival').closest('label'));
 byId('history-date').addEventListener('change',drawHistory);
 byId('history-band').addEventListener('change',drawHistory);
 fetch('/history.json').then(r=>{if(!r.ok)throw Error();return r.json();}).then(data=>{history=data;drawHistory();}).catch(()=>{byId('history-level').textContent='자료 조회 실패';byId('history-level-note').textContent='과거 기록을 불러오지 못했습니다. 페이지를 새로고침해 주세요.';});
 drawHistory();
}
export function updateHistoryContext(next){context=next;if(byId('history-level'))drawHistory();}
function drawHistory(){
 if(!history)return;
 const visitDate=byId('history-date').value,validDate=!!dayType(visitDate)&&visitDate>=seoulToday();
 const result=validDate?historicalSummary(history,byId('history-band').value,context.arrival,visitDate):null,level=congestionLevel(result);
 byId('history-level').textContent=!validDate?'방문 날짜를 확인해 주세요':level?.label||(result?'자료 부족':'규모를 선택해 주세요');byId('history-level').className='congestion-level'+(level?' congestion-'+level.id:'');byId('history-level-note').textContent=!validDate?'오늘 이후의 방문 예정일을 선택해 주세요.':level?`${visitDate} (${result.visitType}) ${clockLabel(context.arrival)} · 선택 규모 ${result.matchedBand} · ${result.dateFallback?'같은 요일 유형 자료가 없어 동일 규모 전체 참고':'같은 요일 유형 비교'} · ${result.sampleCount}일 기록 · 참고용 추정`:result?`${result.matchedBand}에 해당하는 비교 가능한 기록이 없습니다. 다른 규모로 대체하지 않습니다.`:'관람객 규모와 도착 시각을 선택해 주세요.';
}
