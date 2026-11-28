let map = null,
  polyline = null,
  markers = [],
  ready = false,
  mapKey = null,
  callback = null,
  requesting = false,
  lastRoute = null;
const el = (id) => document.getElementById(id);
const errors = {
  KEY_REQUIRED: '지도·길찾기 API 연결을 준비하고 있습니다.',
  NAVER_AUTH: '네이버 API 인증 또는 이용 설정을 확인해야 합니다.',
  NAVER_UNAVAILABLE: '네이버 경로 서비스에 연결하지 못했습니다.',
  DESTINATION_UNVERIFIED: '주차장 위치를 정확히 확인하지 못했습니다.',
  NO_PARK_ROUTE: '현재 위치에서 공원까지의 자동차 경로를 찾지 못했습니다.',
  INVALID_POSITION: '대한민국 내 위치에서 이용해 주세요.',
  TIMEOUT: '경로 조회가 지연되고 있습니다. 잠시 후 다시 시도해 주세요.',
};
async function loadMap() {
  if (map) return true;
  if (!mapKey) return false;
  try {
    await new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://oapi.map.naver.com/openapi/v3/maps.js?ncpKeyId=' + encodeURIComponent(mapKey);
      const timer = setTimeout(() => {
        script.remove();
        reject(new Error('TIMEOUT'));
      }, 12000);
      script.onload = () => {
        clearTimeout(timer);
        resolve();
      };
      script.onerror = () => {
        clearTimeout(timer);
        script.remove();
        reject(new Error('MAP_FAILED'));
      };
      document.head.appendChild(script);
    });
    if (!window.naver?.maps) throw new Error();
    el('route-map').replaceChildren();
    map = new window.naver.maps.Map(el('route-map'), {
      center: new window.naver.maps.LatLng(37.519, 127.121),
      zoom: 13,
    });
    return true;
  } catch {
    el('route-map').textContent =
      '지도를 불러오지 못했습니다. 네이버 지도 허용 도메인과 앱 설정을 확인해 주세요.';
    return false;
  }
}
export function showRoute(origin, destination, all, mode = 'direct') {
  if (!origin || !destination || !map) return;
  const signature = all.updatedAt + destination.id + mode;
  if (lastRoute === signature) return;
  lastRoute = signature;
  const k = window.naver.maps;
  polyline?.setMap(null);
  markers.forEach((m) => m.setMap(null));
  markers = [];
  const points = destination.outbound.geometry.map(([lng, lat]) => new k.LatLng(lat, lng));
  if (points.length) {
    polyline = new k.Polyline({
      map,
      path: points,
      strokeWeight: 5,
      strokeColor: mode === 'pnr' ? '#217658' : '#0a2a70',
      strokeOpacity: 0.85,
      strokeStyle: 'solid',
    });
  }
  const originPoint = new k.LatLng(origin.lat, origin.lng),
    endPoint = new k.LatLng(destination.lat, destination.lng);
  markers.push(
    new k.Marker({ map, position: originPoint, title: '현재 위치' }),
    new k.Marker({ map, position: endPoint, title: destination.name }),
  );
  const bounds = new k.LatLngBounds();
  bounds.extend(originPoint);
  bounds.extend(endPoint);
  points.forEach((p) => bounds.extend(p));
  const width = el('route-map').clientWidth;
  const side = width < 600 ? 48 : 96;
  map.fitBounds(bounds, { top: 72, right: side, bottom: 72, left: side });
}
async function locate() {
  if (requesting) return;
  if (mapKey) await loadMap();
  if (!ready) {
    el('location-status').textContent = errors.KEY_REQUIRED;
    return;
  }
  if (!navigator.geolocation) {
    el('location-status').textContent = '이 브라우저에서는 현재 위치를 확인할 수 없습니다.';
    return;
  }
  requesting = true;
  const button = el('locate');
  button.disabled = true;
  button.textContent = '현재 위치 확인 중';
  el('location-status').textContent = '브라우저의 위치 사용 요청을 허용해 주세요.';
  try {
    const pos = await new Promise((resolve, reject) =>
      navigator.geolocation.getCurrentPosition(resolve, reject, {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 60000,
      }),
    );
    const origin = { lat: pos.coords.latitude, lng: pos.coords.longitude };
    button.textContent = '자동차 경로 비교 중';
    el('position-label').textContent = '현재 위치 확인 완료';
    el('location-status').textContent = '공원과 환승주차장까지의 왕복 자동차 경로를 비교하고 있습니다.';
    await loadMap();
    const response = await fetch('/api/routes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(origin),
      signal: AbortSignal.timeout(20000),
    });
    const data = await response.json();
    if (!response.ok || !data.direct) throw new Error(data.error || 'ROUTE_UNAVAILABLE');
    el('location-status').textContent = '현재 위치 기준 경로 비교가 완료되었습니다.';
    callback(data, origin);
  } catch (error) {
    if (error.code === 1)
      el('location-status').textContent =
        '위치 사용이 거부되었습니다. 브라우저 주소창의 사이트 권한에서 위치를 허용한 뒤 다시 눌러 주세요.';
    else if (error.code === 2 || error.code === 3)
      el('location-status').textContent =
        '현재 위치를 확인하지 못했습니다. 기기의 위치 서비스를 켠 뒤 다시 시도해 주세요.';
    else
      el('location-status').textContent =
        errors[error.message] || '경로를 가져오지 못했습니다. 잠시 후 다시 시도해 주세요.';
  } finally {
    requesting = false;
    button.disabled = false;
    button.textContent = '현재 위치로 경로 찾기';
  }
}
export async function setupLocation(onRoutes) {
  callback = onRoutes;
  el('locate').onclick = locate;
  try {
    const response = await fetch('/api/map-config');
    if (!response.ok) throw new Error();
    const config = await response.json();
    mapKey = config.clientId;
    ready = Boolean(mapKey && config.routingReady);
    if (mapKey) await loadMap();
    if (!ready) {
      el('location-status').textContent = errors.KEY_REQUIRED;
      el('route-map').textContent = '네이버 지도·길찾기 연결 준비 중입니다.';
    }
  } catch {
    el('location-status').textContent =
      '지도 연결 상태를 확인하지 못했습니다. 새로고침 후 다시 시도해 주세요.';
  }
}
