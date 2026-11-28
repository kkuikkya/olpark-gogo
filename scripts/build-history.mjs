import fs from 'node:fs';
import crypto from 'node:crypto';

function readCsv(text){const rows=[];let row=[],value='',quoted=false;for(let i=0;i<text.length;i++){const c=text[i];if(c==='"'){if(quoted&&text[i+1]==='"'){value+='"';i++;}else quoted=!quoted;}else if(c===','&&!quoted){row.push(value);value='';}else if(c==='\n'&&!quoted){row.push(value.replace(/\r$/,''));rows.push(row);row=[];value='';}else value+=c;}if(value||row.length){row.push(value);rows.push(row);}const keys=rows.shift().map(k=>k.replace(/^\uFEFF/,''));return rows.filter(r=>r.length===keys.length).map(r=>Object.fromEntries(keys.map((k,i)=>[k,r[i]])));}
const args=process.argv.slice(2);if(args.length!==2)throw Error('Provide original entry/exit CSV and linked CSV paths.');
const sources=args.map(path=>{const bytes=fs.readFileSync(path);return {name:path.split(/[\\/]/).at(-1).normalize('NFC'),sha256:crypto.createHash('sha256').update(bytes).digest('hex'),rows:readCsv(bytes.toString('utf8'))};});
const raw=sources[0].rows,linked=sources[1].rows.filter(r=>r.DESCRIPTION.startsWith('주차대수:'));
const bin=t=>+t.slice(11,13)*2+Math.floor(+t.slice(14,16)/30);
const valid=t=>/^2025-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(t)&&Number.isFinite(Date.parse(t.replace(' ','T')+'+09:00'));
const gate=s=>/^(동2문|남2문|북2문)/.test(s);
const days=new Map();const day=d=>{if(!days.has(d))days.set(d,{date:d,entry:Array(48).fill(0),exit:Array(48).fill(0),allEntry:0,min:'99',max:'00',snapshots:[]});return days.get(d);};
let invalid=0,duplicates=0;const seen=new Set();
for(const r of raw){const m=r.DESCRIPTION.match(/^입구:([^,]+), 입차시간:([^,]+), 출구:([^,]+), 출차시간:(.+)$/);if(!m||!valid(m[2])||!valid(m[4])||m[4]<m[2]){invalid++;continue;}const key=r.LOCAL_ID;if(seen.has(key)){duplicates++;continue;}seen.add(key);const d=day(m[2].slice(0,10));d.allEntry++;d.min=m[2]<d.min?m[2]:d.min;d.max=m[2]>d.max?m[2]:d.max;if(gate(m[1]))d.entry[bin(m[2])]++;if(gate(m[3]))day(m[4].slice(0,10)).exit[bin(m[4])]++;}
for(const r of linked){const desc=r.DESCRIPTION;const num=k=>{const v=desc.match(new RegExp(k+':([^,]*)'))?.[1]?.trim();return v&&Number.isFinite(Number(v))?Number(v):null;};const names=desc.match(/공연명:([\s\S]*),공연관람객수:/)?.[1]||'';day(r.ISSUED_DATE.slice(0,10)).snapshots.push({hour:+r.ISSUED_DATE.slice(11,13),cars:num('주차대수'),attendance:num('공연관람객수'),rain:num('강수량'),names});}
const included=[],excluded=[];
for(const d of [...days.values()].sort((a,b)=>a.date.localeCompare(b.date))){const hours=new Set(d.snapshots.map(s=>s.hour));const usable=d.allEntry>0&&d.min.slice(11,13)==='00'&&d.max.slice(11,13)==='23'&&hours.size===24;
 if(!usable){excluded.push(d.date);continue;}
 const maxAttendance=Math.max(...d.snapshots.map(s=>s.attendance??0));const peak=d.snapshots.find(s=>s.attendance===maxAttendance);
 included.push({date:d.date,attendance:maxAttendance,eventNames:peak?.names||'',rain:d.snapshots.some(s=>s.rain>0),entry:d.entry,exit:d.exit,sourceParkingPeak:Math.max(...d.snapshots.map(s=>s.cars??0))});
}
const output={version:1,sourceYear:2025,scope:'동2문·남2문·북2문 통과 기록',sources:sources.map(s=>({name:s.name,sha256:s.sha256,rows:s.rows.length})),audit:{rawRows:raw.length,linkedRows:sources[1].rows.length,linkedSnapshots:linked.length,linkedTripRowsIgnored:sources[1].rows.length-linked.length,invalidTrips:invalid,duplicates,excludedDays:excluded,availableDays:included.length},limitations:['2025년 전체 자료가 아닌 일부 기간의 추출본입니다.','입차·출차 시각은 게이트 통과 시각입니다. 줄 대기시간과 주차공간 탐색시간은 기록되지 않았습니다.','연계 파일의 주차대수 집계 범위가 불명확하여 과거 잔여면수 계산에 사용하지 않습니다.','일별 관람객 규모는 시간별 기록의 최댓값이며 개별 공연의 확정 관객 수가 아닙니다.','하루 시작·끝 입차 기록과 24개 시간대 연계값을 확인했지만 원천 데이터의 완전성은 보장되지 않습니다.'],days:included};
fs.mkdirSync('data',{recursive:true});fs.writeFileSync('data/history.json',JSON.stringify(output));
console.log(JSON.stringify({audit:output.audit,days:included.map(d=>({date:d.date,attendance:d.attendance,entries:d.entry.reduce((a,b)=>a+b,0),exits:d.exit.reduce((a,b)=>a+b,0)}))}));
