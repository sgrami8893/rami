// 이사 준비 '담은 동네 나란히'용 생활 숫자 색인(src/lib/kok-cmp.ts). 비교 화면을 열 때만 받는다
import type { APIRoute } from 'astro';
import { kokCmp } from '../../lib/kok-cmp.ts';
import { HAS_PAGES } from '../../lib/rent.ts';
export const GET: APIRoute = () => new Response(JSON.stringify(HAS_PAGES ? kokCmp() : null), { headers: { 'Content-Type': 'application/json' } });
