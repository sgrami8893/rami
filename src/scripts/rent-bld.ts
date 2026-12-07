// 전월세 동 상세 '건물별 거래' 탭(2026-11-26 v2, 사용자·제미나이 합의).
// - 최근 3년 3건 이상 거래된 건물만 목록·이력(1~2건 건물은 탭 머리에 수만). 건물 이름·지번으로 찾기, 최근 거래 순.
// - 건물을 누르면 같은 탭 안에서 이력(전용면적·전세/월세, 3년 선 그래프 + 표)으로 바뀌고 '← 건물 목록'으로 돌아온다.
// - 지도와: 목록에서 고르면 'rent:bld-focus'(지도가 그 건물로 이동·강조), 지도 핀을 누르면 'rent:bld-open'(여기서 연다).
// 표시 원칙: 층·호수·계약일(일)은 데이터에도 없다. 위험·안전 판정 없음. 화면은 textContent만 쓴다.
import { dv } from './dv.ts';
import { announce } from './copy.ts';
import { toast, netFail } from './ui/toast.ts';
import { emptyBox } from './ui/empty.ts';
import { onPage } from './soft-nav.ts';
import { rentMode, setRentType } from './v2-rent-mode.ts';
import { areaOk as inBand, priceRange, priceOk } from './rent-filter.ts';
import { starBtn, cmpBtn, tipsBlock, type HomeCand } from './home-cand.ts';
import { seenBox } from './home-seen.ts';
import { visitCard } from './visit-check.ts';
import { loanTop } from './loan-ui.ts';
import { m2py, m2pySay, py } from '../lib/pyeong.ts';
import { enhanceSelect } from './ui/dropdown.ts';
import { kk } from './map/log.ts';
import { ICONS } from '../lib/icons.ts';
import { kcSeg } from '../lib/kc.ts';
import { placeOf, commuteFn, commuteText, sortKeys, bucket, nearLine, nearBox, goBox, PRI_WORD, type Near, type Night, type Place } from './home-near.ts';
/** 위에서 고른 빌라/오피스텔과 같은 종류만(아파트는 따로 보기 전까지 숨김, 2026-11-27 사용자) */
// 원룸·다가구(3)는 건물별 자료가 없다(지번 일부 비공개, 2026-12-01) → 목록이 비고 안내만
export const bldType = () => ({ v: 0, o: 1, a: 2, h: 3 } as const)[rentMode().t];

export const BLD_MIN = 3;
/** 집 구경(?home=1)으로 왔는지(home-head.ts가 html.home-on을 붙인다) */
const homeOn = () => new URLSearchParams(location.search).get('home') === '1';
/** 소아과 줄: 동네 찾기에서 '아이 키우기'를 골랐을 때만 */
const wantKids = () => (new URLSearchParams(location.search).get('pr') ?? '').split(',').includes('k');
type Unit = { area: number; deals: { m: number; dep: number; mon: number }[] };
/** 매매(2026-11-30): 같은 건물·면적의 매매 실거래 [월 순번, 매매가(만원)] */
export type SaleUnit = { area: number; deals: { m: number; p: number }[] };
/** 전세 재계약 요약(2026-12-01): [건수, 보증금 변화율 중위 %, 그대로, 5% 넘게 오름, 내림]. 같은 건물 3건 이상일 때만 */
export type Renew = [number, number, number, number, number];
export type Bld = { id: string; file: string; dong: string; jibun: string; name: string; t: 0 | 1 | 2; by: number; reg: Reg | null; rn: Renew | null; lat: number | null; lng: number | null; units: Unit[]; sales: SaleUnit[]; n: number; last: number; recent: number; near: Near | null; night: Night | null };
/** 건축물대장 요약(2026-12-01): [사용승인 YYYYMM, 주용도, 구조, 세대, 가구, 호, 승강기, 주차|null, 동 수, 연면적] */
export type Reg = [string, string, string, number, number, number, number, number | null, number, number];
type Raw = { from: string; to: string; reg?: string; b: [string, string, string, 0 | 1 | 2, number, number | null, number | null, number[][], (number[][] | 0)?, (Reg | 0)?, (Renew | 0)?, (Near | 0)?, (Night | 0)?][]; night?: string };
export type BldFile = { from: string; span: number; reg: string; night: string; list: Bld[] };

const TYPE = ['빌라', '오피스텔', '아파트', '원룸·다가구'] as const;
const STEP = 20, TABLE_STEP = 12;
const cache = new Map<string, Promise<BldFile | null>>();
export const bldId = (file: string, dong: string, jibun: string, t: number) => `${file}|${dong}|${jibun}|${t}`;
/** 시·군·구 하나의 건물 자료(지도 핀과 탭이 함께 쓴다) */
export function loadBld(src: string, file: string): Promise<BldFile | null> {
  if (!cache.has(file)) cache.set(file, fetch(dv(`${src}${file}.json`)).then((r) => (r.ok ? (r.json() as Promise<Raw | null>) : null)).then((raw) => {
    if (!raw) return null;
    const list = raw.b.map(([dong, jibun, name, t, by, lat, lng, us, ss, rg, rn, nr, nt]) => {
      const units = us.map((u) => { const deals = []; for (let i = 1; i + 2 < u.length; i += 3) deals.push({ m: u[i], dep: u[i + 1], mon: u[i + 2] }); return { area: u[0], deals }; });
      const sales = (ss || []).map((u) => { const deals = []; for (let i = 1; i + 1 < u.length; i += 2) deals.push({ m: u[i], p: u[i + 1] }); return { area: u[0], deals }; });
      const all = units.flatMap((u) => u.deals);
      return { id: bldId(file, dong, jibun, t), file, dong, jibun, name, t, by, reg: rg || null, rn: rn || null, lat, lng, units, sales, near: nr || null, night: nt || null, n: all.length, last: Math.max(...all.map((d) => d.m)), recent: 0, _all: all } as Bld & { _all: Unit['deals'] };
    }).filter((b) => b.n >= BLD_MIN);
    const span = (Number(raw.to.slice(0, 4)) - Number(raw.from.slice(0, 4))) * 12 + Number(raw.to.slice(5, 7)) - Number(raw.from.slice(5, 7));
    // 요즘 거래 많은 순(최근 3개월 계약 건수, '요즘 거래 많은 건물'과 같은 기준) → 최근 계약 → 3년 건수
    for (const b of list) { b.recent = b._all.filter((d) => d.m > span - 3).length; delete (b as Partial<typeof b>)._all; }
    list.sort((a, b) => b.recent - a.recent || b.last - a.last || b.n - a.n);
    return { from: raw.from, span: Math.max(1, span), reg: raw.reg ?? '', night: raw.night ?? '', list };
  }).catch(() => { cache.delete(file); netFail(); return null; }));
  return cache.get(file)!;
}

const h = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text?: string) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
/** 만원 → '1억 3,000만' */
import { won as amt, eok as short, easy } from '../lib/money.ts';
export const ymText = (from: string, m: number) => { const t = Number(from.slice(0, 4)) * 12 + Number(from.slice(5, 7)) - 1 + m; return `${Math.floor(t / 12)}.${String((t % 12) + 1).padStart(2, '0')}`; };
const dealText = (d: { dep: number; mon: number }) => (d.mon ? `월세 ${d.dep >= 10000 ? short(d.dep) : d.dep.toLocaleString('ko-KR')}/${d.mon}만` : `전세 ${amt(d.dep)}`);

// ---- 지도 알약·미니 카드용 요약(2026-11-27 제미나이 14:06 합의: 'N건' 대신 대표 가격, 누르기 전 스캔) ----
const med = (xs: number[]) => { const a = [...xs].sort((x, y) => x - y), n = a.length; return n ? (n % 2 ? a[(n - 1) / 2] : Math.round((a[n / 2 - 1] + a[n / 2]) / 2)) : 0; };
const kindDeals = (ds: Unit['deals'], k: 'j' | 'w') => ds.filter((d) => (k === 'j' ? d.mon === 0 : d.mon > 0));
/** 대표 가격: 고른 종류(전세/월세)의 최근 12개월 계약 중위(없으면 3년). 없으면 null */
/** 월세 대표 한 건: 보증금·월세 중위를 따로 내면 실제로 없는 조합(예: 3.3억/4)이 나온다(2026-11-29 점검) →
 *  보증금을 월세로 바꾼 값(전환율 5.25%)으로 줄 세워 가운데 거래 한 건을 그대로 쓴다 */
const midDeal = (ds: { dep: number; mon: number }[]) => [...ds].sort((a, c) => a.dep * 0.0525 / 12 + a.mon - (c.dep * 0.0525 / 12 + c.mon))[Math.floor((ds.length - 1) / 2)];
// 월세 끝에도 '만'(2026-12-07 전체 점검 C-6: 건물 핀 '1.7억/250'만 단위가 빠져 동 이름표 '2억/125만'과 달랐다)
const wol = (ds: { dep: number; mon: number }[], full = false) => { const d = midDeal(ds); return `${d.dep >= 10000 || full ? short(d.dep) : d.dep.toLocaleString('ko-KR')}/${d.mon}만`; };
export function repPrice(b: Bld, k: 'j' | 'w', span: number): { text: string; n: number; yr: boolean } | null {
  const all = kindDeals(b.units.flatMap((u) => u.deals), k);
  if (!all.length) return null;
  const yr = all.filter((d) => d.m > span - 12);
  const ds = yr.length ? yr : all;
  return { text: k === 'j' ? short(med(ds.map((d) => d.dep))) : wol(ds), n: ds.length, yr: yr.length > 0 };
}
/** 알약용(2026-11-30 사용자 '평수 정도는 보여 주자'): 그 건물에서 고른 종류 거래가 가장 많은 면적과, 그 면적만의 대표 가격.
 *  면적과 가격이 같은 거래에서 나오게(다른 면적을 섞은 중위에 면적만 붙이면 오해). 면적은 평 먼저·㎡ 괄호(2026-12-05 사용자, src/lib/pyeong.ts) */
/** 가격 필터(rent-filter.ts)가 켜져 있으면 그 범위 안 계약만(2026-12-02 '집 구경': 지도 알약과 목록이 같은 계약으로 값을 낸다) */
const inPrice = (ds: Unit['deals'], k: 'j' | 'w') => (priceRange(k) ? ds.filter((d) => priceOk(d.dep, k === 'j' ? null : d.mon, k)) : ds);
/** 쉬운 금액(2026-12-02 '업무 느낌 빼기'): 천만 단위로 '1억 8천', '9천', '500만' */
export { easy };
/** 지은 해(건축물대장 사용승인 먼저) */
export const builtYear = (b: Bld) => (b.reg?.[0] ? Number(b.reg[0].slice(0, 4)) : b.by || null);
/** 집 구경 한 줄: 고른 종류·면적·가격 범위 안 계약(최근 1년, 없으면 3년). 가장 많이 계약된 넓이와 값의 범위 */
export function fitInfo(b: Bld, k: 'j' | 'w', span: number): { n: number; yr: boolean; area: number; text: string; last: { m: number; dep: number; mon: number } } | null {
  type D = Unit['deals'][number] & { a: number };
  const all = unitsIn(b).flatMap((u) => inPrice(kindDeals(u.deals, k), k).map((d): D => ({ ...d, a: Math.round(u.area) })));
  if (!all.length) return null;
  const yr = all.filter((d) => d.m > span - 12), ds = yr.length ? yr : all;
  const cnt = new Map<number, number>(); for (const d of ds) cnt.set(d.a, (cnt.get(d.a) ?? 0) + 1);
  const area = [...cnt.entries()].sort((x, y) => y[1] - x[1] || x[0] - y[0])[0][0];
  const vs = ds.map((d) => (k === 'j' ? d.dep : d.mon)), lo = Math.min(...vs), hi = Math.max(...vs);
  const text = k === 'j' ? (lo === hi ? easy(lo) : `${easy(lo)}~${easy(hi)}`) : (lo === hi ? `월 ${lo}만` : `월 ${lo}~${hi}만`);
  const last = [...ds].sort((x, y) => y.m - x.m || y.dep - x.dep)[0];
  return { n: ds.length, yr: yr.length > 0, area, text, last };
}
export const ymKo = (from: string, m: number) => { const t = Number(from.slice(0, 4)) * 12 + Number(from.slice(5, 7)) - 1 + m; return `${Math.floor(t / 12)}년 ${(t % 12) + 1}월`; };
/** 지도 면적 칩으로 고른 구간 안의 면적만 */
const unitsIn = (b: Bld) => b.units.filter((u) => inBand(u.area));
export function repArea(b: Bld, k: 'j' | 'w', span: number): { area: number; text: string; n: number; yr: boolean; dep: number; mon: number | null } | null {
  const by = new Map<number, Unit['deals']>();
  for (const u of unitsIn(b)) { const a = Math.round(u.area); by.set(a, [...(by.get(a) ?? []), ...inPrice(kindDeals(u.deals, k), k)]); }
  const pick = (yrOnly: boolean) => { let best: [number, Unit['deals']] | null = null; for (const [a, ds] of by) { const xs = yrOnly ? ds.filter((d) => d.m > span - 12) : ds; if (xs.length && (!best || xs.length > best[1].length)) best = [a, xs]; } return best; };
  const yr = pick(true), top = yr ?? pick(false);
  if (!top) return null;
  const [area, ds] = top;
  // 가격 필터(rent-filter.ts)가 쓰는 숫자: 전세 = 보증금 중위, 월세 = 가운데 거래 한 건(알약 글자와 같은 값)
  const md = k === 'w' ? midDeal(ds) : null;
  return { area, text: k === 'j' ? short(med(ds.map((d) => d.dep))) : wol(ds), n: ds.length, yr: !!yr, dep: md ? md.dep : med(ds.map((d) => d.dep)), mon: md ? md.mon : null };
}
/** 지도 '매매' 칩(2026-12-04 설계도 5단계): 건물 알약 값 = 매매 많은 면적의 최근 1년(없으면 3년) 매매 중위. 매매 없으면 null */
export function repSale(b: Bld, span: number): { area: number; text: string; n: number; yr: boolean; p: number } | null {
  let best: { area: number; ps: number[]; yr: boolean } | null = null;
  const by = new Map<number, { m: number; p: number }[]>();
  for (const u of b.sales) { const a = Math.round(u.area); by.set(a, [...(by.get(a) ?? []), ...u.deals]); }
  for (const yrOnly of [true, false]) {
    for (const [a, ds] of by) { const xs = yrOnly ? ds.filter((d) => d.m > span - 12) : ds; if (xs.length && (!best || xs.length > best.ps.length)) best = { area: a, ps: xs.map((d) => d.p), yr: yrOnly }; }
    if (best) break;
  }
  if (!best) return null;
  const p = med(best.ps);
  return { area: best.area, text: short(p), n: best.ps.length, yr: best.yr, p };
}
/** 폰 매매 건물 카드 '빌리면 / 사면' 한 줄(2026-12-07 설계도 3-10 #3·3-9): 핀과 같은 넓이(repSale)에서 전세 가운데 값과 매매 가운데 값.
 *  같은 기간(최근 1년, 그 넓이 전세가 1년에 없으면 3년)으로 센다. 전세가 아예 없으면 j = null */
export function rentBuy(b: Bld, span: number): { area: number; j: string | null; s: string; jn: number; yr: boolean } | null {
  const r = repSale(b, span);
  if (!r) return null;
  const js = b.units.filter((u) => Math.round(u.area) === r.area).flatMap((u) => u.deals).filter((d) => d.mon === 0);
  const j1 = js.filter((d) => d.m > span - 12), jj = j1.length ? j1 : js;
  return { area: r.area, s: r.text, j: jj.length ? short(med(jj.map((d) => d.dep))) : null, jn: jj.length, yr: j1.length > 0 };
}
/** 매매 묶음 알약 범위 '3.1~4.5억' */
export function saleRange(bs: Bld[], span: number): string | null {
  const vs = bs.map((b) => repSale(b, span)?.p).filter((x): x is number => x !== undefined);
  if (!vs.length) return null;
  const lo = Math.min(...vs), hi = Math.max(...vs);
  if (lo === hi) return short(lo);
  const e = (v: number) => Math.round(v / 1000) / 10;
  return lo >= 10000 ? `${e(lo)}~${e(hi)}억` : `${short(lo)}~${short(hi)}`;
}
/** 단지 면적별 알약(2026-11-30 사용자 승인 '단지 확대하면 면적별 가격'): 면적마다 최근 1년(없으면 3년) 중위. 거래 많은 6개까지, 작은 면적부터 */
export function areasOf(b: Bld, k: 'j' | 'w', span: number): { area: number; text: string; n: number }[] {
  const by = new Map<number, Unit['deals']>();
  for (const u of b.units) { const a = Math.round(u.area); by.set(a, [...(by.get(a) ?? []), ...kindDeals(u.deals, k)]); }
  const out: { area: number; text: string; n: number }[] = [];
  for (const [area, all] of by) if (inBand(area)) { if (!all.length) continue; const yr = all.filter((d) => d.m > span - 12); const ds = yr.length ? yr : all; out.push({ area, text: k === 'j' ? short(med(ds.map((d) => d.dep))) : wol(ds), n: ds.length }); }
  return out.sort((x, y) => y.n - x.n).slice(0, 6).sort((x, y) => x.area - y.area);
}
/** 묶음 알약용 가격 범위(각 건물 대표값의 최소~최대). 전세 '2.1~3.5억', 월세 '월 45~60만'. 그 종류 거래가 없으면 null */
export function groupRange(bs: Bld[], k: 'j' | 'w', span: number): string | null {
  const vs: number[] = [];
  for (const b of bs) { const all = inPrice(kindDeals(unitsIn(b).flatMap((u) => u.deals), k), k); if (!all.length) continue; const yr = all.filter((d) => d.m > span - 12); const ds = yr.length ? yr : all; vs.push(k === 'j' ? med(ds.map((d) => d.dep)) : midDeal(ds).mon); }
  if (!vs.length) return null;
  const lo = Math.min(...vs), hi = Math.max(...vs);
  if (k === 'w') return lo === hi ? `월 ${lo}만` : `월 ${lo}~${hi}만`;
  if (lo === hi) return short(lo);
  const e = (v: number) => Math.round(v / 1000) / 10;
  return lo >= 10000 ? `${e(lo)}~${e(hi)}억` : `${short(lo)}~${short(hi)}`;
}
/** 면적별 중위 한 줄(거래 많은 면적 3개까지, 3년) */
export function areaLine(b: Bld, k: 'j' | 'w'): string {
  const m = new Map<number, Unit['deals']>();
  for (const u of b.units) { const a = Math.round(u.area); m.set(a, [...(m.get(a) ?? []), ...kindDeals(u.deals, k)]); }
  return [...m.entries()].filter(([, ds]) => ds.length).sort((a, c) => c[1].length - a[1].length).slice(0, 3)
    .map(([a, ds]) => `${m2py(a)} ${k === 'j' ? short(med(ds.map((d) => d.dep))) : wol(ds, true)}`).join(' · ');
}
/** 3년 흐름 미니 선(분기 중위, 세로 축 없음). 2개 분기 미만이면 빈 문자열 */
export function sparkSvg(b: Bld, k: 'j' | 'w', span: number, w = 200, hgt = 44): string {
  const ds = kindDeals(b.units.flatMap((u) => u.deals), k);
  const q = Math.ceil((span + 1) / 3);
  const pts: [number, number][] = [];
  for (let i = 0; i < q; i++) { const xs = ds.filter((d) => Math.floor(d.m / 3) === i).map((d) => (k === 'j' ? d.dep : d.mon)); if (xs.length) pts.push([i, med(xs)]); }
  if (pts.length < 2) return '';
  let lo = Math.min(...pts.map((p) => p[1])), hi = Math.max(...pts.map((p) => p[1]));
  if (lo === hi) { lo -= 1; hi += 1; }
  const x = (i: number) => 4 + (i / Math.max(1, q - 1)) * (w - 8), y = (v: number) => 6 + (1 - (v - lo) / (hi - lo)) * (hgt - 12);
  const line = pts.map(([i, v]) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const [li, lv] = pts[pts.length - 1];
  return `<svg class="bld-spark" viewBox="0 0 ${w} ${hgt}" width="${w}" height="${hgt}" aria-hidden="true"><polyline points="${line}" fill="none" stroke="#3B7366" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${x(li).toFixed(1)}" cy="${y(lv).toFixed(1)}" r="3.5" fill="#24483F" stroke="#fff" stroke-width="1.5"/></svg>`;
}

/** 월세 보증금 구간(고정, 2026-11-30 제미나이 합의): 5천만 미만 / 5천만~1억 / 1억 이상. 점 색은 살구 → 베리 → 자두 */
const BANDS = [{ k: 0, t: '5천 미만', c: '#F59A4F' }, { k: 1, t: '5천~1억', c: '#6FA294' }, { k: 2, t: '1억 이상', c: '#3B7366' }] as const;
const bandOf = (dep: number) => (dep < 5000 ? 0 : dep < 10000 ? 1 : 2);
/** 그래프 한 점: 전월세 계약 또는 매매(kind 's': dep = 매매가, a = 그 거래 넓이) */
type Pt = Unit['deals'][number] & { a?: number };
function chart(f: BldFile, deals: Pt[], kind: 'j' | 'w' | 's', area: number, m0 = 0, bands = false) {
  const NS = 'http://www.w3.org/2000/svg';
  const W = 340, H = 160, l = 46, r = 12, t = 12, bt = 28;
  const val = (d: Pt) => (kind === 'w' ? d.mon : d.dep);
  let lo = Math.min(...deals.map(val)), hi = Math.max(...deals.map(val));
  if (lo === hi) { lo = Math.max(0, lo * 0.8); hi = hi * 1.2 || 1; } else { const p = (hi - lo) * 0.15; lo = Math.max(0, lo - p); hi += p; }
  const x = (m: number) => l + ((m - m0) / Math.max(1, f.span - m0)) * (W - l - r), y = (v: number) => t + (1 - (v - lo) / (hi - lo)) * (H - t - bt);
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('class', 'mt-3 w-full'); svg.setAttribute('role', 'img');
  const sorted = [...deals].sort((a, c) => a.m - c.m);
  const fmt = (d: Pt) => (kind !== 'w' ? amt(val(d)) : `월 ${val(d)}만`);
  svg.setAttribute('aria-label', `${kind === 's' ? '이 건물' : m2pySay(area)} ${kind === 's' ? '매매가' : kind === 'j' ? '전세 보증금' : '월세'} 그래프: ${ymText(f.from, sorted[0].m)} ${fmt(sorted[0])}부터 ${ymText(f.from, sorted.at(-1)!.m)} ${fmt(sorted.at(-1)!)}까지 ${deals.length}건. 값은 아래 표에 있어요.`);
  const add = (tag: string, attrs: Record<string, string | number>, text?: string) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v)); if (text !== undefined) e.textContent = text; svg.appendChild(e); return e; };
  for (let i = 0; i <= 3; i++) {
    const v = lo + ((hi - lo) * i) / 3, yy = y(v);
    add('line', { x1: l, x2: W - r, y1: yy, y2: yy, stroke: '#EEF0F3', 'stroke-width': 1 });
    // 맨 아래가 0이면 글자를 쓰지 않는다('0만'이 0부터 시작하는 그래프처럼 보여 헷갈림, 개선 23)
    const rv = kind !== 'w' ? Math.round(v / 100) * 100 : Math.round(v);
    if (rv > 0) add('text', { x: l - 6, y: yy + 4, 'text-anchor': 'end', 'font-size': 11, fill: '#5F6B78' }, kind !== 'w' ? short(rv) : `${rv}만`);
  }
  const stepM = f.span - m0 <= 12 ? 3 : 6;
  for (let m = f.span; m >= m0; m -= stepM) add('text', { x: x(m), y: H - 8, 'text-anchor': 'middle', 'font-size': 11, fill: '#5F6B78' }, ymText(f.from, m).slice(2));
  // 달마다 평균 선: 월세 보증금 구간을 나눠 보면 구간마다 따로(섞으면 실제로 없는 값 사이를 오간다, 2026-11-30)
  const groups = bands ? BANDS.map((bd) => sorted.filter((d) => bandOf(d.dep) === bd.k)) : [sorted];
  groups.forEach((g, gi) => {
    const months = [...new Set(g.map((d) => d.m))];
    const avg = months.map((m) => { const xs = g.filter((d) => d.m === m).map(val); return [m, xs.reduce((a, c) => a + c, 0) / xs.length] as const; });
    if (avg.length > 1) add('polyline', { points: avg.map(([m, v]) => `${x(m).toFixed(1)},${y(v).toFixed(1)}`).join(' '), fill: 'none', stroke: bands ? BANDS[gi].c : '#3B7366', 'stroke-width': 2, 'stroke-linejoin': 'round', opacity: bands ? 0.7 : 1 });
  });
  // 점마다 말풍선(2026-12-02 사용자 '마우스 갖다대면 실제 값'): 계약한 달·값·넓이. 누르기 쉬운 투명 원(r 12)을 함께
  for (const d of sorted) {
    const g = document.createElementNS(NS, 'g'); g.setAttribute('class', 'kc-pt'); g.setAttribute('tabindex', '0');
    g.dataset.kc = JSON.stringify(kind === 's'
      ? { t: `${ymText(f.from, d.m)} 계약 · ${m2py(d.a ?? area)}`, v: `매매 ${amt(d.dep)}`, r: [['', '이 건물 매매(그래프 기간)', `${deals.length}건`]] }
      : { t: `${ymText(f.from, d.m)} 계약 · ${m2py(area)}`, v: d.mon ? `월세 ${amt(d.dep)} / ${d.mon}만` : `전세 ${amt(d.dep)}`, r: [['', `이 넓이 ${kind === 'j' ? '전세' : '월세'} 3년`, `${deals.length}건`]] });
    const cx = x(d.m).toFixed(1), cy = y(val(d)).toFixed(1);
    const hit = document.createElementNS(NS, 'circle'); for (const [k, v] of Object.entries({ cx, cy, r: 12, fill: 'transparent' })) hit.setAttribute(k, String(v));
    const dot = document.createElementNS(NS, 'circle'); for (const [k, v] of Object.entries({ cx, cy, r: 4.5, fill: bands ? BANDS[bandOf(d.dep)].c : '#3B7366', stroke: '#fff', 'stroke-width': 2, class: 'md' })) dot.setAttribute(k, String(v));
    g.append(hit, dot); svg.appendChild(g);
  }
  return svg;
}

/** 매매가·전세가율 카드(2026-11-30, 세입자용). 지금 고른 전용면적 하나만: 최근 1년 매매 중위와 같은 면적 전세 중위의 비율.
 *  사실 숫자만(판정어·색 경고 없음). 같은 집끼리가 아니라 같은 건물·면적의 다른 거래라는 점을 함께 적는다 */
export function saleCard(box: HTMLElement, f: BldFile, b: Bld, area: number, rent: Unit['deals']) {
  const sd = b.sales.filter((u) => Math.round(u.area) === area).flatMap((u) => u.deals).sort((x, y) => y.m - x.m || y.p - x.p);
  const yr = (m: number) => m > f.span - 12;
  const s1 = sd.filter((d) => yr(d.m)), j1 = rent.filter((d) => d.mon === 0 && yr(d.m));
  const sm = s1.length ? med(s1.map((d) => d.p)) : null, jm = j1.length ? med(j1.map((d) => d.dep)) : null;
  // 2026-12-04 설계도 5단계: 같은 넓이 '빌리면 / 사면' 한 장(전세 시세 · 매매 시세 · 차이). 둘 다 있을 때만, 없으면 예전 모양
  const head = h('p', 'bs-h', sm !== null && jm !== null ? `${m2py(area)} · 빌리면 / 사면` : `${m2py(area)} 매매`);
  const grid = h('div', 'bs-grid');
  const cell = (label: string, val: string, sub: string) => { const c = h('div', 'bs-c'); c.append(h('span', 'l', label), h('b', 'v num', val), h('span', 's', sub)); return c; };
  if (!sd.length) { box.replaceChildren(head, emptyBox({ art: 'nodata', size: 'inline', title: '이 면적은 최근 3년 매매 신고가 없어요' })); return; }
  if (sm !== null && jm !== null) {
    grid.classList.add('bs-3');
    grid.append(cell('빌리면(전세)', short(jm), `최근 1년 ${j1.length}건`), cell('사면(매매)', short(sm), `최근 1년 ${s1.length}건`),
      cell('차이', sm >= jm ? short(sm - jm) : `−${short(jm - sm)}`, `집값 대비 전세금 ${Math.round((jm / sm) * 100)}%`));
  } else grid.append(sm !== null ? cell(s1.length > 1 ? '매매 시세' : '최근 1년 매매', short(sm), s1.length > 1 ? `최근 1년 ${s1.length}건` : `${ymText(f.from, s1[0].m)} 계약`) : cell('최근 매매', short(sd[0].p), `${ymText(f.from, sd[0].m)} 계약`));
  if (sm === null || jm === null) grid.append(cell('집값 대비 전세금', '-', sm === null ? '최근 1년 매매가 없어 안 셌어요' : '최근 1년 전세가 없어 안 셌어요'));
  const recent = h('p', 'bs-list');
  recent.append(h('span', 'k', '최근 3년 매매'), ...sd.slice(0, 4).map((d) => h('span', 'd num', `${ymText(f.from, d.m)} ${short(d.p)}`)), ...(sd.length > 4 ? [h('span', 'd', `외 ${sd.length - 4}건`)] : []));
  const cap = h('p', 'bs-cap', '같은 건물·같은 면적의 다른 집 거래끼리 나눈 값이에요. 층·향·수리 상태에 따라 실제 집값과 달라요.');
  box.replaceChildren(head, grid, recent, cap);
}

/** 건물 정보 줄(건축물대장, 2026-12-01): 사용승인 · 세대 · 주차 · 승강기(있을 때만). 아래 작은 글씨로 구조·연면적·출처. 판정어 없음 */
function regFacts(b: Bld, _updated: string): HTMLElement | null {
  const r = b.reg;
  if (!r) return null;
  const [ym, purp, strct, hh, fm, ho, elev, park, nb, area] = r;
  const units = b.t === 1 ? (ho || hh) : (hh || ho || fm);
  const unitWord = b.t === 1 ? (ho ? '호' : '세대') : hh ? '세대' : ho ? '호' : '가구';
  const cells: [string, string][] = [];
  if (ym) cells.push(['사용승인', `${ym.slice(0, 4)}.${ym.slice(4, 6)}`]);
  if (units) cells.push([unitWord === '호' ? '호수' : unitWord === '가구' ? '가구 수' : '세대 수', `${units.toLocaleString('ko-KR')}${unitWord}${nb > 1 ? ` · ${nb}개 동` : ''}`]);
  if (park !== null) cells.push(['주차', `${park.toLocaleString('ko-KR')}대`]);
  if (elev) cells.push(['승강기', `${elev}대`]);
  if (!cells.length) return null;
  const box = h('div', 'bld-reg mt-3');
  const grid = h('dl', 'bld-reg-g');
  for (const [k, v] of cells) { const d = h('div'); d.append(h('dt', '', k), h('dd', '', v)); grid.append(d); }
  const sub = [purp, strct, area ? `연면적 ${m2py(area)}` : ''].filter(Boolean).join(' · ');
  if (sub) box.append(grid, h('p', 'bld-reg-s', sub)); else box.append(grid);
  return box;
}

const sgn = (v: number) => (v > 0 ? `+${v}%` : v < 0 ? `${v}%` : '0%');
function renewBox([n, m, same, over5, down]: Renew) {
  const box = h('div', 'bld-renew');
  const t = h('p', 'bld-renew-t');
  t.append(document.createTextNode('전세 재계약 '), h('b', 'num', `보통 ${sgn(m)}`), document.createTextNode(` · 3년 ${n}건`));
  // 나눈 막대(2026-12-02 '글보다 그래프'): 내림 · 그대로 · 5% 이하로 올림 · 5% 넘게 올림. 마우스 올리면·누르면 건수
  const up = Math.max(0, n - same - over5 - down);
  const bar = h('div'); bar.innerHTML = kcSeg([{ l: '내림', n: down, c: 3 }, { l: '그대로', n: same, c: 4 }, { l: '5% 이하로 올림', n: up, c: 1 }, { l: '5% 넘게 올림', n: over5, c: 0 }], { label: `전세 재계약 ${n}건` });
  box.append(t, ...bar.childNodes, h('p', 'bld-renew-s', '같은 집 종전 계약과 견준 값'));
  return box;
}

function showHistory(box: HTMLElement, f: BldFile, b: Bld, back: () => void, backLabel = '← 건물 목록', initArea?: number, opts: { star?: HomeCand; range?: string | null; sg?: string } = {}) {
  const units = new Map<number, Unit['deals']>();
  for (const u of b.units) { const k = Math.round(u.area); units.set(k, [...(units.get(k) ?? []), ...u.deals]); }
  // 처음 고른 면적 = 거래가 가장 많은 면적, 목록은 작은 면적부터(2026-11-30 사용자 '크기별 순서')
  const areas = [...units.entries()].sort((a, c) => a[0] - c[0]);
  let area = [...areas].sort((a, c) => c[1].length - a[1].length || a[0] - c[0])[0][0];
  // 지도 알약과 같은 넓이·종류로 연다(2026-12-03 점검: 알약은 16㎡ 월세인데 59㎡ 전세가 먼저 열림). 알약 = repArea(지금 고른 전세/월세·가격·면적 거르기)
  const kNow = rentMode().k, rep = repArea(b, kNow, f.span);
  if (rep && units.has(rep.area)) area = rep.area;
  if (initArea !== undefined && units.has(initArea)) area = initArea; // 지도 면적 알약에서 눌러 왔으면 그 면적
  const pickKind = (ds: Unit['deals']) => (ds.filter((d) => d.mon === 0).length >= ds.filter((d) => d.mon > 0).length ? 'j' : 'w');
  // 지금 고른 종류(기본 월세)가 그 넓이에 있으면 그것, 없으면 많은 쪽
  let kind: 'j' | 'w' | 's' = units.get(area)!.some((d) => (kNow === 'j' ? d.mon === 0 : d.mon > 0)) ? kNow : pickKind(units.get(area)!);
  // 매매(?s=1)로 열면 '매매' 칸을 골라 둔 채로(2026-12-07 사용자: 매매 지도에서 건물을 눌렀는데 월세만 보였다). 넓이는 매매가 가장 많은 넓이(지도 핀과 같은 repSale)
  const saleMode = document.documentElement.dataset.rs === '1';
  const rs0 = repSale(b, f.span);
  if (saleMode) { kind = 's'; if (rs0 && units.has(rs0.area) && initArea === undefined) area = rs0.area; }
  // 매매 거래(이 건물 모든 넓이): 그래프·표용. 넓이는 거래마다 붙인다
  const saleAll: Pt[] = b.sales.flatMap((u) => u.deals.map((d) => ({ m: d.m, dep: d.p, mon: 0, a: u.area })));
  const btn = h('button', 'v-back', backLabel); btn.type = 'button'; btn.addEventListener('click', back);
  const title = h('h3', 'mt-1 text-h2 font-bold leading-snug text-ink', b.name || '이름 없는 건물'); title.tabIndex = -1;
  const meta = h('p', 'mt-0.5 text-cap text-ink-3', `지번 ${b.jibun} · ${TYPE[b.t]}${b.by && !b.reg?.[0] ? ` · ${b.by}년 지음` : ''}${b.recent ? ` · 최근 3개월 ${b.recent}건` : ''}`);
  const facts = regFacts(b, f.reg);
  const k0 = rentMode().k;
  const al = areaLine(b, k0);
  const sum = h('p', 'mt-3 text-cap text-ink-2', al ? `넓이별 ${k0 === 'j' ? '전세' : '월세'} 시세(3년): ${al}` : '');
  sum.hidden = !al;
  // 폰 전체 화면은 위를 짧게(2026-12-01 사용자 '상단도 더 깔끔하게'): 머리 두 줄 → 답 하나(고른 넓이 시세) → 고르기 한 줄 → 그래프·표. 건물 정보·매매·재계약은 아래로
  const full = document.documentElement.classList.contains('msheet');
  const ans = h('div', 'bld-ans');
  const ansL = h('p', 'l'), ansV = h('p', 'v num'), ansS = h('p', 's');
  const ansHd = h('div', 'hd'); ansHd.append(ansL);
  ans.append(ansHd, ansV, ansS);
  const ctl = h('div', 'mt-3 flex flex-wrap items-center gap-2');
  const seg = h('div', 'v-seg'); seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', '전세·월세');
  // 매매 칸: 매매로 왔거나 이 건물에 매매가 있을 때. 매매가 없으면 '없어요'를 그대로 보이고 전세·월세는 옆 칸으로(2026-12-07)
  const kinds = (saleMode || b.sales.length ? ['s', 'j', 'w'] : ['j', 'w']) as ('s' | 'j' | 'w')[];
  seg.setAttribute('aria-label', kinds.length === 3 ? '매매·전세·월세' : '전세·월세');
  const kb = kinds.map((k) => { const x = h('button', '', k === 's' ? '매매' : k === 'j' ? '전세' : '월세'); x.type = 'button'; x.addEventListener('click', () => { kind = k; draw(); }); seg.append(x); return x; });
  const selWrap = h('div', 'bld-area flex min-h-11 items-center gap-1 rounded-xl bg-bg pl-3 pr-1 text-[length:calc(15px*var(--fs,1))] text-ink-2');
  selWrap.append(document.createTextNode('전용'));
  const sel = h('select', 'min-h-11 cursor-pointer rounded-[10px] bg-transparent pl-1 pr-8 font-semibold text-ink');
  sel.setAttribute('aria-label', '전용면적');
  sel.append(...areas.map(([a, ds]) => { const o = h('option', '', `${m2py(a)} · ${ds.length}건`); o.value = String(a); return o; }));
  selWrap.append(sel);
  const ddA = enhanceSelect(sel);
  // 기간: 기본 최근 1년(지도 알약과 같은 기준). 1년에 3건 미만이면 3년으로 바꾸고 알린다(사용자가 직접 고르면 그대로)
  const per = h('select', 'bld-per'); per.setAttribute('aria-label', '기간');
  per.append(...[1, 2, 3].map((n) => { const o = h('option', '', `최근 ${n}년`); o.value = String(n); return o; }));
  let yrs = 1, picked = false;
  per.addEventListener('change', () => { yrs = Number(per.value); picked = true; draw(); });
  const ddP = enhanceSelect(per);
  const row1 = h('div', 'flex w-full items-center gap-2');
  if (full) { ansHd.append(ddP.el); row1.append(seg, selWrap); ctl.append(row1); ctl.classList.add('bld-ctl1'); }
  else { row1.append(seg, ddP.el); ctl.append(row1, selWrap); }
  let band: number | null = null;
  const bandRow = h('div', 'bld-bands'); bandRow.setAttribute('role', 'group'); bandRow.setAttribute('aria-label', '월세 보증금 구간');
  const autoNote = h('p', 'bld-auto');
  const body = h('div');
  const saleBox = h('div', 'bld-sale'); saleBox.hidden = !b.sales.length;
  // 매매 칸을 볼 땐 '빌리면 / 사면'(전세·매매 둘 다 있을 때)만 위에 두고, 매매 한 칸짜리 카드는 아래 매매 표와 같은 숫자라 숨긴다
  const drawSale = () => { if (b.sales.length) { saleCard(saleBox, f, b, area, units.get(area)!); saleBox.hidden = kind === 's' && !saleBox.querySelector('.bs-3'); } };
  // 본 집 값 넣어 보기(2026-12-02 C안): 고른 넓이·전세/월세의 3년 계약과 나란히
  const seen = opts.star ? seenBox(opts.star, f.from) : null;
  // 전세대출 이자 맨 위 한 줄(2026-12-02 1 A안): 고른 넓이의 가장 최근 전세로. 값 넣기 전에도 보임
  const loanSlot = h('div', 'loan-top-slot');
  const sidoOf = (opts.star?.file ?? '').split('__')[0] || 'seoul';
  const drawLoan = () => {
    const all = units.get(area)!;
    const lastJ = all.filter((d) => d.mon === 0).sort((a, c) => c.m - a.m || c.dep - a.dep)[0];
    const lastW = all.filter((d) => d.mon > 0).sort((a, c) => c.m - a.m || c.mon - a.mon)[0];
    const el = lastJ ? loanTop({ dep: lastJ.dep, sido: sidoOf, ym: ymText(f.from, lastJ.m), rent: lastW ? { dep: lastW.dep, mon: lastW.mon, ym: ymText(f.from, lastW.m) } : null }) : null;
    loanSlot.replaceChildren(...(el ? [el] : []));
    loanSlot.hidden = !el;
  };
  document.addEventListener('loan:change', () => { if (loanSlot.isConnected) drawLoan(); });
  const draw = () => {
    drawSale();
    drawLoan();
    kb.forEach((x, i) => x.setAttribute('aria-pressed', String(kinds[i] === kind)));
    sel.value = String(area);
    selWrap.hidden = kind === 's';
    if (kind === 's') { drawSaleView(); return; }
    const kd = (ds: Unit['deals']) => ds.filter((d) => (kind === 'j' ? d.mon === 0 : d.mon > 0));
    const kr = kind as 'j' | 'w';
    sum.hidden = !al;
    if (seen) seen.el.hidden = false;
    seen?.update(area, kr, kd(units.get(area)!), units.get(area)!);
    let y = yrs;
    if (!picked && kd(units.get(area)!).filter((d) => d.m > f.span - 12 * y).length < 3) y = 3;
    per.value = String(y);
    const m0 = Math.max(0, f.span - 12 * y + 1);
    autoNote.textContent = y !== yrs ? '최근 1년 거래가 3건이 안 돼서 3년을 보여 줘요.' : ''; autoNote.hidden = y === yrs;
    // 면적 고르기 건수도 고른 기간 기준
    [...sel.options].forEach((o) => { const a = Number(o.value); o.textContent = `${m2py(a)} · ${kd(units.get(a)!).filter((d) => d.m >= m0).length}건`; });
    ddA.refresh(); ddP.refresh();
    const inPer = kd(units.get(area)!).filter((d) => d.m >= m0).sort((a, c) => c.m - a.m || c.dep - a.dep);
    // 월세 보증금 구간 칩: 거래 5건 이상인 구간이 둘 이상일 때만
    const okB = kind === 'w' ? BANDS.filter((bd) => inPer.filter((d) => bandOf(d.dep) === bd.k).length >= 5) : [];
    const useB = okB.length >= 2;
    if (!useB || (band !== null && !okB.some((bd) => bd.k === band))) band = null;
    bandRow.hidden = !useB;
    if (useB) bandRow.replaceChildren(h('span', 'bld-bands-t', '보증금'), ...[{ k: null as number | null, t: '전체', c: '' }, ...okB].map((bd) => {
      const n = bd.k === null ? inPer.length : inPer.filter((d) => bandOf(d.dep) === bd.k).length;
      const x = h('button'); x.type = 'button'; x.setAttribute('aria-pressed', String(band === bd.k));
      if (bd.c) { const i = h('i'); i.style.setProperty('--c', bd.c); i.setAttribute('aria-hidden', 'true'); x.append(i); }
      x.append(document.createTextNode(bd.t), h('small', '', ` ${n}건`));
      x.addEventListener('click', () => { band = bd.k; draw(); });
      return x;
    }));
    const ds = band === null ? inPer : inPer.filter((d) => bandOf(d.dep) === band);
    ansL.textContent = `${m2py(area)} ${kind === 'j' ? '전세' : '월세'} 시세`;
    // 월세는 지도 알약과 같은 방식(가운데 계약 한 건 그대로)으로: 보증금·월세 가운데를 따로 내면 핀 값과 달랐다(2026-12-03 버그 찾기 50번 성원2 5,000/130 vs 5,500/113)
    ansV.textContent = !ds.length ? '-' : kind === 'j' ? amt(med(ds.map((d) => d.dep))) : (() => { const d = midDeal(ds); return `${short(d.dep)} / 월 ${d.mon}만`; })();
    // '가운데 값'은 어려운 말(52번). 몇 건으로 낸 값인지 적어, 건물 전체 건수와 헷갈리지 않게(50번 '3년 29건'인데 '거래가 적어')
    ansS.textContent = ds.length ? `최근 ${y}년 이 넓이 ${kind === 'j' ? '전세' : '월세'} ${ds.length}건의 보통 값${ds.length < 5 ? ' · 건수가 적어 참고만' : ''}` : '';
    if (!ds.length) { { const e = emptyBox({ art: 'nodata', size: 'inline', title: `이 면적은 최근 ${y}년 ${kind === 'j' ? '전세' : '월세'} 거래가 없어요`, desc: kind === 'j' ? '월세로 바꿔 보거나 다른 면적을 골라 보세요.' : '전세로 바꿔 보거나 다른 면적을 골라 보세요.' }); e.classList.add('mt-3'); body.replaceChildren(e); } return; }
    const table = h('table', 'v-tbl mt-3');
    table.append(h('caption', 'sr-only', `${m2py(area)} ${kind === 'j' ? '전세' : '월세'} 실거래(최근 계약부터)`));
    const head = h('tr');
    for (const c of ['계약', '보증금', ...(kind === 'w' ? ['월세'] : [])]) { const th = h('th', c === '계약' ? '' : 'r', c); th.scope = 'col'; head.append(th); }
    const thead = h('thead'); thead.append(head);
    const tb = h('tbody');
    let shown = TABLE_STEP;
    const more = h('button', 'v-more'); more.type = 'button';
    // 펼친 뒤 다시 접기(2026-11-30 지인 의견). 접으면 표 머리로 돌아간다
    const fold = h('button', 'v-more v-less', '접기'); fold.type = 'button';
    const btns = h('div', 'v-more-row'); btns.append(more, fold);
    const rows = () => {
      tb.replaceChildren(...ds.slice(0, shown).map((d) => { const tr = h('tr'); tr.append(h('td', 'num', ymText(f.from, d.m)), h('td', 'r num b', amt(d.dep)), ...(kind === 'w' ? [h('td', 'r num', `월 ${d.mon}만`)] : [])); return tr; }));
      const left = ds.length - shown;
      more.hidden = left <= 0; more.textContent = left > TABLE_STEP * 3 ? `${TABLE_STEP * 3}건 더 보기 (남은 ${left.toLocaleString('ko-KR')}건)` : `${left}건 더 보기`;
      fold.hidden = shown <= TABLE_STEP;
      btns.hidden = more.hidden && fold.hidden;
    };
    more.addEventListener('click', () => { shown += TABLE_STEP * 3; rows(); });
    fold.addEventListener('click', () => { shown = TABLE_STEP; rows(); table.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); if (more.hidden) { table.tabIndex = -1; table.focus({ preventScroll: true }); } else more.focus({ preventScroll: true }); });
    rows(); table.append(thead, tb);
    body.replaceChildren(chart(f, ds, kr, area, m0, useB && band === null), table, btns);
  };
  // 매매 칸(2026-12-07): 이 건물 매매 거래 전부(넓이마다) — 날짜 · 넓이(평 먼저) · 매매가, 전월세와 같은 그래프·표. 없으면 한 줄로 '없어요'
  const drawSaleView = () => {
    bandRow.hidden = true; sum.hidden = true;
    if (seen) seen.el.hidden = true; // '본 집 값 넣어 보기'는 전세·월세 칸에서만
    let y = yrs;
    if (!picked && saleAll.filter((d) => d.m > f.span - 12 * y).length < 3) y = 3;
    per.value = String(y); ddP.refresh();
    const m0 = Math.max(0, f.span - 12 * y + 1);
    autoNote.textContent = y !== yrs ? '최근 1년 매매가 3건이 안 돼서 3년을 보여 줘요.' : ''; autoNote.hidden = y === yrs || !saleAll.length;
    const ds = saleAll.filter((d) => d.m >= m0).sort((a, c) => c.m - a.m || c.dep - a.dep);
    // 답 한 줄은 지도 매매 핀과 같은 값(매매 많은 넓이의 최근 1년, 없으면 3년 가운데 값)
    ansL.textContent = rs0 ? `${m2py(rs0.area)} 매매 시세` : '매매';
    ansV.textContent = rs0 ? amt(rs0.p) : '-';
    ansS.textContent = rs0 ? `${rs0.yr ? '최근 1년' : '최근 3년'} 이 넓이 매매 ${rs0.n}건의 보통 값${rs0.n < 5 ? ' · 건수가 적어 참고만' : ''}` : '';
    if (!ds.length) {
      const e = emptyBox({ art: 'nodata', size: 'inline', title: saleAll.length ? `이 건물은 최근 ${y}년 매매 거래가 없어요` : '이 건물은 최근 3년 매매 거래가 없어요', desc: '전세·월세 거래는 위 칸을 눌러 볼 수 있어요.' });
      e.classList.add('mt-3'); body.replaceChildren(e); return;
    }
    const table = h('table', 'v-tbl mt-3');
    table.append(h('caption', 'sr-only', '이 건물 매매 실거래(최근 계약부터)'));
    const head = h('tr');
    for (const c of ['계약', '넓이', '매매가']) { const th = h('th', c === '계약' ? '' : 'r', c); th.scope = 'col'; head.append(th); }
    const thead = h('thead'); thead.append(head);
    const tb = h('tbody');
    let shown = TABLE_STEP;
    const more = h('button', 'v-more'); more.type = 'button';
    const fold = h('button', 'v-more v-less', '접기'); fold.type = 'button';
    const btns = h('div', 'v-more-row'); btns.append(more, fold);
    const rows = () => {
      tb.replaceChildren(...ds.slice(0, shown).map((d) => { const tr = h('tr'); tr.append(h('td', 'num', ymText(f.from, d.m)), h('td', 'r num', m2py(d.a!)), h('td', 'r num b', amt(d.dep))); return tr; }));
      const left = ds.length - shown;
      more.hidden = left <= 0; more.textContent = `${Math.min(left, TABLE_STEP * 3)}건 더 보기`;
      fold.hidden = shown <= TABLE_STEP; btns.hidden = more.hidden && fold.hidden;
    };
    more.addEventListener('click', () => { shown += TABLE_STEP * 3; rows(); });
    fold.addEventListener('click', () => { shown = TABLE_STEP; rows(); });
    rows(); table.append(thead, tb);
    body.replaceChildren(chart(f, ds, 's', rs0?.area ?? area, m0), table, btns);
  };
  sel.addEventListener('change', () => { area = Number(sel.value); kind = pickKind(units.get(area)!); band = null; draw(); });
  draw();
  // 전세 재계약(2026-12-01): 같은 건물 갱신 계약이 종전 계약보다 얼마나 달라졌는지. 사실 숫자만
  const renew = b.rn ? renewBox(b.rn) : null;
  const note = h('p', 'mt-3 text-[length:calc(13px*var(--fs,1))] leading-relaxed text-ink-3', '계약 연월 기준 신고 실거래예요. 층·호수는 보여 주지 않아요. 신고 뒤 해제·정정된 거래가 남아 있을 수 있어요.');
  // 폰은 건물 화면이 전체 화면(2026-12-01 사용자 '모바일은 상세 전환 방식이 편한 것 같기도'): 맨 위 고정 머리 [‹] + 건물 이름
  const top = h('div', 'bld-top');
  const tb = h('button', 'bld-top-b'); tb.type = 'button'; tb.setAttribute('aria-label', backLabel.replace(/^← /, '') + '로 돌아가기');
  tb.innerHTML = `<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS['chevron-left']}</svg>`;
  tb.addEventListener('click', back);
  top.append(tb, h('span', 'bld-top-t', b.name || '이름 없는 건물'));
  const star = opts.star ? starBtn(opts.star) : null;
  if (star) { const tw = h('div', 'home-title'); title.replaceWith(tw); tw.append(title, star); }
  // 이 집에서(출퇴근·걸어서) + 부동산 앱으로 넘기기(2026-12-03 B안)
  const nb = nearBox(b, b.near, opts.range ?? null, wantKids(), f.night), go = goBox(b, opts.sg);
  // 집 볼 때 체크리스트(2026-12-03 사용자 B안): 이름 바로 아래 '열기' 카드 하나 → 전체 화면
  const vc = visitCard(b.id, b.name);
  // 조건 '매매'(2026-12-04 설계도 5단계)일 땐 '빌리면 / 사면' 카드를 이름 바로 아래로(폰 전체 화면도 월세 시세보다 위, 2026-12-07 전체 점검 C-5)
  const saleUp = document.documentElement.dataset.rs === '1' && b.sales.length > 0;
  if (full) {
    const sub = h('span', 'bld-top-s', `${b.dong} ${b.jibun} · ${TYPE[b.t]}${b.reg?.[0] ? ` · ${b.reg[0].slice(0, 4)}년` : b.by ? ` · ${b.by}년` : ''}`);
    const tt = top.querySelector('.bld-top-t')!; const col = h('span', 'bld-top-c'); tt.replaceWith(col); col.append(tt, sub);
    const more = h('h4', 'bld-more-h', '이 건물 더 보기');
    const hasMore = !!(facts || renew || b.sales.length);
    box.replaceChildren(top, btn, star ? title.parentElement! : title, ...(saleUp ? [saleBox] : []), ans, vc, loanSlot, ...(nb ? [nb] : []), ctl, autoNote, bandRow, body, sum, ...(seen ? [seen.el] : []), ...(go ? [go] : []), ...(hasMore ? [more] : []), ...(facts ? [facts] : []), ...(renew ? [renew] : []), ...(saleUp ? [] : [saleBox]), tipsBlock(), note);
  } else box.replaceChildren(top, btn, star ? title.parentElement! : title, meta, ...(saleUp ? [saleBox] : []), vc, loanSlot, ...(nb ? [nb] : []), ...(facts ? [facts] : []), ...(renew ? [renew] : []), ...(saleUp ? [] : [saleBox]), ctl, autoNote, bandRow, body, sum, ...(seen ? [seen.el] : []), ...(go ? [go] : []), tipsBlock(), note);
  title.focus();
  announce(`${b.name || '건물'} 실거래 이력을 보여 줘요.`);
}

/** 동 상세 페이지의 탭 칸(#rent-bld[data-file][data-dong][data-src]) */
function mountTab() {
  const root = document.getElementById('rent-bld');
  if (!root || root.dataset.ready) return;
  root.dataset.ready = '1';
  const { file = '', dong = '', src = '/geo/rent-b/' } = root.dataset;
  const listBox = root.querySelector<HTMLElement>('.bld-list')!;
  const hist = root.querySelector<HTMLElement>('.bld-hist')!;
  const ul = root.querySelector<HTMLElement>('.bld-rows')!;
  const q = root.querySelector<HTMLInputElement>('.bld-q')!;
  const more = root.querySelector<HTMLButtonElement>('.bld-more')!;
  const msg = root.querySelector<HTMLElement>('.bld-msg')!;
  let f: BldFile | null = null;
  let all: Bld[] = [];
  let list: Bld[] = [];
  let shown = STEP;
  const count = root.querySelector<HTMLElement>('.bld-count');
  // 가격 필터가 켜져 있으면(동네 찾기 '집 구경'에서 오면 예산이 걸려 있다) 그 값에 계약된 적 있는 집만, 많이 계약된 순(2026-12-02 B안)
  let fit: Map<string, NonNullable<ReturnType<typeof fitInfo>>> | null = null;
  let sortText = '';
  const pick = () => {
    list = all.filter((b) => b.t === bldType());
    const sale = document.documentElement.dataset.rs === '1';
    if (sale) list.sort((a, c) => Number(c.sales.length > 0) - Number(a.sales.length > 0)); // 매매 있는 집 먼저(그 안은 요즘 거래 많은 순 그대로)
    else { const k = rentMode().k, has = (b: Bld) => Number(kindDeals(b.units.flatMap((u) => u.deals), k).length > 0); list.sort((a, c) => has(c) - has(a)); } // 고른 종류(전세/월세) 계약 있는 집 먼저(C-5)
    fit = null;
    if (!sale && (priceRange() || homeOn()) && f && bldType() !== 3) {
      const k = rentMode().k, m = new Map<string, NonNullable<ReturnType<typeof fitInfo>>>();
      for (const b of list) { const x = fitInfo(b, k, f.span); if (x) m.set(b.id, x); }
      fit = m;
      list = list.filter((b) => m.has(b.id)).sort((a, c) => Number(m.get(c.id)!.yr) - Number(m.get(a.id)!.yr) || m.get(c.id)!.n - m.get(a.id)!.n || c.recent - a.recent || c.last - a.last); // 최근 1년 계약이 있는 집 먼저
      // 동네 찾기에서 고른 순서대로(2026-12-03 B안): 같은 칸(출퇴근 5분·걸어서 3분 …)끼리 묶어 다음 것으로, 마지막은 위 순서 그대로
      if (keys.length) {
        // 첫째는 실제 값 그대로(보이는 숫자 순서와 맞게), 둘째부터는 같은 칸끼리
        const val = (b: Bld) => { const x = m.get(b.id)!; return keys.map((k, i) => bucket(k, { com: com.get(b.id) ?? null, near: b.near, year: builtYear(b), area: x.area }, i === 0)); };
        const pos = new Map(list.map((b, i) => [b.id, i])), v = new Map(list.map((b) => [b.id, val(b)]));
        list.sort((a, c) => { const x = v.get(a.id)!, y = v.get(c.id)!; for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] - y[i]; return pos.get(a.id)! - pos.get(c.id)!; });
      }
    }
    const order = keys.map((k) => PRI_WORD[k]).filter(Boolean).join(' → ');
    sortText = bldType() === 3 ? '원룸·다가구는 건물별 거래가 없어요' : fit ? `${TYPE[bldType()]} ${list.length.toLocaleString('ko-KR')}곳 · ${order ? `${order} 순` : priceRange() ? '이 값에 많이 계약된 순' : '최근 계약 많은 순'}` : sale ? `${TYPE[bldType()]} · 매매 있는 집 먼저` : `${TYPE[bldType()]} · 요즘 거래 많은 순`;
    if (count) count.textContent = sortText;
  };
  // 집 구경: 출퇴근 곳(동네 찾기 ?to=)이 있으면 집마다 출퇴근 분을 이 브라우저에서 계산해 두고 줄 세우기·한 줄에 쓴다
  let place: Place | null = null, keys: ReturnType<typeof sortKeys> = [];
  const com = new Map<string, number | null>(), comT = new Map<string, string | null>();
  const fillCom = async () => {
    if (!homeOn()) return;
    place = await placeOf();
    keys = sortKeys(!!place);
    if (place) { const fn = await commuteFn(place); for (const b of all) if (b.lat != null && b.lng != null) { const c: [number, number] = [b.lat, b.lng], m = fn(c); com.set(b.id, m); comT.set(b.id, commuteText(place, c, m)); } }
  };
  const homeOf = (b: Bld): HomeCand => { const [sd, sg] = b.file.split('__'); return { id: b.id, file: b.file, src, name: b.name, dong: b.dong, path: b.dong === dong ? location.pathname : `/rent/${sd}/${sg}/${encodeURIComponent(b.dong)}/` }; };
  let lastId: string | null = null;
  // 지도에서 겹친 알약(같은 자리 여러 건물)을 최대로 확대해도 안 풀리면 그 건물들만 목록으로
  let group: Set<string> | null = null;
  const grp = h('div', 'mt-3 flex flex-wrap items-center gap-2'); grp.hidden = true;
  const grpT = h('p', 'text-cap font-semibold text-ink-2');
  const grpX = h('button', 'v-chip', '전체 건물 보기'); grpX.type = 'button';
  grpX.addEventListener('click', () => { group = null; shown = STEP; draw(); q.focus(); });
  grp.append(grpT, grpX);
  q.closest('label')?.after(grp);
  // 지도에 보이는 건물(rent:bld-view, 건물 줌일 때만). 목록은 그 건물만 + 머리에 'N곳'(2026-12-07 전체 점검 A-9)
  let inView: Set<string> | null = null;
  const draw = () => {
    const term = q.value.replace(/\s+/g, '');
    const base = group ? list.filter((b) => group!.has(b.id)) : inView ? list.filter((b) => inView!.has(b.id)) : list;
    // 목록 머리 한 줄: 건물 줌이면 '지도에 보이는 빌라 N곳 · …순'(핀 +N 포함 수와 같음)
    if (count) count.textContent = inView && !group && bldType() !== 3 ? `지도에 보이는 ${TYPE[bldType()]} ${base.length.toLocaleString('ko-KR')}곳 · ${sortText.replace(/^(빌라|오피스텔|아파트)( \d[\d,]*곳)? · /, '')}` : sortText;
    grp.hidden = !group; grpT.textContent = group ? `지도에서 고른 자리 ${base.length}곳` : '';
    const hits = term ? base.filter((b) => `${b.name}${b.jibun}`.replace(/\s+/g, '').includes(term)) : base;
    ul.replaceChildren(...hits.slice(0, shown).map((b) => {
      const row = h('div', 'v-row v-row-hit'); row.dataset.bid = b.id;
      const t = h('div', 't');
      const name = h('button', 'n text-left', b.name || '이름 없는 건물'); name.type = 'button';
      name.addEventListener('click', () => open(b));
      name.addEventListener('mouseenter', () => document.dispatchEvent(new CustomEvent('rent:bld-hover', { detail: b.id })));
      const x = fit?.get(b.id);
      const v = h('div', 'val');
      let nl: HTMLElement | null = null;
      if (x) {
        // 집 구경 한 줄: 'N년 지음 · N평쯤' + 이 값에 계약된 범위(지번·건수 없이)
        const yr = builtYear(b);
        t.append(name, h('span', 's', `${yr ? `${yr}년 지음 · ` : ''}${py(x.area)}평쯤${x.yr ? '' : ' · 3년 사이'}`));
        nl = homeOn() ? nearLine(b.near, place, comT.get(b.id) ?? null, keys[0], wantKids()) : null;
        v.append(document.createTextNode(x.text));
      } else if (document.documentElement.dataset.rs === '1') {
        // 조건 '매매'(2026-12-04 설계도 5단계): 줄 값 = 가장 최근 매매
        const sd = b.sales.flatMap((u) => u.deals.map((d) => ({ ...d, a: u.area })));
        t.append(name, h('span', 's', `${b.jibun} · ${TYPE[b.t]}${sd.length ? ` · 3년 매매 ${sd.length}건` : ''}`));
        const d = sd.length ? sd.reduce((x, c) => (c.m > x.m || (c.m === x.m && c.p > x.p) ? c : x)) : null;
        if (d) v.append(document.createTextNode(short(d.p)), h('small', '', `${ymText(f!.from, d.m)} 매매 · ${m2py(d.a)}`));
        else v.append(h('small', '', '3년 매매 없음'));
      } else {
        // 고른 종류(월세/전세)의 가장 최근 계약을 먼저(2026-12-03 버그 찾기: 월세를 골라도 전세가 보였다). 그 종류가 없을 때만 다른 종류
        const kNow = rentMode().k, mine = kindDeals(b.units.flatMap((u) => u.deals), kNow);
        // '최근 3개월 N건'도 고른 종류로 센다: 전세까지 센 수 옆에 1년 전 월세 계약이 나와 맞지 않았다(51번)
        const rec = mine.filter((d) => d.m > f!.span - 3).length;
        t.append(name, h('span', 's', `${b.jibun} · ${TYPE[b.t]}${rec ? ` · 최근 3개월 ${kNow === 'j' ? '전세' : '월세'} ${rec}건` : ''}`));
        // 고른 종류 계약이 없으면 다른 종류 값을 대신 보이지 않는다(2026-12-04 모드 섞임 점검 C-5: 월세를 골랐는데 줄에 '전세 3억'이 보였다)
        const d = mine.length ? mine.reduce((a, c) => (c.m > a.m || (c.m === a.m && c.dep > a.dep) ? c : a)) : null;
        if (d) v.append(document.createTextNode(dealText(d)), h('small', '', `${ymText(f!.from, d.m)} 계약`));
        else v.append(h('small', '', `3년 ${kNow === 'j' ? '전세' : '월세'} 없음`));
      }
      row.append(t, v, starBtn(homeOf(b)));
      if (nl) { row.classList.add('has-near'); row.append(nl); } // 출퇴근·걸어서 한 줄은 줄 전체 폭으로(폰에서 값 칸과 다투지 않게)
      row.addEventListener('click', (e) => { if (e.target !== name) open(b); });
      row.addEventListener('mouseenter', () => document.dispatchEvent(new CustomEvent('rent:bld-hover', { detail: b.id })));
      return row;
    }));
    msg.hidden = hits.length > 0;
    msg.textContent = list.length && inView && !group && !base.length ? '지금 지도에 보이는 곳엔 이 동 건물이 없어요. 지도를 옮기거나 줄여 보세요.' : list.length ? '찾는 건물이 없어요.' : fit && priceRange() ? `이 값에 계약됐던 ${['빌라가', '오피스텔이', '아파트가'][bldType()] ?? '집이'} 없어요. 위에서 종류를 바꾸거나 '바꾸기'로 예산을 바꿔 볼 수 있어요.` : bldType() === 3 ? '원룸·다가구 실거래는 지번 일부가 가려진 채 공개돼서 건물을 특정할 수 없어요. 동 전체 시세와 면적별 가격을 봐 주세요.' : `최근 3년 3건 이상 거래된 ${['빌라가', '오피스텔이', '아파트가'][bldType()]} 없어요. 위에서 다른 유형으로 바꿔 볼 수 있어요.`;
    more.hidden = hits.length <= shown;
    more.textContent = `${Math.min(STEP, hits.length - shown)}곳 더 보기`;
    note.hidden = !fit || !hits.length;
  };
  // 목록 아래: 실제 계약 값이라는 안내 한 줄 + 담은 집 비교(담은 집이 있을 때만)
  const note = h('p', 'home-note', '최근 실제 계약 값이에요. 지금 나와 있는 집은 부동산 앱에서 찾아봐요.'); note.hidden = true;
  more.after(note, cmpBtn());
  // 건물을 고르면 위 동 요약(답 카드·흐름·전세가율·재계약)을 접어 건물 이력이 맨 위에 오게(2026-12-01 사용자). 목록으로 돌아가면 다시 보임
  // 지도가 아직 없거나(폰은 지도를 늦게 붙임) 처음 맞춤이 끝나기 전에 연 건물도 지도가 그 건물로 가게 자리를 남겨 둔다(map/rent.ts goBld)
  const bldOn = (on: boolean, b?: Bld) => { document.documentElement.classList.toggle('bld-on', on); (window as unknown as { kkBldAt: unknown }).kkBldAt = on && b && b.lat != null && b.lng != null ? { id: b.id, lat: b.lat, lng: b.lng, night: b.night } : null; };
  document.addEventListener('dnkk:swap', () => bldOn(false), { once: true });
  // 건물 이력(폰 전체 화면·PC 판): 열 때 주소에 한 칸 쌓아 '뒤로'가 지도로 돌아오게(같은 쪽이라 soft-nav는 그냥 둔다)
  let pushed = false;
  const close = () => {
    bldOn(false);
    if (/^#bld=/.test(location.hash)) history.replaceState(history.state, '', `${location.pathname}${location.search}`);
    hist.hidden = true; hist.replaceChildren(); listBox.hidden = false;
    document.dispatchEvent(new CustomEvent('rent:bld-focus', { detail: null }));
    (lastId ? ul.querySelector<HTMLElement>(`[data-bid="${CSS.escape(lastId)}"] button`) : q)?.focus();
  };
  const back = () => { if (pushed) { pushed = false; history.back(); } else close(); };
  const onPop = () => {
    if (!document.contains(root)) { removeEventListener('popstate', onPop); return; }
    if (!hist.hidden && !/^#bld=/.test(location.hash)) { pushed = false; close(); }
  };
  addEventListener('popstate', onPop);
  let opened: { b: Bld; from?: BldFile; area?: number } | null = null;
  const open = (b: Bld, from?: BldFile, initArea?: number, stay = false) => {
    const ff = from ?? f;
    if (!ff) return;
    lastId = b.id; opened = { b, from, area: initArea };
    // 찾기로 고른 건물이 지금 탭과 다른 유형이면 탭을 그 유형으로(2026-12-01 사용자 '빌라 찾고 들어갔으면 탭이 빌라로')
    if (b.t <= 2 && b.t !== bldType()) setRentType((['v', 'o', 'a'] as const)[b.t]);
    listBox.hidden = true; hist.hidden = false;
    bldOn(true, b);
    {
      // PC·폰 같게(2026-12-07 사용자 전체 점검 결정 5번): 열 때 기록 한 칸을 쌓아 '뒤로'가 이력을 닫고 보던 지도 자리로 돌아오게.
      // 다른 건물을 이어 열면 그 칸을 바꿔 끼운다(한 칸만). 주소에 건물이 남아 그대로 복사해 보내면 그 건물이 열린다(2026-12-03 사용자)
      const u = `${location.pathname}${location.search}#bld=${encodeURIComponent(b.id)}`;
      // 지도 카드에서 '이력 보기'로 왔으면 카드 기록 칸을 이 건물로 바꿔 끼운다(뒤로 한 번 = 카드 전 지도, 2026-12-04 설계도 3-10 #9)
      if (history.state?.kkCard) { const { kkCard: _c, ...st } = history.state as Record<string, unknown>; history.replaceState(st, '', u); pushed = true; }
      else if (pushed || location.hash.startsWith('#bld=')) history.replaceState(history.state, '', u); else { history.pushState(history.state, '', u); pushed = true; }
    }
    const sts = all.filter((x) => x.t === b.t && x.near?.[0]).map((x) => x.near![0]);
    const range = homeOn() && sts.length >= 5 && b.dong === dong ? `이 동네 ${TYPE[b.t]} 가운데: 역까지 걸어서 ${Math.min(...sts)}분~${Math.max(...sts)}분` : null;
    showHistory(hist, ff, b, back, document.documentElement.classList.contains('msheet') ? `← ${dong} 전체` : '← 건물 목록', initArea, { star: homeOf(b), range, sg: root.dataset.sg });
    document.dispatchEvent(new CustomEvent('rent:bld-focus', { detail: { id: b.id, lat: b.lat, lng: b.lng, night: b.night, stay } }));
  };
  q.addEventListener('input', () => { shown = STEP; draw(); });
  more.addEventListener('click', () => { shown += STEP; draw(); });
  void loadBld(src, file).then((x) => {
    f = x; all = (x?.list ?? []).filter((b) => b.dong === dong); pick();
    root.querySelector<HTMLElement>('.bld-loading')?.remove();
    draw();
    void fillCom().then(() => { if (keys.length || place) { pick(); draw(); } });
    const [want, wantArea] = decodeURIComponent(location.hash.match(/^#bld=(.+)$/)?.[1] ?? '').split('~');
    const hit = want && (all.find((b) => b.id === want) ?? x?.list.find((b) => b.id === want)); // 페이지 없는 옆 동 건물도(같은 시·군·구 파일)
    if (want) kk(hit ? '주소의 건물 열기' : '주소의 건물을 이 파일에서 못 찾음', { id: want });
    if (hit) { document.querySelector<HTMLElement>('[role="tab"][aria-controls="tab-bld"]')?.click(); open(hit, undefined, wantArea ? Number(wantArea) : undefined); }
    // 지도에서 다른 동의 같은 자리 묶음을 눌러 넘어온 경우(#bldg=id,id)
    const g = location.hash.match(/^#bldg=(.+)$/)?.[1];
    if (g) requestAnimationFrame(() => document.dispatchEvent(new CustomEvent('rent:bld-group', { detail: g.split(',').map(decodeURIComponent) })));
  });
  // 같은 동 화면에서 주소 검색으로 그 동의 건물을 다시 고른 경우(#bld=, 2026-12-01)
  const onHash = () => {
    if (!document.contains(root)) { removeEventListener('hashchange', onHash); return; }
    const [want, wantArea] = decodeURIComponent(location.hash.match(/^#bld=(.+)$/)?.[1] ?? '').split('~');
    const hit = want && f && (all.find((b) => b.id === want) ?? f.list.find((b) => b.id === want));
    if (hit) { document.querySelector<HTMLElement>('[role="tab"][aria-controls="tab-bld"]')?.click(); open(hit, undefined, wantArea ? Number(wantArea) : undefined); }
  };
  addEventListener('hashchange', onHash);
  // 지도 핀을 누르면(같은 동) 탭을 열고 그 건물 이력을 보여 준다
  const onOpen = (e: Event) => {
    if (!document.contains(root)) { document.removeEventListener('rent:bld-open', onOpen); return; }
    const d = (e as CustomEvent<string | { id: string; file?: string; area?: number }>).detail;
    const id = typeof d === 'string' ? d : d.id;
    const area = typeof d === 'string' ? undefined : d.area;
    const show = (b: Bld, from?: BldFile) => { document.querySelector<HTMLElement>('[role="tab"][aria-controls="tab-bld"]')?.click(); open(b, from, area); };
    const b = list.find((x) => x.id === id) ?? f?.list.find((x) => x.id === id);
    if (b) { kk('건물 이력 열기', { 건물: b.name, id }); show(b); return; }
    // 페이지가 없는 옆 동(아파트만 있는 동 등)·옆 시군구 건물: 그 파일을 읽어 여기서 이력을 연다(2026-11-30 사용자 '옆 동 안 눌림')
    const other = typeof d === 'string' ? undefined : d.file;
    kk(other ? '옆 지역 자료에서 찾고 있어요' : '이 화면 자료에 없는 건물', { id, 파일: other ?? '' });
    const miss = () => toast('이 건물의 거래 이력을 이 화면에서 찾지 못했어요. 지도를 조금 더 확대해 다시 눌러 주세요.');
    if (!other) { miss(); return; }
    void loadBld(src, other).then((x) => { const ob = x?.list.find((y) => y.id === id); if (x && ob) { kk('건물 이력 열기', { 건물: ob.name, id }); show(ob, x); } else { kk('옆 지역 자료에도 없어요', { id }); if (x) miss(); } });
  };
  document.addEventListener('rent:bld-open', onOpen);
  const onGroup = (e: Event) => {
    if (!document.contains(root)) { document.removeEventListener('rent:bld-group', onGroup); return; }
    const raw = (e as CustomEvent<string[]>).detail;
    const ids = raw.filter((id) => list.some((b) => b.id === id));
    if (!ids.length) { if (raw.length) onOpen(new CustomEvent('rent:bld-open', { detail: raw[0] })); return; }
    document.querySelector<HTMLElement>('[role="tab"][aria-controls="tab-bld"]')?.click();
    if (!hist.hidden) { bldOn(false); hist.hidden = true; hist.replaceChildren(); listBox.hidden = false; document.dispatchEvent(new CustomEvent('rent:bld-focus', { detail: null })); }
    group = new Set(ids); q.value = ''; shown = STEP; draw();
    announce(`지도에서 고른 자리의 건물 ${ids.length}곳을 보여 줘요.`);
    // PC는 왼쪽 목록이 화면 밖일 수 있어 그 목록 머리로 옮긴다(모바일은 시트가 따로 올린다)
    if (matchMedia('(min-width: 1024px)').matches) requestAnimationFrame(() => grp.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }));
  };
  document.addEventListener('rent:bld-group', onGroup);
  const onView = (e: Event) => {
    if (!document.contains(root)) { document.removeEventListener('rent:bld-view', onView); return; }
    const ids = (e as CustomEvent<string[] | null>).detail;
    inView = ids ? new Set(ids) : null; shown = STEP;
    if (f) draw();
  };
  document.addEventListener('rent:bld-view', onView);
  // 빌라/오피스텔을 바꾸면 그 종류 건물만(이력을 보던 중이면 목록으로)
  const onMode = () => {
    if (!document.contains(root)) { document.removeEventListener('rent:mode', onMode); return; }
    if (!f) return;
    // 건물 이력을 보던 중 전세↔월세처럼 같은 건물 종류 안에서 바꾸면: 이력은 그대로 두고 값만 새로, 지도는 보던 자리 그대로(2026-12-03 사용자 '위치가 바껴')
    if (!hist.hidden && opened && opened.b.t === bldType()) { const o = opened; group = null; shown = STEP; pick(); draw(); open(o.b, o.from, o.area, true); return; }
    // 종류가 바뀌어 그 건물이 목록에 없으면 목록으로 — 이때도 지도는 옮기지 않는다
    if (!hist.hidden) { hist.hidden = true; hist.replaceChildren(); listBox.hidden = false; bldOn(false); opened = null; if (/^#bldg?=/.test(location.hash)) history.replaceState(history.state, '', location.pathname + location.search); /* 닫힌 건물이 주소에 남지 않게(버그 찾기 11번) */ document.dispatchEvent(new CustomEvent('rent:bld-focus', { detail: { id: null, lat: null, lng: null, keep: true } })); }
    group = null; shown = STEP; pick(); draw();
  };
  document.addEventListener('rent:mode', onMode);
}
export function initBldTab() { onPage(mountTab); }
