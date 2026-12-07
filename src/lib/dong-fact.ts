// 동마다 '알고 보면' 한 줄(2026-12-03 사용자 승인, 시안 A '한 줄 + 옆 동 한 줄').
// 이미 가진 자료로 그 동만 두드러지는 사실 하나. 아무것도 안 눌러도 보이고, 옆 동 사실이 붙어 다음 동이 궁금하게.
// 지킬 선: 판정·추천 말 없음(좋다·나쁘다·살기 좋은), 사실 숫자만. 모든 동에 같은 규칙, 두드러진 게 없으면 줄을 빼고 억지로 채우지 않는다.
// 집값은 쓰지 않는다(전월세 값은 전월세 메뉴에서만). 응급실·밤 병원은 '하루' 카드와 겹쳐 뺐다. 오르막처럼 나쁜 점으로 읽히는 것도 안 쓴다.
// 어디나 있는 것(카페처럼 수도권 사람 75% 넘게가 걸어서 10분 안인 종류)은 후보에서 뺀다(2026-12-07 사용자 전체 점검 결정 3번 추천대로,
// 첫 화면 이름표 home-traits.ts와 같은 기준 src/lib/common.ts. 전: 망원동 '걸어서 5분 안에 카페가 47곳').
// 고르는 순서: ① 수도권 동 가운데 위 6% 안(드문 순) → '수도권 동 N곳만' ② 아니면 시·군·구에서 혼자 1등 ③ 아니면 같은 이름 동.
// 시안·전체 목록: /mnt/project-files/dong-fact/
import sub from '../data/subway.json' with { type: 'json' };
import shopsJson from '../data/life/shops.json' with { type: 'json' };
import { KOK_PAGES, cmpRow } from './kok.ts';
import { dongCode } from './move.ts';
import { lastOf } from './lasttrain.ts';
import { clock } from './clock.ts';
import { walkOf, streamsNear } from './tour.ts';
import { HUBS, hubRows } from './commute-hubs.ts';
import { SPORT } from './life-places.ts';
import { lifeOf } from './life.ts';
import { walkMin } from '../../scripts/lib/tour.ts';
import { shopsNear } from './shops.ts';
import { isCommon } from './common.ts';

export type DongFact = { v: string; s: string; k: string };

const S = (sub as unknown as { s: [string, string, number, number][] }).s;
const SH = (shopsJson as unknown as { rows: [string, string, number, number, string?][] }).rows;
const km = (p: [number, number], q: [number, number]) => Math.hypot((p[0] - q[0]) * 111.32, (p[1] - q[1]) * 111.32 * Math.cos((p[0] * Math.PI) / 180));
const SIDO_SHORT: Record<string, string> = { seoul: '서울', gyeonggi: '경기', incheon: '인천' };
const nf = (v: number) => v.toLocaleString('ko-KR');
const clean = (n: string) => n.replace(/\s*\([^)]*\)/g, '').trim();
/** 수도권 동 가운데 위 몇 %까지를 '드문 사실'로 보나 */
export const RARE = 0.06;
/** 비율(20·30대·아이)은 사람이 이만큼 넘는 동만(리·공단의 작은 수로 튀지 않게) */
const RATIO_POP = 1000;

type Row = {
  code: string; sido: string; sg: string; dong: string;
  last: number | null; lastSt: string; lines: string[]; water: string[]; lib: number; hubs: number; sport: number;
  cafe: number; vet: number; pop: number | null; young: number | null; kids: number | null;
  waterMin: [string, number] | null; parkMin: [string, number] | null;
  /** 가게 종류마다 가장 가까운 곳까지 걸어서 분(흔함 판정용, shopsNear와 같은 값) */
  near?: Record<string, number | null>;
};

// 가게 칸 나누기(0.01도)
const grid = new Map<string, typeof SH>();
for (const r of SH) { if (r[0] !== 'cafe' && r[0] !== 'vet' && r[0] !== 'lib') continue; const c = `${Math.floor(r[2] * 100)}|${Math.floor(r[3] * 100)}`; (grid.get(c) ?? grid.set(c, []).get(c)!).push(r); }
function shopsAround(c: [number, number]) {
  const la = Math.floor(c[0] * 100), ln = Math.floor(c[1] * 100), out: { k: string; n: string; min: number }[] = [];
  for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (const r of grid.get(`${la + i}|${ln + j}`) ?? []) out.push({ k: r[0], n: r[1], min: walkMin(km(c, [r[2], r[3]]) * 1000) });
  return out;
}

function rowOf(a: (typeof KOK_PAGES)[number], hubSets: Set<string>[]): Row | null {
  const code = dongCode(a.sido, a.sigungu, a.dong!);
  const c = (cmpRow(code)?.[9] ?? null) as [number, number] | null; // 동 화면과 같은 동 가운데
  if (!code || !c) return null;
  const last = lastOf(c);
  const lines = [...new Set(S.filter((s) => km(c, [s[2], s[3]]) <= 0.8).map((s) => s[1]))];
  const water = streamsNear(c).filter((x) => x.min <= 15).map((x) => clean(x.n));
  const sh = shopsAround(c);
  const w = walkOf(c);
  const wm = w.find((x) => x.k === 'water'), pm = w.find((x) => x.k === 'park');
  const life = lifeOf(code);
  const big = (life?.pop ?? 0) >= RATIO_POP;
  return {
    code, sido: a.sido, sg: a.sigunguName, dong: a.dong!,
    last: last && last.wk > 0 ? last.wk : null, lastSt: last?.st ?? '', lines, water,
    lib: new Set(sh.filter((x) => x.k === 'lib' && x.min <= 15).map((x) => x.n)).size,
    hubs: hubSets.filter((s) => s.has(code)).length,
    sport: SPORT.filter((x) => km(c, [x.lat, x.lng]) <= 1).length,
    cafe: sh.filter((x) => x.k === 'cafe' && x.min <= 5).length,
    vet: sh.filter((x) => x.k === 'vet' && x.min <= 10).length,
    pop: life?.pop ?? null, young: big ? life?.young ?? null : null, kids: big ? life?.kids ?? null : null,
    waterMin: wm ? [clean(wm.n), wm.min] : null, parkMin: pm ? [clean(pm.n), pm.min] : null,
    near: Object.fromEntries(shopsNear(c).filter((x) => x.k === 'cafe' || x.k === 'vet').map((x) => [x.k, x.min])),
  };
}

type Metric = {
  k: string; big: boolean; get: (r: Row) => number | null; min?: number;
  /** 가게 종류(shops.ts 열쇠). 흔한 종류면 이 사실은 쓰지 않는다 */
  kind?: string;
  /** 수도권에서 드물 때 [큰 글, 작은 글]. n = 이만큼인 동 수(자기 포함) */
  all?: (r: Row, n: number, N: number) => [string, string];
  /** 시·군·구 1등일 때 */
  sg: (r: Row, m: number) => [string, string];
};
const ALL: Metric[] = [
  { k: 'last', big: true, get: (r) => r.last,
    all: (r, n, N) => [`평일 막차가 ${clock(r.last!)}에 ${r.lastSt}역에서 떠나요`, n <= 1 ? '수도권 동 가운데 가장 늦어요' : `수도권 ${nf(N)}개 동 가운데 이보다 늦은 동은 ${n - 1}곳이에요`],
    sg: (r, m) => [`${r.sg} ${m}개 동 가운데 평일 막차가 가장 늦어요`, `${clock(r.last!)} · ${r.lastSt}역`] },
  { k: 'lines', big: true, get: (r) => r.lines.length, min: 2,
    all: (r, n, N) => [`걸어서 10분 안에 지하철 노선이 ${r.lines.length}개 지나가요`, `${r.lines.join('·')} · 수도권 ${nf(N)}개 동 가운데 ${n}곳만 그래요`],
    sg: (r, m) => [`${r.sg} ${m}개 동 가운데 걸어서 10분 안 지하철 노선이 가장 많아요`, r.lines.join('·')] },
  { k: 'water', big: true, get: (r) => r.water.length, min: 1,
    all: (r, n, N) => [`걸어서 15분 안에 천이 ${r.water.length}개 흘러요`, `${r.water.join('·')} · 수도권 ${nf(N)}개 동 가운데 ${n}곳만 그래요`],
    sg: (r, m) => [`${r.sg} ${m}개 동 가운데 걸어서 15분 안 천이 가장 많아요`, r.water.join('·')] },
  { k: 'lib', big: true, get: (r) => r.lib, min: 1,
    all: (r, n, N) => [`걸어서 15분 안에 도서관이 ${r.lib}곳 있어요`, `수도권 ${nf(N)}개 동 가운데 ${n}곳만 그래요`],
    sg: (r, m) => [`${r.sg} ${m}개 동 가운데 걸어서 15분 안 도서관이 가장 많아요`, `${r.lib}곳`] },
  { k: 'hubs', big: true, get: (r) => r.hubs, min: 1,
    all: (r, n, N) => [`큰 직장 거리 15곳 중 ${r.hubs}곳에 대중교통 45분 안에 닿아요`, `수도권 ${nf(N)}개 동 가운데 ${n}곳만 그래요`],
    sg: (r, m) => [`${r.sg} ${m}개 동 가운데 45분 안에 닿는 큰 직장 거리가 가장 많아요`, `15곳 중 ${r.hubs}곳`] },
  { k: 'sport', big: true, get: (r) => r.sport, min: 1,
    all: (r, n, N) => [`1km 안에 공공 체육시설이 ${r.sport}곳 있어요`, `수도권 ${nf(N)}개 동 가운데 ${n}곳만 그래요`],
    sg: (r, m) => [`${r.sg} ${m}개 동 가운데 1km 안 공공 체육시설이 가장 많아요`, `${r.sport}곳`] },
  { k: 'cafe', kind: 'cafe', big: true, get: (r) => r.cafe, min: 1,
    all: (r, n, N) => [`걸어서 5분 안에 카페가 ${r.cafe}곳 있어요`, `수도권 ${nf(N)}개 동 가운데 ${n}곳만 그래요`],
    sg: (r, m) => [`${r.sg} ${m}개 동 가운데 걸어서 5분 안 카페가 가장 많아요`, `${r.cafe}곳`] },
  { k: 'vet', kind: 'vet', big: true, get: (r) => r.vet, min: 1,
    all: (r, n, N) => [`걸어서 10분 안에 동물병원이 ${r.vet}곳 있어요`, `수도권 ${nf(N)}개 동 가운데 ${n}곳만 그래요`],
    sg: (r, m) => [`${r.sg} ${m}개 동 가운데 걸어서 10분 안 동물병원이 가장 많아요`, `${r.vet}곳`] },
  { k: 'young', big: true, get: (r) => r.young,
    all: (r, n, N) => [`주민 ${Math.round(r.young!)}%가 20·30대예요`, `수도권 ${nf(N)}개 동 가운데 ${n <= 1 ? '가장 높아요' : `${n}번째로 높아요`}`],
    sg: (r, m) => [`${r.sg} ${m}개 동 가운데 20·30대 비율이 가장 높아요`, `${Math.round(r.young!)}%`] },
  { k: 'kids', big: true, get: (r) => r.kids,
    all: (r, n, N) => [`주민 ${Math.round(r.kids!)}%가 0~9세 아이예요`, `수도권 ${nf(N)}개 동 가운데 ${n <= 1 ? '가장 높아요' : `${n}번째로 높아요`}`],
    sg: (r, m) => [`${r.sg} ${m}개 동 가운데 아이(0~9세) 비율이 가장 높아요`, `${Math.round(r.kids!)}%`] },
  { k: 'pop', big: true, get: (r) => r.pop, min: 300,
    all: (r, n, N) => [`주민 ${nf(r.pop!)}명이 살아요`, `수도권 ${nf(N)}개 동 가운데 ${n <= 1 ? '가장 많아요' : `${n}번째로 많아요`}`],
    sg: (r, m) => [`${r.sg} ${m}개 동 가운데 사람이 가장 많이 살아요`, `${nf(r.pop!)}명`] },
  // 가장 가까운 천·공원은 첫 화면 이름표('천변 7분')와 겹치므로 시·군·구 1등일 때만
  { k: 'waterMin', big: false, get: (r) => r.waterMin?.[1] ?? null,
    sg: (r, m) => [`${r.sg} ${m}개 동 가운데 천이 가장 가까워요`, `${r.waterMin![0]}까지 걸어서 ${r.waterMin![1]}분`] },
  { k: 'parkMin', big: false, get: (r) => r.parkMin?.[1] ?? null,
    sg: (r, m) => [`${r.sg} ${m}개 동 가운데 공원이 가장 가까워요`, `${r.parkMin![0]}까지 걸어서 ${r.parkMin![1]}분`] },
];

/** 흔한 가게 종류의 사실은 빼고 남은 목록(동마다 가장 가까운 곳 분 · 사는 사람 수로 판정) */
export function commonOff(rows: Row[]): Metric[] {
  const off = new Set(ALL.filter((m) => m.kind && isCommon(rows.map((r) => [r.near?.[m.kind!] ?? null, r.pop ?? 0]))).map((m) => m.kind!));
  return ALL.filter((m) => !m.kind || !off.has(m.kind));
}

/** 순수 계산(테스트용): 동 줄들 → 동 코드마다 사실 하나 */
export function pickFacts(rows: Row[]): Map<string, DongFact> {
  const N = rows.length, out = new Map<string, DongFact>();
  const M = commonOff(rows);
  const vals = new Map(M.map((m) => [m.k, rows.map((r) => m.get(r)).filter((v): v is number => v != null && v >= (m.min ?? 0) && (m.big ? v > 0 : true))]));
  const bySg = new Map<string, Row[]>();
  for (const r of rows) { const k = `${r.sido}|${r.sg}`; (bySg.get(k) ?? bySg.set(k, []).get(k)!).push(r); }
  const byName = new Map<string, Row[]>();
  for (const r of rows) (byName.get(r.dong) ?? byName.set(r.dong, []).get(r.dong)!).push(r);
  for (const r of rows) {
    const cand: [number, DongFact][] = [];
    for (const m of M) {
      const v = m.get(r);
      if (v == null || v < (m.min ?? 0) || (m.big && v <= 0)) continue;
      const all = vals.get(m.k)!;
      const n = all.filter((y) => (m.big ? y >= v : y <= v)).length; // 이만큼인 동 수(자기 포함)
      const rank = m.k === 'last' ? all.filter((y) => y > v).length + 1 : n;
      // 주민 수는 위 25곳만(10만 명 안팎은 흔해서 '72번째'는 놀랍지 않다)
      const rare = m.all && n / N <= RARE && (m.k !== 'pop' || n <= 25);
      if (rare) { const [a, b] = m.all!(r, m.k === 'last' ? rank : ['young', 'kids', 'pop'].includes(m.k) ? rank : n, N); cand.push([(n / N) * (m.k === 'pop' ? 2 : 1), { v: a, s: b, k: m.k }]); continue; }
      const g = bySg.get(`${r.sido}|${r.sg}`)!;
      if (g.length < 4) continue;
      const gv = g.map((x) => m.get(x)).filter((y): y is number => y != null && y >= (m.min ?? 0) && (m.big ? y > 0 : true));
      const best = m.big ? Math.max(...gv) : Math.min(...gv);
      if (v === best && gv.filter((y) => y === best).length === 1) { const [a, b] = m.sg(r, g.length); cand.push([0.5 + (n / N) * 0.1, { v: a, s: b, k: m.k }]); }
    }
    const same = byName.get(r.dong)!;
    if (!cand.length && same.length >= 2) {
      const others = same.filter((x) => x !== r).slice(0, 3).map((x) => `${SIDO_SHORT[x.sido] ?? ''} ${x.sg}`.trim());
      cand.push([0.9, { v: `수도권에 '${r.dong}'이 ${same.length}곳 있어요`, s: `다른 곳은 ${others.join('·')}`, k: 'name' }]);
    }
    cand.sort((x, y) => x[0] - y[0]);
    if (cand[0]) out.set(r.code, cand[0][1]);
  }
  return out;
}

let cache: Map<string, DongFact> | null = null;
/** 모든 동을 한 번만 계산(빌드 때) */
export function dongFacts(): Map<string, DongFact> {
  if (cache) return cache;
  const hubSets = HUBS.map((h) => new Set(hubRows(h).map((r) => r.code)));
  const rows = KOK_PAGES.map((a) => rowOf(a, hubSets)).filter((r): r is Row => !!r);
  cache = pickFacts(rows);
  return cache;
}
export const factOf = (code: string | null | undefined) => (code ? dongFacts().get(code) ?? null : null);
export type { Row as FactRow };
