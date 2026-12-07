// 매매가·전세가율(2026-11-30, 세입자용). 원본 src/data/sale-buildings/*.json(npm run fetch-sale)을 전월세 건물에 지번으로 붙인다.
// 별도 매매 지도·매매 페이지는 만들지 않는다(파일 수 늘리지 않음): 건물 이력 JSON(/geo/rent-b/)에 끼워 넣고, 동 화면엔 빌드 때 숫자만.
// 전세가율 = 같은 건물·같은 전용면적(㎡ 반올림)에서 최근 12개월 전세 중위 ÷ 매매 중위. 같은 집끼리 비교한 값이 아니다(화면에 적는다).
// 사실 숫자만: '위험'·'깡통'·'안전' 같은 판정어를 쓰지 않는다. 층·계약일(일)은 원자료에도 없다.
import type { SaleFile } from '../../scripts/lib/sale.ts';
import { SALE_PREVIEW, DATA_SOURCES } from '../config.ts';
import { buildingRows } from './rent-buildings.ts';
const fileOf = (sido: string, slug: string) => `${sido}__${slug}`;

const real = Object.values(import.meta.glob<SaleFile>('../data/sale-buildings/*.json', { eager: true, import: 'default' }));
const mock = SALE_PREVIEW ? Object.values(import.meta.glob<SaleFile>('../data/sale-buildings.mock/*.json', { eager: true, import: 'default' })) : [];
const picked = real.length ? real : mock;
export const SALE_IS_MOCK = !real.length && mock.length > 0;
const newest = new Map<string, string>();
for (const f of picked) if ((newest.get(f.sido) ?? '') < f.generatedAt) newest.set(f.sido, f.generatedAt);
const files = picked.filter((f) => f.generatedAt.slice(0, 13) === newest.get(f.sido)!.slice(0, 13));
export const HAS_SALE = files.length > 0;

const abs = (ym: string) => Number(ym.slice(0, 4)) * 12 + Number(ym.slice(5, 7)) - 1;
/** 건물 열쇠 → 면적들([㎡, 절대 월, 매매가, …]: 절대 월 = 연×12+월-1, 전월세 파일과 기간이 달라도 맞춘다) */
const idx = new Map<string, number[][]>();
let saleTo = 0;
for (const f of files) {
  const off = abs(f.from);
  saleTo = Math.max(saleTo, abs(f.to));
  for (const [slug, dong, jibun, t, us] of f.b) idx.set(`${fileOf(f.sido, slug)}|${dong}|${jibun}|${t}`, us.map((u) => { const o = [u[0]]; for (let i = 1; i + 1 < u.length; i += 2) o.push(u[i] + off, u[i + 1]); return o; }));
}
/** 출처 표기(동 화면 아래 '자료 출처') */
export const SALE_SOURCES = HAS_SALE ? (['saleVilla', 'saleOffi', 'saleApt'] as const).map((k) => ({ ...DATA_SOURCES[k], label: '계약 기간', date: `${files[0].from.replace('-', '.')}~${files[0].to.replace('-', '.')}` })) : [];
export const salePeriod = () => { if (!HAS_SALE) return null; const f = files[0]; return { from: f.from, to: f.to }; };

/** 브라우저용 건물 매매 이력: 면적마다 [㎡, 월 순번(전월세 파일 from 기준), 매매가, …]. 없으면 0 */
export function saleUnits(file: string, dong: string, jibun: string, t: number, rentFrom: string): number[][] | 0 {
  const us = idx.get(`${file}|${dong}|${jibun}|${t}`);
  if (!us) return 0;
  const off = abs(rentFrom);
  return us.map((u) => { const o = [u[0]]; for (let i = 1; i + 1 < u.length; i += 2) if (u[i] >= off) o.push(u[i] - off, u[i + 1]); return o; }).filter((u) => u.length > 1);
}

const med = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b), n = s.length; return n % 2 ? s[(n - 1) / 2] : Math.round((s[n / 2 - 1] + s[n / 2]) / 2); };
/** 소수 그대로 가운데 값(비율용) */
const medF = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b), n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };
const q = (xs: number[], p: number) => { const s = [...xs].sort((a, b) => a - b); const i = (s.length - 1) * p, lo = Math.floor(i), hi = Math.ceil(i); return s[lo] + (s[hi] - s[lo]) * (i - lo); };

/** 동 숫자를 보여 줄 최소 건수(전월세 동 통계 K_MIN과 같은 3) */
export const SALE_MIN = 3, PAIR_MIN = 3, WIN = 12;
export type DongSale = {
  /** 최근 12개월 매매 중위·건수·전용면적 중위 */
  med: number | null; n: number; area: number | null;
  /** 전세가율(%) 중위, 건물·면적 쌍의 25~75% 범위, 쌍 수 */
  ratio: number | null; lo: number | null; hi: number | null; pairs: number;
};
/** 동 하나, 유형별(0 빌라·1 오피스텔·2 아파트) */
export function dongSale(sido: string, slug: string, dong: string): Partial<Record<0 | 1 | 2, DongSale>> | null {
  if (!HAS_SALE) return null;
  const file = fileOf(sido, slug);
  const g = buildingRows(file);
  const end = Math.min(saleTo, g ? abs(g.to) : saleTo), start = end - WIN + 1;
  const out: Partial<Record<0 | 1 | 2, DongSale>> = {};
  const sales: Record<number, { p: number[]; a: number[] }> = { 0: { p: [], a: [] }, 1: { p: [], a: [] }, 2: { p: [], a: [] } };
  const pre = `${file}|${dong}|`;
  for (const [k, us] of idx) {
    if (!k.startsWith(pre)) continue;
    const t = Number(k.slice(k.lastIndexOf('|') + 1));
    for (const u of us) for (let i = 1; i + 1 < u.length; i += 2) if (u[i] >= start && u[i] <= end) { sales[t].p.push(u[i + 1]); sales[t].a.push(u[0]); }
  }
  const ratios: Record<number, number[]> = { 0: [], 1: [], 2: [] };
  if (g) {
    const roff = abs(g.from);
    for (const r of g.rows) {
      if (r[1] !== dong) continue;
      const su = idx.get(`${file}|${dong}|${r[2]}|${r[4]}`);
      if (!su) continue;
      const sBy = new Map<number, number[]>();
      for (const u of su) { const a = Math.round(u[0]); for (let i = 1; i + 1 < u.length; i += 2) if (u[i] >= start && u[i] <= end) sBy.set(a, [...(sBy.get(a) ?? []), u[i + 1]]); }
      const jBy = new Map<number, number[]>();
      for (const u of r[8] as number[][]) { const a = Math.round(u[0]); for (let i = 1; i + 2 < u.length; i += 3) { const m = u[i] + roff; if (u[i + 2] === 0 && m >= start && m <= end) jBy.set(a, [...(jBy.get(a) ?? []), u[i + 1]]); } }
      for (const [a, js] of jBy) { const ss = sBy.get(a); if (ss?.length) ratios[r[4]].push((med(js) / med(ss)) * 100); }
    }
  }
  for (const t of [0, 1, 2] as const) {
    const s = sales[t], rs = ratios[t];
    if (s.p.length < SALE_MIN && rs.length < PAIR_MIN) continue;
    out[t] = {
      med: s.p.length >= SALE_MIN ? med(s.p) : null, n: s.p.length, area: s.a.length >= SALE_MIN ? Math.round(med(s.a)) : null,
      ratio: rs.length >= PAIR_MIN ? Math.round(med(rs)) : null,
      lo: rs.length >= 5 ? Math.round(q(rs, 0.25)) : null, hi: rs.length >= 5 ? Math.round(q(rs, 0.75)) : null, pairs: rs.length,
    };
  }
  return Object.keys(out).length ? out : null;
}

/** '내 집값 어디쯤'(src/lib/rank.ts)용: 시·군·구 하나의 최근 12개월 매매 낱건 [동, 유형 0~2, 전용 ㎡, 매매가]. 기간은 dongSale과 같다 */
export function saleDeals(file: string): [string, number, number, number][] {
  if (!HAS_SALE) return [];
  const g = buildingRows(file);
  const end = Math.min(saleTo, g ? abs(g.to) : saleTo), start = end - WIN + 1;
  const out: [string, number, number, number][] = [];
  const pre = `${file}|`;
  for (const [k, us] of idx) {
    if (!k.startsWith(pre)) continue;
    const [, dong, , ts] = k.split('|');
    for (const u of us) for (let i = 1; i + 1 < u.length; i += 2) if (u[i] >= start && u[i] <= end) out.push([dong, Number(ts), u[0], u[i + 1]]);
  }
  return out;
}

/** 지도 '매매' 칩(2026-12-04 설계도 5단계)·동 화면 '오른 폭 나란히'용 묶음 숫자. 한 번만 훑어 동·시군구별로 모은다.
 *  med: 최근 12개월 매매 중위(만원)
 *  up: 1년 오른 폭(%) = 같은 건물·같은 넓이(평 반올림)끼리 최근 12개월 매매 중위 ÷ 그 전 12개월 중위의 가운데 값(그런 쌍 SALE_MIN개 이상일 때).
 *      2026-12-07 전체 점검: 동 전체 ㎡당 중위끼리 견주면 어느 단지가 더 많이 팔렸느냐에 따라 크게 흔들렸다(성남 정자동 아파트 +48% ↔ 같은 집끼리 +22%) */
type Agg = { med: (number | null)[]; n: number[]; up: (number | null)[] };
let aggCache: Map<string, Agg> | null = null;
function saleAgg() {
  if (aggCache) return aggCache;
  const raw = new Map<string, { p: number[][]; r: number[][] }>(); // p 최근 가격, r 같은 건물·넓이 1년 변화 비율 (유형 0~2)
  const end = saleTo, start = end - WIN + 1, prev = start - WIN;
  const get = (key: string) => { let r = raw.get(key); if (!r) raw.set(key, (r = { p: [[], [], []], r: [[], [], []] })); return r; };
  for (const [k, us] of idx) {
    const [file, dong, , ts] = k.split('|');
    const t = Number(ts);
    if (!(t >= 0 && t <= 2)) continue;
    const a = get(`${file}|${dong}`), b = get(file);
    const by = new Map<number, { now: number[]; old: number[] }>();
    for (const u of us) {
      const g = by.get(Math.round(u[0])) ?? { now: [], old: [] };
      by.set(Math.round(u[0]), g);
      for (let i = 1; i + 1 < u.length; i += 2) {
        const m = u[i], price = u[i + 1];
        if (m >= start && m <= end) { a.p[t].push(price); b.p[t].push(price); g.now.push(price); } else if (m >= prev && m < start) g.old.push(price);
      }
    }
    for (const g of by.values()) if (g.now.length && g.old.length) { const x = med(g.now) / med(g.old); a.r[t].push(x); b.r[t].push(x); }
  }
  aggCache = new Map();
  for (const [key, r] of raw) {
    aggCache.set(key, {
      med: r.p.map((x) => (x.length >= SALE_MIN ? med(x) : null)), n: r.p.map((x) => x.length),
      up: r.r.map((x) => (x.length >= SALE_MIN ? Math.round((medF(x) - 1) * 1000) / 10 : null)),
    });
  }
  return aggCache;
}
/** 지도 알약용 [빌라, 오피스텔, 아파트] 최근 12개월 매매 중위(만원). dong 없으면 시·군·구 전체 */
export function saleMeds(sido: string, slug: string, dong: string | null): (number | null)[] {
  if (!HAS_SALE) return [null, null, null];
  return saleAgg().get(dong === null ? fileOf(sido, slug) : `${fileOf(sido, slug)}|${dong}`)?.med ?? [null, null, null];
}
/** 동 화면 '오른 폭 나란히': 유형별 ㎡당 매매 1년 변화(%) */
export function saleUp(sido: string, slug: string, dong: string | null): (number | null)[] {
  if (!HAS_SALE) return [null, null, null];
  return saleAgg().get(dong === null ? fileOf(sido, slug) : `${fileOf(sido, slug)}|${dong}`)?.up ?? [null, null, null];
}
/** 답 카드 '매매' 보기용 유형별 [중위, 건수, ㎡당 1년 변화]. 매매 자료가 없으면 null */
export function saleSum(sido: string, slug: string, dong: string | null): { med: number | null; n: number; up: number | null }[] | null {
  if (!HAS_SALE) return null;
  const g = saleAgg().get(dong === null ? fileOf(sido, slug) : `${fileOf(sido, slug)}|${dong}`);
  return g ? [0, 1, 2].map((t) => ({ med: g.med[t], n: g.n[t], up: g.up[t] })) : null;
}
