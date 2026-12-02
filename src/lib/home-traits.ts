// 첫 화면 '동네마다 두드러진 점'(2026-12-02 사용자: "데이터를 그냥 보여 주기만 하는 사이트가 아니라 가공하고 제공하는 사이트", A안 혼자/둘이).
// 동마다 여러 공공자료(가까운 역·역까지 오르막·생활 가게·천변/공원·20~30대·아이 비율)를 묶고, 수도권 동 가운데 값보다 나은 것만 남긴다.
// 나쁜 점·점수·순위 말은 만들지 않는다(사용자 '굳이 나쁜 걸 쓸 필요 없다'). 남은 것 가운데 수도권에서 더 드문 것부터 이름표 2개.
// 계산은 동네 찾기 동 화면과 같은 자료(kok-more.ts l, elev.ts, life.ts). 바꾸기 쉽게 규칙은 이 파일 한 곳에만 둔다.
import sub from '../data/subway.json' with { type: 'json' };
import { kokMore } from './kok-more.ts';
import { lifeOf, AGE_ALL } from './life.ts';
import { FLAT_M } from './elev.ts';
import { walkMin } from '../../scripts/lib/tour.ts';
import { shopsNear } from './shops.ts';

const S = (sub as unknown as { s: [string, string, number, number][] }).s;
const meters = (a: [number, number], b: [number, number]) => Math.hypot(b[0] - a[0], (b[1] - a[1]) * Math.cos((a[0] * Math.PI) / 180)) * 111_320;

/** 두드러진 점(남은 것만 값이 있다). 역: [역 이름, 걸어서 분, 오르막 없음 1]. 가게: 걸어서 분. 비율: % */
export type Trait = { st?: [string, number, 0 | 1]; la?: number; gy?: number; yo?: number; gr?: [string, number]; pe?: number; ma?: number; ki?: number };
/** [두드러진 점, 혼자 이름표 2개, 둘이 이름표 2개] */
export type HomeT = [Trait, string[], string[]];

type Raw = { st: [string, number, 0 | 1] | null; la: number; gy: number; yo: number | null; gr: [string, number] | null; pe: number; ma: number; ki: number | null };
let cache: Map<string, HomeT> | null = null;

/** 동 가운데 자리로 역·헬스장을 채운다(kok-more는 동 가운데를 내보내지 않아 explore.ts가 넘겨준다) */
export function buildHomeTraits(centers: Map<string, [number, number]>): Map<string, HomeT> {
  if (cache?.size) return cache;
  const more = kokMore().d;
  const rows: { c: string; r: Raw }[] = [];
  for (const [c, ll] of centers) {
    const l = more[c]?.l; if (!l) continue;
    const [up, , mart, laund, ped, gname, gmin] = l as [number | null, number, number, number, number, string, number];
    let best = Infinity, bn = '';
    for (const s of S) { const d = meters(ll, [s[2], s[3]]); if (d < best) { best = d; bn = s[0]; } }
    const smin = walkMin(best);
    const gym = shopsNear(ll).find((x) => x.k === 'gym')?.min ?? 0;
    const life = lifeOf(c);
    const big = (life?.pop ?? 0) >= 300; // 사람이 아주 적은 곳(리·공단)은 비율을 쓰지 않는다
    rows.push({ c, r: {
      st: smin <= 15 ? [bn, smin, up != null && up <= FLAT_M ? 1 : 0] : null,
      la: laund || 0, gy: gym || 0, yo: big ? life?.young ?? null : null,
      gr: gname && gmin ? [gname, gmin] : null, pe: ped || 0, ma: mart || 0, ki: big ? life?.kids ?? null : null,
    } });
  }
  // 비율(20·30대·아이)은 수도권 전체보다 1.2배 넘을 때만(2026-12-02 점검: 28% vs 26.4%에도 '또래 많음'이 붙어 뜻이 흐렸다), 이름표는 '많음' 대신 실제 %.
  // 수도권 동 가운데 값(분은 작을수록, 비율은 클수록 낫다) + 그 값보다 나은 동 사이에서 얼마나 드문지(0~1)
  const sorted = (f: (r: Raw) => number | null | undefined) => rows.map((x) => f(x.r)).filter((v): v is number => v != null && v > 0).sort((a, b) => a - b);
  const mk = (f: (r: Raw) => number | null | undefined, small: boolean, floor?: number | null) => {
    const v = sorted(f), mid = v.length ? v[v.length >> 1] : 0;
    return (r: Raw) => {
      const x = f(r); if (x == null || x <= 0 || !v.length) return -1;
      if (small ? x > mid : x <= Math.max(mid, floor ?? 0)) return -1; // 가운데 값보다 낫지 않으면 쓰지 않는다
      let lo = 0, hi = v.length; while (lo < hi) { const m = (lo + hi) >> 1; if (v[m] < x) lo = m + 1; else hi = m; }
      const p = lo / v.length; return small ? 1 - p : p;
    };
  };
  const P = {
    st: mk((r) => r.st?.[1], true), la: mk((r) => r.la, true), gy: mk((r) => r.gy, true), gr: mk((r) => r.gr?.[1], true),
    pe: mk((r) => r.pe, true), ma: mk((r) => r.ma, true), yo: mk((r) => r.yo, false, AGE_ALL.young * 1.2), ki: mk((r) => r.ki, false, AGE_ALL.kids * 1.2),
  };
  const out = new Map<string, HomeT>();
  const short = (n: string) => (n.length > 7 ? (/(천|강)$/.test(n) ? '천변' : '공원') : n);
  for (const { c, r } of rows) {
    const t: Trait = {}, solo: [number, string][] = [], duo: [number, string][] = [];
    const ps = P.st(r), pl = P.la(r), pg = P.gy(r), pr = P.gr(r), pp = P.pe(r), pm = P.ma(r), py = P.yo(r), pk = P.ki(r);
    if (ps >= 0 && r.st) { t.st = r.st; const s = `역 ${r.st[2] ? '평지 ' : ''}${r.st[1]}분`; solo.push([ps + (r.st[2] ? 0.15 : 0), s]); duo.push([ps - 0.2, s]); }
    else if (r.st?.[2]) { t.st = r.st; solo.push([0.5, '역까지 평지']); duo.push([0.5, '역까지 평지']); }
    if (pl >= 0) { t.la = r.la; solo.push([pl, `빨래방 ${r.la}분`]); }
    if (pg >= 0) { t.gy = r.gy; solo.push([pg - 0.35, `헬스장 ${r.gy}분`]); }
    if (py >= 0) { t.yo = r.yo!; solo.push([py - 0.25, `20·30대 ${Math.round(r.yo!)}%`]); }
    if (pr >= 0 && r.gr) { t.gr = r.gr; const s = `${short(r.gr[0])} ${r.gr[1]}분`; solo.push([pr, s]); duo.push([pr, s]); }
    if (pp >= 0) { t.pe = r.pe; duo.push([pp, `소아과 ${r.pe}분`]); }
    if (pm >= 0) { t.ma = r.ma; duo.push([pm + 0.05, `마트 ${r.ma}분`]); }
    if (pk >= 0) { t.ki = r.ki!; duo.push([pk, `아이 ${Math.round(r.ki!)}%`]); }
    const top = (a: [number, string][]) => a.sort((x, y) => y[0] - x[0]).slice(0, 2).map((x) => x[1]);
    if (Object.keys(t).length) out.set(c, [t, top(solo), top(duo)]);
  }
  cache = out;
  return out;
}
