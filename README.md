# 올공갈까

올림픽공원 공연·행사 방문 시 **공원 직행**과 **환승주차(P+R)** 의 왕복 시간·비용을 비교하고, 공연 후 귀가편까지의 여유를 계산하는 웹 서비스입니다. 독립 제작 시연 서비스이며 공식 기관 서비스가 아닙니다.

## 구조

```
web/            정적 화면 (Vercel이 그대로 배포)
  index.html, style.css, home-trip.css
  app.js        화면 렌더링·이벤트
  engine.js     계산 모듈 (요금·지연·추천). 화면과 서버가 함께 사용
  location.js   현재 위치·네이버 지도
  home-trip.js / home-trip-model.js   귀가 시간 체크
api/            Vercel 서버리스 함수
  context.js    GET  /api/context    공원 주차·서울시 주차장·기상청 실황 (5분/1분 캐시)
  routes.js     POST /api/routes     현재 위치 → 공원/환승주차장 왕복 자동차 경로
  map-config.js GET  /api/map-config 지도 Client ID와 경로 조회 가능 여부
lib/            서버 로직 (외부 API 호출·정규화)
test/           node:test 테스트
server.mjs      로컬 개발 서버 (Vercel과 같은 경로)
```

빌드 단계와 외부 패키지가 없습니다. Node.js 20 이상이면 됩니다.

## 실행

```powershell
npm run dev    # http://localhost:3000  (.env 파일이 있으면 자동으로 읽음)
npm test
```

## 환경변수

| 변수 | 용도 |
|---|---|
| `KSPO_PARKING_API_KEY` | 올림픽공원 주차대수 (한국체육산업개발) |
| `SEOUL_OPEN_DATA_API_KEY` | 서울시 공영주차장 실시간 잔여석·요금 |
| `KMA_SERVICE_KEY` | 기상청 초단기실황 |
| `NAVER_MAP_CLIENT_ID` | 네이버 지도 SDK (브라우저에 공개됨) |
| `NAVER_MAP_CLIENT_SECRET` | 네이버 Directions 5 (서버 전용) |
| `NAVER_ROUTE_DESTINATIONS_JSON` | 경로 목적지 좌표 |

`NAVER_ROUTE_DESTINATIONS_JSON` 형식 (`park-south` 필수, 환승주차장 id는 `web/engine.js`의 `hubs` 참고):

```json
[{"id":"park-south","lat":37.5,"lng":127.1,"verified":true},{"id":"hub-0","lat":37.5,"lng":127.1,"verified":true}]
```

키가 없거나 호출이 실패하면 기본값(시연값)임을 화면에 표시하며, 오류 응답에 키·요청 URL을 포함하지 않습니다.

## 배포 (Vercel)

```powershell
npx vercel login
npx vercel          # 최초 1회 프로젝트 연결
npx vercel --prod
```

환경변수는 Vercel 대시보드 → Settings → Environment Variables에 등록합니다. 네이버 클라우드 콘솔의 Maps 앱 **Web 서비스 URL**에 배포 주소를 추가해야 지도가 표시됩니다.

## 계산 기준

- 입·출차 지연: 현재 공원 주차대수(조회 실패 시 1,662대) + 관람객 2만 명 × 0.061대. 입차 `3 + 40 × max(0, 피크/2200 − 0.85)`분, 출차 `1.8 × 유입/26.5 ÷ 2`분.
- 지연 합계 20/40/60분 기준으로 여유·보통·혼잡·매우 혼잡. 공원 이용률 구간 50/70/90%는 공식 parking.do 구간 참고.
- 추천: 비용 절약 + 시간 단축 × 250원/분 > 0 이면 환승주차. 잔여석 10면 미만 후보 제외.
- 주행시간은 조회 시점 교통 기준 왕복 자동차 경로이며, 지하철·도보는 명세서 고정 시간입니다. 주차비는 명세서 요금(서울시 API 요금이 있으면 그 값)입니다.
- 서울시 주차장은 이름이 유일하게 일치하고 30분 이내 관측값이 있는 경우에만 실시간 잔여석을 사용합니다.

## 디자인·출처

- 색상: 한국체육산업개발 CI Blue #0A2A70, Sky Blue #1B99C4, Orange #FF7F00 + 공원 녹색. 공식 로고는 사용하지 않았습니다. (https://www.ksponco.or.kr/olympicpark/menu.es?mid=a10604020000)
- 남2문주차장 좌표: https://www.openstreetmap.org/way/76425891 (© OpenStreetMap contributors / ODbL)
- 환승주차장 좌표: 천호 https://parking.loveash.kr/parking/30307 · 복정 https://parking.loveash.kr/parking/33185 · 잠실 https://parking.govpped.com/parking/123-2-000001 · 신천유수지 https://parking.govpped.com/parking/123-2-000003
