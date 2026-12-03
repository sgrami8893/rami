// 내 월세 기준 지도(2026-12-03): 동 코드 → 집 종류·넓이 띠마다 보통 한 달 값. 내 월세를 넣은 사람의 브라우저만 받는다(넣은 값은 보내지 않음).
import type { APIRoute } from 'astro';
import { mrAll, RATE } from '../../lib/near-life.ts';
export const GET: APIRoute = () => new Response(JSON.stringify({ rate: RATE, d: mrAll() }), { headers: { 'Content-Type': 'application/json' } });
