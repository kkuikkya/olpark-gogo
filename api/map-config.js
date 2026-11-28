// GET /api/map-config : 브라우저용 네이버 지도 Client ID (공개값)와 경로 조회 가능 여부
export function GET() {
  const { NAVER_MAP_CLIENT_ID: clientId, NAVER_MAP_CLIENT_SECRET: secret } = process.env;
  return new Response(
    JSON.stringify({ clientId: clientId || null, routingReady: Boolean(clientId && secret) }),
    {
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    },
  );
}
