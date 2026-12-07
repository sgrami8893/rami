// 모든 Pages Functions(/api/*) 응답에 보안 헤더를 붙인다(2026-12-07 보안 점검).
// public/_headers는 정적 파일에만 붙고 함수 응답에는 안 붙는다. 그래서 운영자 통계 화면(GET /api/ev)이 남의 사이트 틀 안에 들어갈 수 있었다.
// 함수 응답에는 우리 HTML 화면이 /api/ev 하나뿐이라 CSP는 그 화면이 쓰는 인라인 스타일·스크립트만 허용하고, 다른 곳으로는 아무것도 못 보내게 잠근다.
const HEADERS: Record<string, string> = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Strict-Transport-Security': 'max-age=31536000',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Permissions-Policy': 'geolocation=(), camera=(), microphone=(), payment=()',
  'Content-Security-Policy': "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
};

export const securityHeaders = (res: Response): Response => {
  const out = new Response(res.body, res); // 함수가 만든 응답 헤더는 바꿀 수 없을 때가 있어 복사본에 붙인다
  for (const [k, v] of Object.entries(HEADERS)) if (!out.headers.has(k)) out.headers.set(k, v);
  return out;
};

export const onRequest = async ({ next }: { next: () => Promise<Response> }) => securityHeaders(await next());
