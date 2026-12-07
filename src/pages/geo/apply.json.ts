// '임대·청약' 지도(/apply/)가 받는 핀·카드 자료(2026-12-07). 목록은 쪽(HTML)에 이미 있고, 지도는 이 파일로 핀을 그린다.
import type { APIRoute } from 'astro';
import { applyItems, APPLY_AT, APPLY_SAMPLE } from '../../lib/apply.ts';
export const GET: APIRoute = () => new Response(JSON.stringify({ at: APPLY_AT, sample: APPLY_SAMPLE, items: applyItems() }), { headers: { 'Content-Type': 'application/json' } });
