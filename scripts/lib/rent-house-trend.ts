// 원룸·다가구 시세 흐름(2026-12-01 사용자 '공통적인 건 다 똑같이'). 빌라·오피스텔·아파트는 건물별 이력에서 흐름을 내지만
// 원룸·다가구는 건물 이력이 없어(지번 일부 비공개) 수집 때 동·시군구별로 미리 계산해 작은 파일로 남긴다.
// 키: '시도||'(시·도 전체), '시도|시군구|'(시·군·구), '시도|시군구|동'. 칸 나누기·잣대는 src/lib/rent-trend.ts와 같다: 최근 36개월을 3개월씩 12칸, 칸 10건 미만은 감춤, 1년 변화는 두 해 모두 30건 이상.
import { regionOfDeal } from './rent-lawd.ts';
import { lastMonths, RENT_RULE, type Deal } from './rent.ts';
import { monthIndex } from './rent-buildings.ts';

export const HT = { WIN: 3, N: 12, MIN: RENT_RULE.RANGE_MIN, YOY_MIN: RENT_RULE.INDEX_MIN } as const;
/** 한 지역: [전세 칸별 건수 12, 전세 칸별 중위 12(감춤 null), 월세 칸별 건수, 월세 칸별 중위, 1년 변화 전세 %, 월세 %] */
export type HouseTrendRow = [number[], (number | null)[], number[], (number | null)[], number | null, number | null];
export interface HouseTrendFile { v: 1; from: string; to: string; generatedAt: string; a: Record<string, HouseTrendRow> }

const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); const i = (s.length - 1) / 2; return Math.round((s[Math.floor(i)] + s[Math.ceil(i)]) / 2); };
const yoyOf = (ws: number[][]) => {
  const prev = ws.slice(HT.N - 8, HT.N - 4).flat(), cur = ws.slice(HT.N - 4).flat();
  if (prev.length < HT.YOY_MIN || cur.length < HT.YOY_MIN) return null;
  const a = median(prev), b = median(cur);
  return Math.round(((b - a) / a) * 1000) / 10;
};

export function houseTrend(all: Deal[], { now = new Date() } = {}): HouseTrendFile {
  const { from, to, deals } = lastMonths(all.filter((d) => d.type === 'house'), HT.WIN * HT.N, now);
  const span = from ? monthIndex(from, to) + 1 : 0, off = span - HT.WIN * HT.N;
  const acc = new Map<string, { j: number[][]; w: number[][] }>();
  const get = (k: string) => { let x = acc.get(k); if (!x) { x = { j: Array.from({ length: HT.N }, () => []), w: Array.from({ length: HT.N }, () => []) }; acc.set(k, x); } return x; };
  for (const d of deals) {
    const r = regionOfDeal(d.code, d.dong);
    if (!r) continue;
    const w = Math.floor((monthIndex(from, d.ym) - off) / HT.WIN);
    if (w < 0 || w >= HT.N) continue;
    for (const k of [`${r.sido}||`, `${r.sido}|${r.sigungu}|`, `${r.sido}|${r.sigungu}|${d.dong}`]) { const x = get(k); if (d.monthly === 0) x.j[w].push(d.deposit); else x.w[w].push(d.monthly); }
  }
  const a: Record<string, HouseTrendRow> = {};
  for (const [k, x] of acc) {
    const v = (ws: number[][]) => ws.map((xs) => (xs.length >= HT.MIN ? median(xs) : null));
    a[k] = [x.j.map((xs) => xs.length), v(x.j), x.w.map((xs) => xs.length), v(x.w), yoyOf(x.j), yoyOf(x.w)];
  }
  return { v: 1, from, to, generatedAt: new Date().toISOString(), a };
}
