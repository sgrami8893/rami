// 동 코드 → 재계약 오른 폭 대표 한 줄 [집 종류, 전세|월세, 가운데 %, 건수]. '담은 곳' 내 계약 만기 칸이 우리 동네 숫자를 붙일 때 쓴다(2026-12-04).
import type { APIRoute } from 'astro';
import { stats } from '../../lib/rent.ts';
import { dongCode } from '../../lib/move.ts';
import { renewTop } from '../../lib/renew-top.ts';
export const GET: APIRoute = () => {
  const out: Record<string, [string, string, number, number]> = {};
  for (const a of stats.areas) {
    if (a.dong === null) continue;
    const c = dongCode(a.sido, a.sigungu, a.dong), t = renewTop(a);
    if (c && t) out[c] = [t.nm, t.k, t.d.median, t.d.n];
  }
  return new Response(JSON.stringify(out), { headers: { 'Content-Type': 'application/json' } });
};
