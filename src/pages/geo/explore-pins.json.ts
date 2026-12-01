// 첫 화면 둘러보기 지도의 동 단계 핀(시장·공원·볼거리·축제, src/lib/explore.ts)
import type { APIRoute } from 'astro';
import { explorePins } from '../../lib/explore.ts';
export const GET: APIRoute = () => new Response(JSON.stringify(explorePins()), { headers: { 'Content-Type': 'application/json' } });
