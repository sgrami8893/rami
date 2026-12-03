// 걸어서 10분·산책길·내 월세 기준(2026-12-03 사용자 '우리 동네 지도를 많이 발전시켜 보자', '다른 동네 구경도 같은 기능으로').
// 어느 동 화면에서나 같은 칸(DongNear.astro). 동 가운데를 기본 자리로 빌드 때 계산해 페이지에 싣고(받을 것 없음),
// 자리를 옮길 때만 브라우저가 /geo/near-life.json을 받아 다시 센다. 사실 숫자만, 판정 없음.
import { walkMin } from '../../scripts/lib/tour.ts';
import { nearPark, keepPark, type ParkRow } from '../../scripts/lib/parks.ts';
import { MART } from '../../scripts/lib/shops.ts';
import type { ShopRow } from '../../scripts/lib/shops.ts';
import { PHARM, CLINIC, pharmHours } from './life-places.ts';
import { stats } from './rent.ts';
import { dongCode } from './move.ts';
import { BASE_RATE, conversionRate } from '../../scripts/lib/rent-calc.ts';

/** 걸어서 10분 = 직선 약 515m(사이트 공통 어림 walkMin: 직선 × 1.3 ÷ 분당 67m) */
export const WALK10_M = Math.round((10 * 67) / 1.3);
export const RATE = conversionRate(BASE_RATE);

const shopFiles = import.meta.glob<{ default: { rows: ShopRow[] } }>('../data/life/shops.json', { eager: true });
const parkFiles = import.meta.glob<{ default: { at?: string; rows: ParkRow[] } }>('../data/life/parks.json', { eager: true });
const tourFiles = import.meta.glob<{ default: { rows: { k: string; n: string; lat: number; lng: number; s?: string }[] } }>('../data/life/tour.json', { eager: true });
const osm = parkFiles['../data/life/parks.json']?.default ?? null;
export const PARK_AT = osm?.at ?? null;
const norm = (s: string) => s.replace(/\s|\([^)]*\)/g, '');
// 공원: OSM 경계(있으면) + 도시공원 표준데이터 점(OSM에 같은 이름이 300m 안에 없을 때만). 걷는 공원만(어린이공원·소공원은 표준데이터 받을 때 이미 뺌)
const PARKS: ParkRow[] = (() => {
  const a = [...(osm?.rows ?? [])];
  const near = (p: ParkRow, lat: number, lng: number) => Math.hypot(p[1] - lat, (p[2] - lng) * 0.79) * 111_320 < 300;
  for (const r of tourFiles['../data/life/tour.json']?.default.rows ?? []) {
    if (r.k !== 'park') continue;
    const s = Number(r.s); if (!keepPark(r.n, s > 0 ? s : 3000)) continue;
    if (a.some((p) => norm(p[0]) === norm(r.n) && near(p, r.lat, r.lng))) continue;
    a.push([r.n, r.lat, r.lng, s > 0 ? s : 0, []]);
  }
  return a;
})();
const MARTS = (shopFiles['../data/life/shops.json']?.default.rows ?? []).filter((r) => r[0] === 'mart' && MART.test(r[1].split(',')[0].replace(/\s/g, ''))).map((r) => [r[2], r[3], r[1].split(',')[0].trim()] as [number, number, string]);

// 0.01도 칸
const cellOf = (lat: number, lng: number) => `${Math.floor(lat * 100)}|${Math.floor(lng * 100)}`;
function grid<T>(xs: T[], ll: (x: T) => [number, number][]) { const g = new Map<string, Set<T>>(); for (const x of xs) for (const [a, b] of ll(x)) { const c = cellOf(a, b); (g.get(c) ?? g.set(c, new Set()).get(c)!).add(x); } return g; }
const around = <T>(g: Map<string, Set<T>>, c: [number, number], k = 1) => { const o = new Set<T>(); const la = Math.floor(c[0] * 100), ln = Math.floor(c[1] * 100); for (let i = -k; i <= k; i++) for (let j = -k; j <= k; j++) for (const x of g.get(`${la + i}|${ln + j}`) ?? []) o.add(x); return [...o]; };
const meters = (a: [number, number], b: [number, number]) => { const k = Math.cos((a[0] * Math.PI) / 180); return Math.hypot(b[0] - a[0], (b[1] - a[1]) * k) * 111_320; };
const ringPts = (p: ParkRow): [number, number][] => { const o: [number, number][] = [[p[1], p[2]]]; for (let i = 0; i + 1 < p[4].length; i += 2) o.push([p[4][i], p[4][i + 1]]); return o; };
const gPh = grid(PHARM, (p) => [[p.lat, p.lng]]), gCl = grid(CLINIC, (p) => [[p.lat, p.lng]]), gMt = grid(MARTS, (m) => [[m[0], m[1]]]), gPk = grid(PARKS, ringPts);

/** 페이지에 싣는 모양(짧은 칸 이름): 약국·병원 [위도, 경도, 이름, 운영시간(pharmHours), 24시간 1/0] · 마트 [위도, 경도, 이름] · 공원 [이름, 경계까지 위도, 경도, 걸어서 분, 넓이㎡] */
export type Walk10 = { c: [number, number]; ph: [number, number, string, string, number][]; cl: [number, number, string, string, number][]; mt: [number, number, string][]; pk: [string, number, number, number, number][] };
const r5 = (v: number) => Math.round(v * 1e5) / 1e5;
export function walk10(c: [number, number] | null | undefined): Walk10 | null {
  if (!c) return null;
  const R = WALK10_M;
  const pl = <T extends { lat: number; lng: number }>(xs: T[]) => xs.filter((p) => meters(c, [p.lat, p.lng]) <= R).sort((a, b) => meters(c, [a.lat, a.lng]) - meters(c, [b.lat, b.lng]));
  const ph = pl(around(gPh, c)).map((p) => [p.lat, p.lng, p.name, pharmHours(p), p.days.some((d) => d && d[0] === '0000' && d[1] === '2400') ? 1 : 0] as [number, number, string, string, number]);
  const cl = pl(around(gCl, c)).map((p) => [p.lat, p.lng, p.name, pharmHours(p), 0] as [number, number, string, string, number]);
  const mt = around(gMt, c).filter((m) => meters(c, [m[0], m[1]]) <= R).sort((a, b) => meters(c, [a[0], a[1]]) - meters(c, [b[0], b[1]]));
  return { c, ph, cl, mt, pk: parksNear(c, 10) };
}
/** 걸어서 max분 안 공원(경계에서 가장 가까운 점까지), 가까운 순. 같은 이름은 하나 */
export function parksNear(c: [number, number], max: number): [string, number, number, number, number][] {
  const seen = new Set<string>();
  return around(gPk, c, 2).map((p) => { const s = nearPark(c, p); return { p, s, m: walkMin(s.d) }; })
    .filter((x) => x.m <= max).sort((a, b) => a.s.d - b.s.d)
    .filter((x) => (seen.has(norm(x.p[0])) ? false : (seen.add(norm(x.p[0])), true)))
    .map((x) => [x.p[0], r5(x.s.q[0]), r5(x.s.q[1]), x.s.d === 0 ? 0 : x.m, x.p[3]]);
}
/** 산책길 지도에 그릴 공원 경계(가까운 큰 공원 몇 곳) */
export function parkShapes(c: [number, number], max = 15, n = 4): { n: string; ring: [number, number][]; a: number }[] {
  const names = new Set(parksNear(c, max).map((p) => norm(p[0])));
  return around(gPk, c, 2).filter((p) => names.has(norm(p[0])) && p[4].length >= 8 && p[3] >= 10000).sort((a, b) => b[3] - a[3]).slice(0, n)
    .map((p) => ({ n: p[0], a: p[3], ring: ringPts(p).slice(1) }));
}
/** 자리를 옮길 때 브라우저가 받는 전체 자료(/geo/near-life.json). 약국은 /geo/pharmacy.json을 같이 쓴다 */
export const nearLifeAll = () => ({
  cl: CLINIC.map((p) => [r5(p.lat), r5(p.lng), p.name, pharmHours(p)]),
  mt: MARTS.map((m) => [r5(m[0]), r5(m[1]), m[2]]),
  pk: PARKS.map((p) => [p[0], p[1], p[2], p[3], p[4]]),
});

// ── 내 월세 기준(시안 1) ──
// 집 종류·넓이 띠마다 '보통 한 달 값' = 보통 월세 + 보통 보증금 × 법정 전환율 상한 ÷ 12(#338과 같은 셈). 전세는 보통 전세 보증금.
export const MR_TYPES = ['villa', 'officetel', 'apt', 'house'] as const;
export const MR_BANDS = ['a20', 'a40', 'a60', 'a85', 'over'] as const;
type Band = { key: string; n: number; jeonseMedian?: number | null; wolseDepositMedian?: number | null; wolseMonthlyMedian?: number | null };
const share = (dep: number) => Math.round((dep * RATE) / 100 / 12);
/** 띠 하나: [한 달 값(월세 쪽) | null, 거래 수, 전세 보통 | null] */
export type MrBand = [number | null, number, number | null];
/** 동 하나: 종류마다 [띠 5개, 재계약 월세 보통 %|null, 재계약 전세 보통 %|null, 재계약 건수] (자료 없는 종류는 null) */
export type MrDong = ([MrBand[], number | null, number | null, number] | null)[];
export function mrOf(a: { byType: Record<string, unknown> }): MrDong {
  return MR_TYPES.map((t) => {
    const x = a.byType[t] as { bands?: Band[]; renew?: { wolse?: { median?: number; n?: number }; jeonse?: { median?: number; n?: number } } } | undefined;
    if (!x?.bands?.length) return null;
    const bands = MR_BANDS.map((k) => { const b = x.bands!.find((y) => y.key === k); if (!b) return [null, 0, null] as MrBand; const w = b.wolseMonthlyMedian != null && b.wolseDepositMedian != null ? b.wolseMonthlyMedian + share(b.wolseDepositMedian) : null; return [w, b.n, b.jeonseMedian ?? null] as MrBand; });
    const rw = x.renew?.wolse, rj = x.renew?.jeonse;
    return [bands, rw?.n && rw.n >= 10 ? rw.median ?? null : null, rj?.n && rj.n >= 10 ? rj.median ?? null : null, (rw?.n ?? 0) + (rj?.n ?? 0)];
  });
}
/** 모든 동: 동 코드 → MrDong (/geo/myrent.json, 내 월세를 넣은 사람만 받는다) */
export function mrAll(): Record<string, MrDong> {
  const o: Record<string, MrDong> = {};
  for (const a of stats.areas) { if (!a.dong) continue; const c = dongCode(a.sido as never, a.sigungu, a.dong); if (c) o[c] = mrOf(a as never); }
  return o;
}
