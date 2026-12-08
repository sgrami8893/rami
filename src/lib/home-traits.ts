// 첫 화면 '동네마다 두드러진 점'(2026-12-02 사용자: "데이터를 그냥 보여 주기만 하는 사이트가 아니라 가공하고 제공하는 사이트").
// 2026-12-04 다시 고름(사용자 "헬스장 가까운 게 좋은 건가? 다 있는 거 아닌가?" → 설계 문서·시안 A + 칩 '추천으로'):
//   ① 흔한 것은 뺀다: 수도권 사람 75% 넘게가 걸어서 10분 안인 종류(헬스장·마트·편의점·카페)는 이름표 후보가 아니다(점검 C-9 spread.mjs와 같은 기준).
//   ② 그 동이 정말 두드러질 때만: 수도권 사람 기준 위 20% 안이고, 가운데 값보다 5분 넘게 가까울 때(막차는 20분 넘게 늦을 때, 비율은 1.2배 넘을 때).
//   ③ 사실 숫자만, 가운데보다 못한 값은 쓰지 않는다(나쁜 점·점수·순위 말 없음).
// 동마다 남은 것 가운데 더 드문 것부터 이름표 2개. 칩(역까지·출근·공원·천)용 값은 모든 동에 따로 내보낸다(Chip).
// 계산은 동 화면과 같은 자료(kok-more.ts l, elev.ts, life.ts, shops.ts, commute-hubs.ts, lasttrain.ts). 규칙은 이 파일 한 곳에만 둔다.
import sub from '../data/subway.json' with { type: 'json' };
import { kokMore } from './kok-more.ts';
import { lifeOf, AGE_ALL } from './life.ts';
import { FLAT_M } from './elev.ts';
import { walkMin } from '../../scripts/lib/tour.ts';
import { shopsNear } from './shops.ts';
import { HUBS, hubRows } from './commute-hubs.ts';
import { lastOf } from './lasttrain.ts';
import { clock } from './clock.ts';
import { COMMON_SHARE, COMMON_MIN } from './common.ts';

const S = (sub as unknown as { s: [string, string, number, number][] }).s;
const meters = (a: [number, number], b: [number, number]) => Math.hypot(b[0] - a[0], (b[1] - a[1]) * Math.cos((a[0] * Math.PI) / 180)) * 111_320;

/** 두드러진 점(남은 것만 값이 있다). 역: [역 이름, 걸어서 분, 오르막 없음 1]. 가게: 걸어서 분. 비율: %. 출근: [큰 직장 거리, 분].
 *  막차: 집 앞 역 막차 [늦은 쪽 분(자정 넘기면 24:49 = 1489), 역, 가는 쪽 끝 역, 반대쪽 분 | null, 반대쪽 끝 역 | null](2026-12-07 결정 2: 막차는 어느 역에서인지·두 방향) */
export type LastT = [number, string, string, number | null, string | null];
export type Trait = { st?: [string, number, 0 | 1]; la?: number; gy?: number; yo?: number; gr?: [string, number]; pe?: number; ma?: number; ki?: number; lb?: number; hb?: [string, number]; ls?: LastT };
/** [두드러진 점, 이름표 2개, 이름표 2개(옛 '둘이' 자리, 지금은 같은 것)] */
export type HomeT = [Trait, string[], string[]];
/** 칩 층 값(모든 동): [역까지 걸어서 분, 큰 직장 거리 짧은 이름, 출근 분, 공원·천 이름, 걸어서 분] */
export type Chip = [number | null, string | null, number | null, string | null, number | null];

/** 흔함 기준(점검 C-9와 같음, src/lib/common.ts 한 곳) */
export { COMMON_SHARE, COMMON_MIN };
/** 이름표에 쓰는 큰 직장 거리 짧은 이름 */
const HUB_SHORT: Record<string, string> = { 디지털미디어시티역: 'DMC', 가산디지털단지역: '가산', 구로디지털단지역: '구로디지털', 정부과천청사역: '과천청사', 을지로입구역: '을지로', 마곡나루역: '마곡' };
export const hubShort = (n: string) => HUB_SHORT[n] ?? n.replace(/역$/, '');
// 긴 이름은 줄여 쓰되, 이름 없는 '공원 7분'은 쓰지 않는다(2026-12-03 버그 찾기 24번: 어느 공원인지 알 수 없었다). 천·강은 '천변'
export const greenShort = (n: string) => { if (/(천|강)$/.test(n) && n.length > 7) return '천변'; const c = n.replace(/\s+/g, '').replace(/근린공원$/, '공원').replace(/공원공원$/, '공원'); return c.length <= 8 ? c : null; };

type Raw = { pop: number; st: [string, number, 0 | 1]; la: number | null; gy: number | null; ma: number | null; pe: number | null; lb: number | null; gr: [string, number] | null; hb: [string, number] | null; ls: number | null; lt: LastT | null; yo: number | null; ki: number | null };
/** 이름표 후보 한 가지: 값 꺼내기 · 작을수록 나음 · 가운데보다 이만큼 나아야 · 무게(같은 드묾이면 앞에) · 글자 · 흔함 검사 대상 */
type Item = { k: keyof Trait; v: (r: Raw) => number | null; small: boolean; gap: number | null; w: number; text: (r: Raw) => string | null; walk?: boolean };
const ITEMS: Item[] = [
  { k: 'st', v: (r) => r.st[1], small: true, gap: 5, w: 0.15, text: (r) => `${r.st[0]}역 ${r.st[1]}분${r.st[2] ? ', 오르막 없음' : ''}` }, // 어느 역인지 적고 '평지'(우리끼리 말) 대신 쉬운 말(2026-12-08 문구 검사)
  { k: 'hb', v: (r) => r.hb?.[1] ?? null, small: true, gap: 8, w: 0.05, text: (r) => (r.hb ? `${hubShort(r.hb[0])} 출근 ${r.hb[1]}분` : null) },
  { k: 'gr', v: (r) => (r.gr && greenShort(r.gr[0]) ? r.gr[1] : null), small: true, gap: 5, w: 0, text: (r) => (r.gr ? `${greenShort(r.gr[0])} ${r.gr[1]}분` : null) },
  { k: 'lb', v: (r) => r.lb, small: true, gap: 5, w: 0, text: (r) => `도서관 ${r.lb}분`, walk: true },
  { k: 'pe', v: (r) => r.pe, small: true, gap: 5, w: -0.05, text: (r) => `소아과 ${r.pe}분`, walk: true },
  { k: 'ls', v: (r) => r.ls, small: false, gap: 20, w: -0.05, text: (r) => (r.lt ? `${r.lt[1]}역 막차 ${clock(r.lt[0])}` : null) },
  { k: 'la', v: (r) => r.la, small: true, gap: 5, w: -0.25, text: (r) => `빨래방 ${r.la}분`, walk: true },
  { k: 'gy', v: (r) => r.gy, small: true, gap: 5, w: -0.35, text: (r) => `헬스장 ${r.gy}분`, walk: true },
  { k: 'ma', v: (r) => r.ma, small: true, gap: 5, w: -0.1, text: (r) => `마트 ${r.ma}분`, walk: true },
  { k: 'yo', v: (r) => r.yo, small: false, gap: null, w: -0.2, text: (r) => `20·30대 주민 ${Math.round(r.yo!)}%` }, // 무엇의 %인지(2026-12-08 처음 온 손님 검사)
  { k: 'ki', v: (r) => r.ki, small: false, gap: null, w: -0.2, text: (r) => `아이 주민 ${Math.round(r.ki!)}%` },
];

let cache: { t: Map<string, HomeT>; c: Map<string, Chip> } | null = null;

/** 동 가운데 자리로 역·가게·막차를 채운다(kok-more는 동 가운데를 내보내지 않아 explore.ts가 넘겨준다) */
export function buildHomeTraits(centers: Map<string, [number, number]>): Map<string, HomeT> { return build(centers).t; }
export function buildHomeChips(centers: Map<string, [number, number]>): Map<string, Chip> { return build(centers).c; }

/** 집 앞 역 막차: 늦은 쪽 분(이름표·견주기)과 [분, 역, 끝 역, 반대쪽 분, 반대쪽 끝 역] */
function lastT(ll: [number, number]): { ls: number | null; lt: LastT | null } {
  const x = lastOf(ll);
  if (!x || !(x.wk > 0)) return { ls: null, lt: null };
  return { ls: x.wk, lt: [x.wk, x.st, x.term, x.back?.wk ?? null, x.back?.term ?? null] };
}

function build(centers: Map<string, [number, number]>) {
  if (cache?.t.size) return cache;
  const more = kokMore().d;
  const hub = new Map<string, [string, number]>();
  for (const h of HUBS) for (const r of hubRows(h)) { const b = hub.get(r.code); if (!b || r.min < b[1]) hub.set(r.code, [h.name, r.min]); }
  const rows: { c: string; r: Raw }[] = [];
  for (const [c, ll] of centers) {
    const l = more[c]?.l; if (!l) continue;
    const [up, , , , , gname, gmin] = l as [number | null, number, number, number, number, string, number];
    let best = Infinity, bn = '';
    for (const s of S) { const d = meters(ll, [s[2], s[3]]); if (d < best) { best = d; bn = s[0]; } }
    const sh = new Map(shopsNear(ll).map((x) => [x.k, x.min]));
    const life = lifeOf(c), pop = life?.pop ?? 0;
    const big = pop >= 300; // 사람이 아주 적은 곳(리·공단)은 비율을 쓰지 않는다
    rows.push({ c, r: {
      pop, st: [bn, walkMin(best), up != null && up <= FLAT_M ? 1 : 0],
      la: sh.get('laundry') ?? null, gy: sh.get('gym') ?? null, ma: sh.get('mart') ?? null, pe: sh.get('kids') ?? null, lb: sh.get('lib') ?? null,
      gr: gname && gmin ? [gname, gmin] : null, hb: hub.get(c) ?? null, ...lastT(ll),
      yo: big ? life?.young ?? null : null, ki: big ? life?.kids ?? null : null,
    } });
  }
  // 수도권 사람 수로 무게를 둔 분포(사람 300명 넘는 동만). 없는 값은 '멀다'(분) · '낮다'(비율·막차)로 센다
  const base = rows.filter((x) => x.r.pop >= 300), T = base.reduce((a, x) => a + x.r.pop, 0) || 1;
  const dist = new Map<keyof Trait, [number, number][]>();
  for (const it of ITEMS) dist.set(it.k, base.map((x) => [it.v(x.r) ?? (it.small ? 999 : -1), x.r.pop] as [number, number]).sort((a, b) => a[0] - b[0]));
  const q = (d: [number, number][], p: number) => { let a = 0; for (const [x, w] of d) { a += w; if (a >= p * T) return x; } return d.at(-1)?.[0] ?? 0; };
  const better = (d: [number, number][], v: number, small: boolean) => d.reduce((a, [x, w]) => a + ((small ? x <= v : x >= v) ? w : 0), 0) / T;
  const common = (k: keyof Trait) => dist.get(k)!.reduce((a, [x, w]) => a + (x <= COMMON_MIN ? w : 0), 0) / T >= COMMON_SHARE;
  const items = ITEMS.filter((it) => !(it.walk && common(it.k))); // ① 흔한 종류 빼기(지금 헬스장·마트)
  const stat = new Map(items.map((it) => { const d = dist.get(it.k)!; return [it.k, { d, mid: q(d, 0.5), top: q(d, it.small ? 0.2 : 0.8) }] as const; }));
  const AGE_FLOOR: Partial<Record<keyof Trait, number>> = { yo: (AGE_ALL.young ?? 0) * 1.2, ki: (AGE_ALL.kids ?? 0) * 1.2 };

  const cand: { c: string; t: Trait; l: [number, keyof Trait, string][] }[] = [];
  for (const { c, r } of rows) {
    const t: Trait = {}, l: [number, keyof Trait, string][] = [];
    for (const it of items) {
      const v = it.v(r); if (v == null) continue;
      const s = stat.get(it.k)!;
      // 카드 문장·동네 찾기 힌트용 사실은 가운데 값보다 나으면 남기고(예전 기준), 이름표는 ② 기준을 넘을 때만
      const fine = it.small ? v <= s.mid : it.gap == null ? v >= Math.max(s.mid, AGE_FLOOR[it.k] ?? 0) : v > s.mid;
      if (!fine) continue;
      (t as Record<string, unknown>)[it.k] = it.k === 'st' ? r.st : it.k === 'gr' ? r.gr : it.k === 'hb' ? r.hb : it.k === 'ls' ? r.lt : v;
      const ok = it.small ? v <= s.top && s.mid - v >= it.gap! : it.gap == null ? v >= s.top && v >= Math.max(s.mid * 1.2, AGE_FLOOR[it.k] ?? 0) : v >= s.top && v - s.mid >= it.gap;
      if (!ok) continue;
      const txt = it.text(r); if (!txt) continue;
      l.push([it.w + 1 - better(s.d, v, it.small), it.k, txt]);
    }
    // 역까지 평지는 가깝지 않아도 사실 하나(카드 문장·동네 찾기 '역까지 평지'에서 씀), 이름표에는 두드러질 때만
    if (!t.st && r.st[2] && r.st[1] <= 15) t.st = r.st;
    if (Object.keys(t).length) cand.push({ c, t, l: l.sort((a, b) => b[0] - a[0]) });
  }
  // 이웃끼리 같은 말 줄이기(2026-12-02 사용자 '한 줄이 다 비슷해'): 가까운 동 8곳이 먼저 고른 종류와 같은 종류는 이웃 수만큼 조금 깎는다. 사실은 그대로, 순서만
  const first = new Map(cand.map((x) => [x.c, x.l[0]?.[1]]));
  const near = (c: string) => {
    const at = centers.get(c); if (!at) return [];
    return cand.map((x) => [x.c, centers.get(x.c)!] as const).filter(([k, ll]) => k !== c && ll && Math.abs(ll[0] - at[0]) < 0.03 && Math.abs(ll[1] - at[1]) < 0.04)
      .sort((a, b) => meters(at, a[1]) - meters(at, b[1])).slice(0, 8).map(([k]) => k);
  };
  const out = new Map<string, HomeT>();
  for (const x of cand) {
    const nb = near(x.c);
    const pick = x.l.map(([v, k, s]) => [v - 0.06 * nb.filter((o) => first.get(o) === k).length, s] as [number, string]).sort((a, b) => b[0] - a[0]).slice(0, 2).map((y) => y[1]);
    out.set(x.c, [x.t, pick, pick]);
  }
  const chips = new Map<string, Chip>();
  for (const { c, r } of rows) {
    const g = r.gr && greenShort(r.gr[0]);
    chips.set(c, [r.st[1] <= 60 ? r.st[1] : null, r.hb ? hubShort(r.hb[0]) : null, r.hb?.[1] ?? null, g || null, g ? r.gr![1] : null]);
  }
  cache = { t: out, c: chips };
  return cache;
}
