// 동네 시세 흐름(2026-11-30): 건물별 실거래 이력(최근 36개월)을 3개월씩 12칸으로 묶어 전세 중위 보증금·월세 중위 월세를 낸다.
// - 칸은 자료 끝 달에 맞춰 자른다(예: 26.08~10, 26.05~07 …) → 12칸 모두 석 달로 같고, 1년·2년 전 '같은 석 달'끼리 비교된다.
// - 한 칸 거래가 TREND_MIN건 미만이면 그 칸 값은 감춘다(선이 끊김). 그린 칸이 TREND_DRAW_MIN 미만이면 흐름을 그리지 않는다.
// - 사실 숫자(중위값·건수·차이)만. 오름·내림을 좋다/나쁘다로 말하지 않는다. 층·계약일(일)은 원자료에 없다.
// - 지번 없는 거래는 건물 이력에 없어 빠진다(동 통계 rent-stats와 건수가 조금 다를 수 있음).
import { buildingRows, buildingFiles } from './rent-buildings.ts';
const fileOf = (sido: string, slug: string) => `${sido}__${slug}`; // rent-geo.ts와 같은 규칙(순환 import 피함)
import { RENT_RULE } from '../../scripts/lib/rent.ts';
import type { HouseTrendFile } from '../../scripts/lib/rent-house-trend.ts';
// 원룸·다가구(h)는 건물 이력이 없어 수집 때 미리 계산한 파일을 붙인다(2026-12-01, scripts/lib/rent-house-trend.ts). 없으면 원룸 흐름 없음
const HTF = Object.values(import.meta.glob('../data/rent-house-trend.json', { eager: true, import: 'default' }))[0] as HouseTrendFile | undefined;

export const TREND_WIN = 3, TREND_N = 12;
export const TREND_MIN = RENT_RULE.RANGE_MIN; // 범위 막대와 같은 잣대(10건)
export const TREND_DRAW_MIN = 6;
export type TKey = 'v' | 'o' | 'a' | 'h';
export type Pt = { n: number; v: number | null };
export type TSeries = { j: Pt[]; w: Pt[] };
/** 1년 변화: 최근 12개월 중위 vs 그 전 12개월 중위(%, 소수 1자리). 두 해 모두 YOY_MIN건 이상일 때만 */
export type Yoy = { j: number | null; w: number | null };
export type Trend = { labels: string[]; ranges: string[]; byType: Partial<Record<TKey, TSeries>>; yoy: Partial<Record<TKey, Yoy>> };
export const YOY_MIN = RENT_RULE.INDEX_MIN; // 지도 '거래 적음'과 같은 잣대(30건)
const TK = ['v', 'o', 'a'] as const; // 건물 이력에서 세는 유형(원룸 h는 아래 trendOf에서 파일로 붙임)
/** 원룸 흐름 파일이 있는지 */
export const HAS_HOUSE_TREND = !!HTF;

const median = (xs: number[]) => { const s = xs.sort((a, b) => a - b); const i = (s.length - 1) / 2; return Math.round((s[Math.floor(i)] + s[Math.ceil(i)]) / 2); };
const ymOf = (from: string, k: number) => { const t = Number(from.slice(0, 4)) * 12 + Number(from.slice(5, 7)) - 1 + k; return `${String(Math.floor(t / 12)).slice(2)}.${String((t % 12) + 1).padStart(2, '0')}`; };

type Acc = { j: number[][]; w: number[][] };
const newAcc = (): Acc => ({ j: Array.from({ length: TREND_N }, () => []), w: Array.from({ length: TREND_N }, () => []) });
const yoyOf = (ws: number[][]) => {
  const prev = ws.slice(TREND_N - 8, TREND_N - 4).flat(), cur = ws.slice(TREND_N - 4).flat();
  if (prev.length < YOY_MIN || cur.length < YOY_MIN) return null;
  const a = median(prev), b = median(cur);
  return Math.round(((b - a) / a) * 1000) / 10;
};
const finish = (a: Acc): TSeries => {
  const f = (xs: number[]): Pt => ({ n: xs.length, v: xs.length >= TREND_MIN ? median(xs) : null });
  return { j: a.j.map(f), w: a.w.map(f) };
};

let meta: { from: string; span: number } | null = null;
const cache = new Map<string, Trend | null>();

/** 시·군·구 파일 하나 → 동별 + 전체 누적(한 번만 돈다) */
function accumulate(files: string[], dong: string | null) {
  const acc: Record<Exclude<TKey, 'h'>, Acc> = { v: newAcc(), o: newAcc(), a: newAcc() };
  let any = false;
  for (const file of files) {
    const g = buildingRows(file);
    if (!g) continue;
    const span = (Number(g.to.slice(0, 4)) - Number(g.from.slice(0, 4))) * 12 + Number(g.to.slice(5, 7)) - Number(g.from.slice(5, 7)) + 1;
    meta ??= { from: g.from, span };
    const off = span - TREND_WIN * TREND_N; // 자료가 36개월보다 길면 앞을 버리고, 짧으면 앞 칸이 빈다
    for (const r of g.rows) {
      if (dong !== null && r[1] !== dong) continue;
      const t = TK[r[4]];
      for (const u of r[8] as number[][]) for (let i = 1; i + 2 < u.length; i += 3) {
        const w = Math.floor((u[i] - off) / TREND_WIN);
        if (w < 0 || w >= TREND_N) continue;
        any = true;
        if (u[i + 2] === 0) acc[t].j[w].push(u[i + 1]); else acc[t].w[w].push(u[i + 2]);
      }
    }
  }
  if (!any || !meta) return null;
  const off = meta.span - TREND_WIN * TREND_N;
  const labels = Array.from({ length: TREND_N }, (_, w) => ymOf(meta!.from, off + w * TREND_WIN));
  const ranges = labels.map((l, w) => `${l}~${ymOf(meta!.from, off + w * TREND_WIN + TREND_WIN - 1).slice(3)}`);
  const byType: Trend['byType'] = {}, yoy: Trend['yoy'] = {};
  for (const t of TK) {
    yoy[t] = { j: yoyOf(acc[t].j), w: yoyOf(acc[t].w) }; // finish가 배열을 정렬하므로 먼저
    const s = finish(acc[t]); if (s.j.some((p) => p.n) || s.w.some((p) => p.n)) byType[t] = s;
  }
  return { labels, ranges, byType, yoy } satisfies Trend;
}

export function trendOf(sido: string, sigungu?: string, dong?: string | null): Trend | null {
  const k = `${sido}|${sigungu ?? ''}|${dong ?? ''}`;
  if (cache.has(k)) return cache.get(k)!;
  const files = sigungu ? [fileOf(sido, sigungu)] : buildingFiles().filter((f) => f.startsWith(`${sido}__`));
  let r: Trend | null = accumulate(files, dong ?? null);
  const h = HTF?.a[k];
  if (h && HTF) {
    if (!r) { // 건물 이력이 없는 곳: 원룸 파일 기간으로 칸 이름을 만든다
      const span = (Number(HTF.to.slice(0, 4)) - Number(HTF.from.slice(0, 4))) * 12 + Number(HTF.to.slice(5, 7)) - Number(HTF.from.slice(5, 7)) + 1, off = span - TREND_WIN * TREND_N;
      const labels = Array.from({ length: TREND_N }, (_, w) => ymOf(HTF.from, off + w * TREND_WIN));
      r = { labels, ranges: labels.map((l, w) => `${l}~${ymOf(HTF.from, off + w * TREND_WIN + TREND_WIN - 1).slice(3)}`), byType: {}, yoy: {} };
    }
    const pts = (ns: number[], vs: (number | null)[]): Pt[] => ns.map((n, i) => ({ n, v: vs[i] }));
    r.byType.h = { j: pts(h[0], h[1]), w: pts(h[2], h[3]) };
    r.yoy.h = { j: h[4], w: h[5] };
  }
  cache.set(k, r);
  return r;
}

/** 그릴 만한지: 값 있는 칸이 TREND_DRAW_MIN 이상 */
export const drawable = (pts?: Pt[]) => !!pts && pts.filter((p) => p.v !== null).length >= TREND_DRAW_MIN;
/** 마지막 칸과 k칸 앞(같은 석 달) 차이. 둘 다 있어야 */
export function delta(pts: Pt[], back: number) {
  const a = pts[pts.length - 1 - back]?.v, b = pts[pts.length - 1]?.v;
  if (a == null || b == null) return null;
  return { from: a, to: b, d: b - a, pct: Math.round(((b - a) / a) * 1000) / 10 };
}
