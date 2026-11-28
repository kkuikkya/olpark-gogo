import { routeRequest } from '../lib/routes.js';

// POST /api/routes : 현재 위치 → 공원/환승주차장 왕복 자동차 경로 (네이버 Directions)
export function POST(request) {
  return routeRequest(request, process.env);
}
