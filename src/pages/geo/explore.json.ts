// 첫 화면 '동네 알아 가기 지도'의 시·군·구·동 이름표(src/lib/explore.ts)
import type { APIRoute } from 'astro';
import { exploreIndex } from '../../lib/explore.ts';
export const GET: APIRoute = () => new Response(JSON.stringify(exploreIndex()), { headers: { 'Content-Type': 'application/json' } });
