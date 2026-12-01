// 동네 찾기 '담은 동네 나란히'용 색인(src/lib/kok-more.ts). 비교 화면을 열 때만 받는다
import type { APIRoute } from 'astro';
import { kokMore } from '../../lib/kok-more.ts';
import { HAS_PAGES } from '../../lib/rent.ts';
export const GET: APIRoute = () => new Response(JSON.stringify(HAS_PAGES ? kokMore() : null), { headers: { 'Content-Type': 'application/json' } });
