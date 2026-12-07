// 아이가 있다면 — 유치원(2026-12-03 개선 11): 이 동 집들에서 가장 가까운 유치원까지 걸어서 분(집들 가운데 값).
// 가장 가까운 곳이 사립이면 가장 가까운 공립(병설·단설)도 같이. 자료: 유치원알리미 공시(scripts/fetch-kinders.ts → src/data/life/kinders.json).
// 판정·순위 없음, 사실 숫자만. 입학은 추첨(처음학교로)이라 '가까운 곳'이라고만 쓴다.
import { walkMin } from '../../scripts/lib/tour.ts';

type Row = [string, number, number, string, number | null];
const files = import.meta.glob<{ default: { at: string; rows: Row[] } }>('../data/life/kinders.json', { eager: true });
const data = Object.values(files)[0]?.default ?? null;
const rows = data?.rows ?? [];
export const KINDER_AT = data?.at ?? null;
const isPub = (r: Row) => r[3].startsWith('공립') || r[3].startsWith('국립');
const grid = new Map<string, Row[]>();
for (const r of rows) { const g = `${Math.floor(r[1] * 50)}|${Math.floor(r[2] * 50)}`; (grid.get(g) ?? grid.set(g, []).get(g)!).push(r); }
const meters = (a: [number, number], b: [number, number]) => { const k = Math.cos((a[0] * Math.PI) / 180); return Math.hypot(b[0] - a[0], (b[1] - a[1]) * k) * 111_320; };
/** 가장 가까운 한 곳(주변 5×5 칸, 약 4km 안) */
function near(c: [number, number], ok: (r: Row) => boolean) {
  const la = Math.floor(c[0] * 50), ln = Math.floor(c[1] * 50);
  let best: Row | null = null, bd = Infinity;
  for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (const r of grid.get(`${la + i}|${ln + j}`) ?? []) { if (!ok(r)) continue; const d = meters(c, [r[1], r[2]]); if (d < bd) { bd = d; best = r; } }
  return best ? { r: best, min: walkMin(bd) } : null;
}
const med = (v: number[]) => { const s = [...v].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : null; };
export type Kinder = { name: string; min: number; pub: boolean; lat: number; lng: number };
/** [가장 가까운 곳, (그게 사립이면) 가장 가까운 공립]. 분은 집들마다 잰 값의 가운데 값 */
export function kinders(homes: [number, number][], center: [number, number] | null): Kinder[] {
  if (!rows.length) return [];
  const pts = homes.length >= 10 ? homes : center ? [center] : [];
  if (!pts.length) return [];
  const mid: [number, number] = [pts.reduce((a, p) => a + p[0], 0) / pts.length, pts.reduce((a, p) => a + p[1], 0) / pts.length];
  const one = (ok: (r: Row) => boolean): Kinder | null => {
    const n = near(mid, ok); const m = med(pts.map((p) => near(p, ok)?.min).filter((x): x is number => x != null));
    return n && m != null ? { name: n.r[0], min: m, pub: isPub(n.r), lat: n.r[1], lng: n.r[2] } : null;
  };
  const any = one(() => true);
  if (!any) return [];
  if (any.pub) return [any];
  const pub = one(isPub);
  return pub ? [any, pub] : [any];
}
/** '서울청운초등학교병설유치원' → '청운초 병설유치원' */
export const kinderShort = (n: string) => n.replace(/^(서울|인천|경기)(?=.{2,}초등학교병설)/, '').replace(/초등학교병설유치원$/, '초 병설유치원');
