// 아이 키우기(2026-12-03 개선 32): 이 동 집들에서 가장 가까운 공립 초·중학교까지 걸어서 분, 그 학교 학급당 학생 수.
// 자료: 학교알리미 공시(scripts/fetch-schools.ts → src/data/life/schools.json). 배정 학교는 따로 정해지므로 '가까운 학교'라고만 쓴다.
// 판정·순위 없음. 학급당 학생 수는 수도권 같은 학교급 가운데 값과 나란히.
import { walkMin } from '../../scripts/lib/tour.ts';

type Row = [string, string, number, number, number | null, number | null, string?, string?];
const files = import.meta.glob<{ default: { at: string; year: number; rows: Row[] } }>('../data/life/schools.json', { eager: true });
const data = Object.values(files)[0]?.default ?? null;
// 사립·국립(부설)은 배정 학교가 아니라 뺀다. 설립 칸이 없던 옛 파일은 이름으로 거른다
const pub = (r: Row) => (r[6] ? r[6] === '공립' : !/(대학교|사범|부설|부속)/.test(r[1]));
const rows = (data?.rows ?? []).filter(pub);
export const SCHOOL_AT = data?.at ?? null, SCHOOL_YEAR = data?.year ?? null;
const med = (v: number[]) => { const s = [...v].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : null; };
export const CLASS_MID = { e: med(rows.filter((r) => r[0] === 'e' && r[4]).map((r) => r[4]!)), m: med(rows.filter((r) => r[0] === 'm' && r[4]).map((r) => r[4]!)) };

const grid = new Map<string, Row[]>();
for (const r of rows) { const g = `${r[0]}|${Math.floor(r[2] * 50)}|${Math.floor(r[3] * 50)}`; (grid.get(g) ?? grid.set(g, []).get(g)!).push(r); }
const meters = (a: [number, number], b: [number, number]) => { const k = Math.cos((a[0] * Math.PI) / 180); return Math.hypot(b[0] - a[0], (b[1] - a[1]) * k) * 111_320; };
/** 가장 가까운 한 곳(주변 5×5 칸, 약 4km 안) */
// 중학교는 남녀공학을 먼저(남중·여중만 가까우면 아이에 따라 못 감). 남녀공학이 없으면 아무 곳
const coed = (r: Row) => !r[7] ? !/(여자|남자)중/.test(r[1]) : r[7] === '남녀공학';
function nearest(k: 'e' | 'm', c: [number, number]) {
  if (k === 'm') return near(k, c, coed) ?? near(k, c, () => true);
  return near(k, c, () => true);
}
function near(k: 'e' | 'm', c: [number, number], ok: (r: Row) => boolean) {
  const la = Math.floor(c[0] * 50), ln = Math.floor(c[1] * 50);
  let best: Row | null = null, bd = Infinity;
  for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (const r of grid.get(`${k}|${la + i}|${ln + j}`) ?? []) { if (!ok(r)) continue; const d = meters(c, [r[2], r[3]]); if (d < bd) { bd = d; best = r; } }
  return best ? { r: best, min: walkMin(bd) } : null;
}
export type KidSchool = { k: 'e' | 'm'; name: string; min: number; per: number | null; mid: number | null; lat: number; lng: number; homes: number };
/** 집들(전월세 거래 건물, 10곳 이상)마다 가장 가까운 학교까지 분의 가운데 값, 학교는 집들 가운데에서 가장 가까운 곳. 집이 적으면 동 가운데에서 */
export function kidSchools(homes: [number, number][], center: [number, number] | null): KidSchool[] {
  if (!rows.length) return [];
  const pts = homes.length >= 10 ? homes : center ? [center] : [];
  if (!pts.length) return [];
  const mid: [number, number] = [pts.reduce((a, p) => a + p[0], 0) / pts.length, pts.reduce((a, p) => a + p[1], 0) / pts.length];
  return (['e', 'm'] as const).map((k) => {
    const one = nearest(k, mid);
    const mins = pts.map((p) => nearest(k, p)?.min).filter((m): m is number => m != null);
    const m = med(mins);
    if (!one || m == null) return null;
    return { k, name: one.r[1], min: m, per: one.r[4], mid: CLASS_MID[k], lat: one.r[2], lng: one.r[3], homes: pts.length };
  }).filter((x): x is KidSchool => !!x);
}
/** '서울망원초등학교' → '망원초' */
export const schoolShort = (n: string) => n.replace(/^(서울|인천|경기)(?=.{2,}(초|중)등?학교$)/, '').replace(/초등학교$/, '초').replace(/중학교$/, '중');
