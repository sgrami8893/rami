// 동네 콕보기 '예산 안 거래 수' 색인(src/lib/kok.ts). 동 코드 → 유형별 금액 칸 건수
import type { APIRoute } from 'astro';
import { kokIndex } from '../../lib/kok.ts';
import { HAS_PAGES } from '../../lib/rent.ts';
export const GET: APIRoute = () => new Response(JSON.stringify(HAS_PAGES ? kokIndex() : null), { headers: { 'Content-Type': 'application/json' } });
