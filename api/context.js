import { getCachedContext } from '../lib/context.js';

// GET /api/context : 올림픽공원·서울시 주차장, 기상청 실황 (키는 서버에서만 사용)
export async function GET() {
  const headers = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' };
  try {
    return new Response(JSON.stringify(await getCachedContext(process.env)), { headers });
  } catch {
    const down = { status: 'UNAVAILABLE', error: 'SERVER_ERROR' };
    const body = { updatedAt: new Date().toISOString(), parking: down, weather: down, park: down };
    return new Response(JSON.stringify(body), { headers });
  }
}
