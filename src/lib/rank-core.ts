// '내 집값, 이 동에서 어디쯤?'(2026-12-07 사용자 '좋아 12' + '할거면 매매전세도해') 셈. 브라우저(my-rank.ts)와 테스트가 같이 쓴다.
// 사실만: 줄 세운 자리와 건수. '싸다·비싸다' 같은 판정 말은 만들지 않는다.
export const RANK_MIN = 10; // 같은 조건 계약이 이보다 적으면 자리를 말하지 않는다
export type Kind = 'w' | 'j' | 's'; // 월세(한 달 값) · 전세(보증금) · 매매(매매가)
export type Rank = { n: number; below: number; same: number; above: number; /** 낮은 값부터 몇 번째(같은 값은 가운데) */ at: number; /** 100건으로 치면 몇 번째(1~100) */ per: number };

/** 오름차순 값들 가운데 v의 자리 */
export function rankOf(sorted: number[], v: number): Rank | null {
  const n = sorted.length;
  if (n < RANK_MIN) return null;
  let lo = 0, hi = n;
  while (lo < hi) { const m = (lo + hi) >> 1; if (sorted[m] < v) lo = m + 1; else hi = m; }
  const below = lo;
  hi = n;
  while (lo < hi) { const m = (lo + hi) >> 1; if (sorted[m] <= v) lo = m + 1; else hi = m; }
  const same = lo - below, above = n - lo;
  const at = Math.min(n, below + Math.max(1, Math.ceil(same / 2)));
  const per = Math.min(100, Math.max(1, Math.round(((below + same / 2) / n) * 100)));
  return { n, below, same, above, at, per };
}

export type Hist = { lo: number; hi: number; mid: number; bins: number[]; me: number };
const q = (s: number[], p: number) => s[Math.min(s.length - 1, Math.max(0, Math.round((s.length - 1) * p)))];
/** 막대 그림용: 아래 2%·위 2% 바깥 값은 양 끝 칸에 넣는다(드문 값 하나가 그림을 납작하게 하지 않게). me = 내 값이 든 칸 */
export function histOf(sorted: number[], v: number, bins = 14): Hist {
  const lo = q(sorted, 0.02), hi = Math.max(q(sorted, 0.98), lo + 1), w = (hi - lo) / bins;
  const at = (x: number) => Math.min(bins - 1, Math.max(0, Math.floor((x - lo) / w)));
  const out = Array.from({ length: bins }, () => 0);
  for (const x of sorted) out[at(x)]++;
  return { lo, hi, mid: q(sorted, 0.5), bins: out, me: at(v) };
}

/** 월세 한 달 값 = 월세 + 보증금 × 전환율 ÷ 12 (만 원, 반올림). 사이트 '내 월세와 견주기'와 같은 식 */
export const monthOf = (dep: number, mon: number, rate: number) => mon + Math.round((dep * rate) / 100 / 12);
/** 넓이 띠 0~4(전용 ㎡): 20 이하 · 40 · 60 · 85 · 넘게 (scripts/lib/rent.ts AREA_BANDS와 같은 경계) */
export const bandIdx = (a: number) => (a <= 20 ? 0 : a <= 40 ? 1 : a <= 60 ? 2 : a <= 85 ? 3 : 4);
