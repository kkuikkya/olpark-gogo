import {calculate,scenarios,venues,hubs} from './engine.js';
import {setupLocation,showRoute} from './location.js';
import {initHistory,updateHistoryContext} from './history.js';
const $=id=>document.getElementById(id),money=n=>Math.round(n).toLocaleString('ko-KR');let people=2;let live=null,routeData=null,origin=null;let selectedMode=null,routeView=null;
const row=(a,b,cls='')=>`<div class="${cls}"><dt>${a}</dt><dd>${b}</dd></div>`;
function reset(){selectedMode=null;people=2;$('venue').value='0';$('arrival').value='17:00';$('stay').value='180';$('discount').value='0';render();}
function render(){routeView=null;for(const mode of ['direct','pnr']){$('route-'+mode).disabled=true;$('route-'+mode).setAttribute('aria-pressed','false');}const [hh,mm]=($('arrival').value||'17:00').split(':').map(Number),input={axis:null,directDriveMinutes:routeData?.direct.driveMinutes,venue:+$('venue').value,stay:+$('stay').value,people,discount:+$('discount').value,arrival:hh*60+mm,vot:250},ctx={occupancy:live?.park?.status==='LIVE'?live.park.occupancy:0,attendance:0,rain:live?.weather?.status==='LIVE'?live.weather.rain:scenarios.family.rain},activeHubs=hubs.map((h,i)=>{const remote=live?.parking?.hubs?.find(x=>x.index===i);const route=routeData?.hubs.find(r=>r.index===i);return {...h,index:i,route,roundTripDriveMinutes:route?.driveMinutes,...(remote?.status==='LIVE'?{available:remote.available,capacity:remote.capacity,tariff:remote.tariff,live:true}:{live:false})};}).filter(h=>h.route),{direct:d,pnr:p,options,verdict}=calculate(input,ctx,activeHubs),recommended=verdict.startsWith('PNR');$('people-value').textContent=people+'명';$('minus').disabled=people===1;$('plus').disabled=people===5;$('stay-value').textContent=`${Math.floor(input.stay/60)}시간${input.stay%60?' 30분':''}`;$('context-note').innerHTML=live?.park?.status==='LIVE'?`공원 주차 현황 <b>${money(live.park.occupancy)} / 2,200대</b><br>이용률 ${live.park.utilizationPercent}% · ${live.park.congestion}<br>현재 주차량 기준 입차 대기 ${d.entry}분 · 출차 대기 ${d.exit}분 추정<br>공연 관객 수 미연결 · 추가 수요 미반영<br>날씨: ${live?.weather?.status==='LIVE'?'기상청 실황':'미확인 · 맑음 가정'}`: '공원 주차 데이터를 확인하고 있습니다. 조회되지 않으면 혼잡도 기반 추천을 제공하지 않습니다.';
updateHistoryContext({park:live?.park,arrival:input.arrival,walk:venues[input.venue][1],entryWait:live?.park?.status==='LIVE'?d.entry:null});
if(live?.park?.status!=='LIVE'){$('verdict').className='verdict';$('verdict').innerHTML='<h2>공원 혼잡도를 확인하고 있습니다.</h2><p>공원 주차 데이터가 있어야 직행·환승을 비교할 수 있습니다. 조회되지 않으면 페이지를 새로고침해 주세요.</p>';$('direct').innerHTML='';$('pnr').innerHTML='';$('candidates').textContent='공원 주차 데이터 확인 후 비교합니다.';$('warning').innerHTML='';return;}

if(!routeData){$('verdict').className='verdict';$('verdict').innerHTML='<h2>어디서 출발하시나요?</h2><p>현재 위치로 경로 찾기를 누르면 직행과 환승주차를 비교해 드립니다.</p>';$('direct').innerHTML='';$('pnr').innerHTML='';$('candidates').textContent='현재 위치 확인 후 추천 후보가 표시됩니다.';$('warning').innerHTML='';return;}
if(!p){$('verdict').innerHTML='<h2>현재 조건에 맞는 환승 후보가 없습니다.</h2><p>확인된 잔여석 10면 이상인 주차장이 없습니다. 잠시 후 현재 위치로 경로 찾기를 다시 눌러 주세요.</p>';$('direct').innerHTML='';$('pnr').innerHTML='';$('candidates').innerHTML='';$('warning').innerHTML='';return;}
const headline=recommended?`${p.h.name.replace(' 공영주차장','').replace(' 환승주차장','')}에 세우고, 갈아타세요.`:'이번에는 올림픽공원으로 바로 가세요.';
const cost=recommended?p.savedCost:-p.savedCost,time=recommended?p.savedTime:-p.savedTime;
$('verdict').className='verdict'+(recommended?'':' direct-mode');$('verdict').innerHTML=`<span class="verdict-tag">${recommended?'환승주차 추천':'올림픽공원 직행 추천'}</span><h2>${headline}</h2><p>${d.cutoff?'선택한 도착 시각은 공원 입차 가능 시간 밖입니다.':recommended?`공원 출차 대기 예상 ${d.exit}분. ${cost<0?'비용은 더 들지만 이동시간을 줄일 수 있습니다.':'이동시간과 총비용을 함께 비교한 결과입니다.'}`:'탑승 인원과 할인 조건을 고려하면 직행이 더 합리적입니다.'}</p><div class="metrics"><div class="metric"><small>${recommended?'직행 대비':'환승 대비'} ${time>=0?'시간 단축':'시간 추가'}</small><strong>${Math.abs(time)}<span>분</span></strong></div><div class="metric"><small>총비용 ${cost>=0?'절약':'추가'}</small><strong>${money(Math.abs(cost))}<span>원</span></strong></div></div>`;
$('warning').innerHTML='<div class="warning">현재 주차량으로 계산한 추정치입니다. 공연 관객 수와 미래 혼잡도는 반영하지 않아 공연 종료 시 실제 대기는 더 길 수 있습니다.</div>'+(d.cutoff?'<div class="warning">선택한 도착 시각에는 공원 입차가 제한됩니다. 명세서상 입차 가능 시간은 06:00~22:00입니다. 아래 직행 비용은 계산 참고값입니다.</div>':'')+(d.midnight?'<div class="warning">직행 시 자정을 지나 출차합니다. 날짜별 최대요금이 각각 적용되어 익일 요금이 추가됩니다.</div>':'');
$('direct').className='receipt'+(!recommended?' recommended':'');$('pnr').className='receipt'+(recommended?' recommended':'');
$('direct').innerHTML=`<div class="receipt-title"><h3><button type="button" class="receipt-route" data-route="direct" aria-controls="route-map" aria-pressed="false">공원으로 바로 가기<span>지도에서 경로 보기</span></button></h3>${!recommended?'<span class="recommend-badge">추천 선택</span>':''}</div><p class="receipt-sub">올림픽공원 주차장 · ${venues[input.venue][0]}</p><div class="total">${money(d.fee)}<span>원</span></div><div class="time-total">왕복 이동·대기 <b>${d.time}분</b></div><dl>${row('차량 주행',d.driveMinutes+'분')}${row('왕복 도보',2*venues[input.venue][1]+'분')}${row('입차 대기',d.entry+'분')}${row('출차 대기',d.exit+'분')}${row('주차 과금 시간',d.duration+'분')}${row('주차비',money(d.fee)+'원')}${row('대기 때문에 추가된 요금',money(d.extra)+'원','extra')}</dl><p class="receipt-note">추가 요금은 위 주차비에 포함됩니다.<br>${d.midnight?'자정 경과 · 날짜별 요금 합산':'입차 대기는 주차비에 포함되지 않습니다.'}</p><a class="map-link" href="https://map.naver.com/p/search/${encodeURIComponent(routeData.direct.name)}" target="_blank" rel="noopener noreferrer">공원 주차장 지도 보기</a>`;
$('pnr').innerHTML=`<div class="receipt-title"><h3><button type="button" class="receipt-route" data-route="pnr" aria-controls="route-map" aria-pressed="false">주차하고 갈아타기<span>지도에서 경로 보기</span></button></h3>${recommended?'<span class="recommend-badge">추천 선택</span>':''}</div><p class="receipt-sub">${p.h.name}</p><div class="total">${money(p.cost)}<span>원</span></div><div class="time-total">왕복 이동·대기 <b>${p.time}분</b></div><dl>${row('차량 주행',p.h.roundTripDriveMinutes+'분')}${row('왕복 도보',2*(p.h.walk+venues[input.venue][2])+'분')}${row('왕복 지하철',p.h.subway*2+'분')}${row('출차 통과', '2분')}${row('주차 과금 시간',p.duration+'분')}${row('주차비',money(p.fee)+'원')}${row(`교통비 · 성인 ${people}명`,money(people*3100)+'원')}</dl><p class="receipt-note">${p.rule}<br>${p.h.line} · ${p.h.station} 하차</p><a class="map-link" href="https://map.naver.com/p/search/${encodeURIComponent(p.h.name)}" target="_blank" rel="noopener noreferrer">네이버 지도에서 주차장 찾기</a>`;
$('candidates').innerHTML=options.map((o,i)=>`<div class="candidate"><div><strong>${o.h.name}${i===0?' · 최적 후보':''}</strong><p>${o.h.line} · ${o.h.live?'실시간':'예시'} 잔여 ${o.h.available}면 / ${money(o.h.capacity)}면</p></div><div class="candidate-cost">${money(o.cost)}원<small>왕복 ${o.time}분</small></div></div>`).join('');
routeView={direct:routeData.direct,pnr:p.h.route,hub:p.h,recommended:recommended?'pnr':'direct'};
updateRouteView();
}

function updateRouteView(){
 if(!routeView)return;
 const mode=selectedMode||routeView.recommended,destination=routeView[mode];
 for(const key of ['direct','pnr']){const active=key===mode,control=$('route-'+key);control.disabled=false;control.setAttribute('aria-pressed',String(active));$(key).classList.toggle('route-selected',active);const button=$(key).querySelector('[data-route]');button?.setAttribute('aria-pressed',String(active));if(button)button.querySelector('span').textContent=active?'지도에 표시 중':'지도에서 경로 보기';}
 showRoute(origin,destination,routeData,mode);
 const summary=(mode==='direct'?'공원으로 바로 가기':'주차하고 갈아타기')+' · '+destination.name;
 const distance=Number.isFinite(destination.outbound.distance)?' · '+(destination.outbound.distance/1000).toFixed(1)+'km':'';
 $('route-title').textContent=mode==='direct'?'공원 직행 경로':'환승주차장으로 가는 경로';
 const description=document.createElement('span');description.className='route-description';
 description.textContent=summary+' / 지도: 가는 편 자동차 '+destination.outbound.minutes+'분'+distance+' / '+(mode==='pnr'?routeView.hub.line+' · '+routeView.hub.station+' 하차 · 지하철·도보는 예상시간 안내이며 지도 선에는 포함하지 않습니다.':'올림픽공원 남2문주차장 도착');
 const timestamp=document.createElement('span');timestamp.className='route-timestamp';
 timestamp.textContent='경로 조회 '+new Date(routeData.updatedAt).toLocaleTimeString('ko-KR',{timeZone:'Asia/Seoul'})+' (KST)';
 $('route-caption').replaceChildren(description,timestamp);
}
function selectRoute(mode,scroll=false){if(!routeView)return;selectedMode=mode;updateRouteView();if(scroll){$('route-title').focus({preventScroll:true});$('route-title').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});}}
for(const mode of ['direct','pnr']){
 $('route-'+mode).onclick=()=>selectRoute(mode);
 $(mode).addEventListener('click',event=>{if(event.target.closest('a'))return;if(event.target.closest('button')&&!event.target.closest('[data-route]'))return;selectRoute(mode,true);});
}

['venue','arrival','stay','discount'].forEach(id=>$(id).addEventListener('input',render));$('minus').onclick=()=>{people=Math.max(1,people-1);render();};$('plus').onclick=()=>{people=Math.min(5,people+1);render();};$('reset').onclick=reset;
async function refresh(){
 try{const response=await fetch('/api/context',{signal:AbortSignal.timeout(22000)});if(!response.ok)throw new Error();live=await response.json();}
 catch{live=null;}
 render();
}
initHistory();setupLocation((routes,position)=>{routeData=routes;origin=position;selectedMode=null;render();});render();refresh();
