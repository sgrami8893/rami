// 담은 곳 지도(/my/)의 동 색인: 동 코드 → 자리·이름·좋은 점 한 줄·동네 화면·경계 파일(src/lib/explore.ts myIndex). 담은 동네 코드만 이 브라우저에 있고 서버로 보내지 않는다.
import type { APIRoute } from 'astro';
import { myIndex } from '../../lib/explore.ts';
export const GET: APIRoute = () => new Response(JSON.stringify(myIndex()), { headers: { 'Content-Type': 'application/json' } });
