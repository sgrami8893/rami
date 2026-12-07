// 아이가 있다면 — 어린이집(2026-12-04 개선 11): 이 동 집들에서 가장 가까운 어린이집까지 걸어서 분(집들 가운데 값).
// 가장 가까운 곳이 국공립이 아니면 가장 가까운 국공립도 같이. 직장 어린이집은 그 회사 사람만 다녀서 뺀다.
// 자료: 어린이집정보공개포털(scripts/fetch-childcare.ts → src/data/life/childcare.json). 판정·순위 없음, 입소는 대기 순서라 '가까운 곳'이라고만.
import { walkMin } from '../../scripts/lib/tour.ts';
import { unent } from './life-places.ts';

type Row = [string, string, number, number, string, string, string, string, number | null, number | null];
const files = import.meta.glob<{ default: { at: string; rows: Row[] } }>('../data/life/childcare.json', { eager: true });
const rows = ((Object.values(files)[0]?.default?.rows ?? []) as Row[]).filter((r) => r.length >= 10 && r[7] !== '직장');
const grid = new Map<string, Row[]>();
for (const r of rows) { const g = `${Math.floor(r[2] * 50)}|${Math.floor(r[3] * 50)}`; (grid.get(g) ?? grid.set(g, []).get(g)!).push(r); }
const meters = (a: [number, number], b: [number, number]) => { const k = Math.cos((a[0] * Math.PI) / 180); return Math.hypot(b[0] - a[0], (b[1] - a[1]) * k) * 111_320; };
function near(c: [number, number], ok: (r: Row) => boolean) {
  const la = Math.floor(c[0] * 50), ln = Math.floor(c[1] * 50);
  let best: Row | null = null, bd = Infinity;
  for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (const r of grid.get(`${la + i}|${ln + j}`) ?? []) { if (!ok(r)) continue; const d = meters(c, [r[2], r[3]]); if (d < bd) { bd = d; best = r; } }
  return best ? { r: best, min: walkMin(bd) } : null;
}
const med = (v: number[]) => { const s = [...v].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : null; };
export type Daycare = { name: string; kind: string; min: number; pub: boolean; lat: number; lng: number };
/** [가장 가까운 곳, (그게 국공립이 아니면) 가장 가까운 국공립] */
export function daycares(homes: [number, number][], center: [number, number] | null): Daycare[] {
  if (!rows.length) return [];
  const pts = homes.length >= 10 ? homes : center ? [center] : [];
  if (!pts.length) return [];
  const mid: [number, number] = [pts.reduce((a, p) => a + p[0], 0) / pts.length, pts.reduce((a, p) => a + p[1], 0) / pts.length];
  const one = (ok: (r: Row) => boolean): Daycare | null => {
    const n = near(mid, ok); const m = med(pts.map((p) => near(p, ok)?.min).filter((x): x is number => x != null));
    return n && m != null ? { name: unent(n.r[1]), kind: n.r[7], min: m, pub: n.r[7] === '국공립', lat: n.r[2], lng: n.r[3] } : null;
  };
  const any = one(() => true);
  if (!any) return [];
  if (any.pub) return [any];
  const pub = one((r) => r[7] === '국공립');
  return pub ? [any, pub] : [any];
}
