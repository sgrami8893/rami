// 첫 화면 둘러보기 지도의 시·군·구·동 카드(src/lib/explore.ts)
import type { APIRoute } from 'astro';
import { exploreIndex } from '../../lib/explore.ts';
export const GET: APIRoute = () => new Response(JSON.stringify(exploreIndex()), { headers: { 'Content-Type': 'application/json' } });
