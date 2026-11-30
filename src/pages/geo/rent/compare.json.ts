// 동네 비교(/rent/compare/)·이사 준비(/rent/move/)용 동별 숫자 색인. 경계 없이 숫자만(src/lib/move.ts compareIndex).
import type { APIRoute } from 'astro';
import { compareIndex } from '../../../lib/move.ts';
import { HAS_PAGES } from '../../../lib/rent.ts';
export const GET: APIRoute = () => new Response(JSON.stringify(HAS_PAGES ? compareIndex() : null), { headers: { 'Content-Type': 'application/json' } });
