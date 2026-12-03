// 동네 빌라·오피스텔 전월세 시세(미리보기 골격, 2026-11-25 설계).
// 원천: 국토교통부 실거래가 API(공공데이터포털, 이용허락 '제한 없음')
//   - 연립다세대 전월세: RTMSDataSvcRHRent (데이터 번호·엔드포인트는 PC에서 확인 필요)
//   - 오피스텔 전월세:   RTMSDataSvcOffiRent (15126475, 동·호 비공개)
//   - 15126474는 '아파트' 전월세라 쓰지 않는다(아파트는 이 도구 범위 밖).
// 개인정보 원칙: 층·동·호와 계약일(일)은 읽지도 저장하지도 않는다. 동 통계(rent-stats.json)는 거래 K_MIN건 이상인 칸만 보여 준다.
//   2026-11-26 사용자 결정: 정부(kgeop 등)처럼 건물별 실거래(지번·건물명·계약 연월·금액·면적)는 공개한다 → rent-buildings.ts. 층은 절대 안 씀.
import { regionOfDeal } from './rent-lawd.ts';
import { jibunKey } from './juso-geo.ts';
import type { SidoSlug } from './regions.ts';

// 아파트(apt)는 2026-11-27 추가: 건물별 이력 + 동 통계의 byType.apt(빌라·오피스텔과 따로, 칸의 n에는 안 넣음)
// 원룸·다가구(house)는 2026-12-01 추가: 국토부 '단독/다가구 전월세'(15126472). 지번이 일부 가려져 공개되므로 건물별 이력은 만들지 않고
//   동 통계의 byType.house로만(아파트처럼 칸의 n에는 안 넣음). 면적은 이 자료에 전용면적 대신 '계약면적'(totalFloorAr)이 온다.
export type HouseType = 'villa' | 'officetel' | 'apt' | 'house';
export const HOUSE_LABEL: Record<HouseType, string> = { villa: '빌라(연립·다세대)', officetel: '오피스텔', apt: '아파트', house: '원룸·다가구(단독·다가구)' };
/** 동 칸의 n(페이지·색인 기준)에 넣지 않고 byType에만 따로 붙이는 유형 */
export const SIDE_TYPES: HouseType[] = ['apt', 'house'];

/** 정규화된 거래 1건(수집 중 메모리에만 존재. 저장하지 않음) */
export interface Deal {
  type: HouseType; code: string; dong: string; ym: string; // 계약년월 YYYY-MM
  deposit: number; monthly: number; area: number; // 만원, 만원, ㎡
  buildYear: number | null; renewal: 'new' | 'renew' | null; usedRight: boolean | null;
  /** 갱신 계약의 종전 계약 금액(2026-12-01, 갱신 인상률용). 신규·옛 캐시는 undefined/null */
  preDeposit?: number | null; preMonthly?: number | null;
  /** 건물별 이력용(2026-11-26). 지번은 jibunKey()로 정규화, 이름은 단지·건물명. 층은 받지 않는다 */
  jibun?: string | null; bname?: string;
}

/** 응답 필드 후보: 2024년 개편 영문 필드명(추정) → 옛 한글 필드명. --sample 실제 응답으로 확정한다. */
export const RENT_FIELD = {
  code: ['sggCd', '지역코드'], dong: ['umdNm', '법정동'],
  y: ['dealYear', '년', '계약년도'], m: ['dealMonth', '월'],
  deposit: ['deposit', '보증금액', '보증금'], monthly: ['monthlyRent', '월세금액', '월세'],
  area: ['excluUseAr', '전용면적', 'totalFloorAr', '계약면적'], buildYear: ['buildYear', '건축년도'],
  contractType: ['contractType', '계약구분'], usedRight: ['useRRRight', '갱신요구권사용'],
  // 종전 계약 금액(2026-12-01): 갱신 계약이 이전에 얼마였는지. 집계(갱신 인상률)에만 쓰고 건물 파일에 건별로 저장하지 않는다
  preDeposit: ['preDeposit', '종전계약보증금'], preMonthly: ['preMonthlyRent', '종전계약월세'],
  jibun: ['jibun', '지번'], bname: ['mhouseNm', 'offiNm', 'aptNm', '연립다세대', '단지', '단지명'],
} as const;
export const RENT_REQUIRED: (keyof typeof RENT_FIELD)[] = ['code', 'dong', 'y', 'm', 'deposit', 'monthly', 'area'];

const num = (v: unknown) => { const n = Number(String(v ?? '').replace(/[,\s]/g, '')); return Number.isFinite(n) ? n : NaN; };
const pick = (item: Record<string, unknown>, f: keyof typeof RENT_FIELD) => { for (const k of RENT_FIELD[f]) if (k in item) return item[k]; return undefined; };

/** 캐시에 남길 필드(2026-11-27): RENT_FIELD에 있는 것만. 층(floor)·계약일(dealDay)·계약기간 등은 캐시에도 쓰지 않는다
 *  (자동 갱신 캐시는 GitHub에 보관되므로 원본을 그대로 두지 않는다) */
const KEEP = new Set<string>(Object.values(RENT_FIELD).flat());
export const slimItem = (item: Record<string, unknown>) => Object.fromEntries(Object.entries(item).filter(([k]) => KEEP.has(k)));

export function missingFields(item: Record<string, unknown>) {
  return RENT_REQUIRED.filter((f) => pick(item, f) === undefined);
}

/** 같은 문자열(코드·동·연월)은 하나만 메모리에 둔다(수백만 건 수집 시 메모리 절약, 2026-11-27) */
const POOL = new Map<string, string>();
const intern = (s: string) => { const p = POOL.get(s); if (p !== undefined) return p; POOL.set(s, s); return s; };

/** API 항목 1건 → Deal. 금액·면적이 이상하면 null(보고서에 건수로 남김). */
export function normalizeDeal(item: Record<string, unknown>, type: HouseType, fallbackCode = ''): Deal | null {
  const code = String(pick(item, 'code') ?? fallbackCode).trim().slice(0, 5);
  const dong = String(pick(item, 'dong') ?? '').trim();
  const y = num(pick(item, 'y')), m = num(pick(item, 'm'));
  const deposit = num(pick(item, 'deposit')), monthly = num(pick(item, 'monthly')) || 0, area = num(pick(item, 'area'));
  if (!code || !dong || !(y > 2000) || !(m >= 1 && m <= 12) || !(deposit >= 0) || !(area > 0)) return null;
  if (deposit === 0 && monthly === 0) return null;
  const ct = String(pick(item, 'contractType') ?? '').trim();
  const ur = String(pick(item, 'usedRight') ?? '').trim();
  const by = num(pick(item, 'buildYear'));
  const pd = num(pick(item, 'preDeposit')), pm = num(pick(item, 'preMonthly'));
  const renewal = ct === '신규' ? 'new' : ct === '갱신' ? 'renew' : null;
  return {
    type, code: intern(code), dong: intern(dong), ym: intern(`${y}-${String(m).padStart(2, '0')}`), deposit, monthly, area,
    buildYear: by > 1900 ? by : null,
    renewal,
    // 갱신 계약만, 종전 보증금이 0보다 클 때만(빈칸·0은 '모름')
    preDeposit: renewal === 'renew' && pd > 0 ? pd : null, preMonthly: renewal === 'renew' && pd > 0 ? (pm > 0 ? pm : 0) : null,
    usedRight: ur === '사용' ? true : ur ? false : null,
    // 원룸·다가구는 지번이 일부 가려져 와서 건물을 특정하지 않는다(건물 이력·좌표 없음)
    jibun: type === 'house' ? null : jibunKey(pick(item, 'jibun')), bname: String(pick(item, 'bname') ?? '').trim().slice(0, 60),
  };
}

// ===== 집계 =====
/** 통계 한 칸을 보여 줄 최소 거래 수(소수 거래 비식별 + 중위값 안정성) */
export const K_MIN = 3;
/** 면적대(전용면적 ㎡). 빌라·오피스텔 실거래 분포에 맞춘 구간 */
export const AREA_BANDS = [
  { key: 'a20', label: '20㎡ 이하', max: 20 }, { key: 'a40', label: '20~40㎡', max: 40 },
  { key: 'a60', label: '40~60㎡', max: 60 }, { key: 'a85', label: '60~85㎡', max: 85 }, { key: 'over', label: '85㎡ 초과', max: Infinity },
] as const;
const bandOf = (a: number) => AREA_BANDS.find((b) => a <= b.max)!.key;

/** p10·p90은 2026-11-26 추가(이전 수집 파일에는 없음 → 화면은 p25·p75로 대체) */
export interface Dist { n: number; min: number; p10?: number; p25: number; median: number; p75: number; p90?: number; max: number }
export interface KindStats { jeonse: Dist | null; wolse: { n: number; deposit: Dist | null; monthly: Dist | null } | null }
export interface TypeStats extends KindStats {
  n: number; newCount: number; renewCount: number; usedRightCount: number;
  bands: { key: string; label: string; n: number; jeonseMedian: number | null; wolseDepositMedian: number | null; wolseMonthlyMedian: number | null; jq?: number[]; wq?: number[] }[];
  quarters: { q: string; n: number; jeonseMedian: number | null; wolseMonthlyMedian: number | null }[];
  buildYearMedian: number | null;
  /** 갱신 계약 인상률(2026-12-01). 종전 금액이 있는 갱신이 RENEW_MIN건 미만이면 없음 */
  renew?: RenewStats | null;
}
export interface RentArea {
  sido: SidoSlug; sigungu: string; sigunguName: string; dong: string | null; // dong null = 시·군·구 전체
  n: number; byType: Partial<Record<HouseType, TypeStats>>;
}
export interface RentStats { from: string; to: string; generatedAt: string; isMock: boolean; areas: RentArea[] }

const q = (s: number[], p: number) => { const i = (s.length - 1) * p; const lo = Math.floor(i), hi = Math.ceil(i); return Math.round(s[lo] + (s[hi] - s[lo]) * (i - lo)); };
export function dist(xs: number[]): Dist | null {
  if (xs.length < K_MIN) return null;
  const s = [...xs].sort((a, b) => a - b);
  return { n: s.length, min: s[0], p10: q(s, 0.1), p25: q(s, 0.25), median: q(s, 0.5), p75: q(s, 0.75), p90: q(s, 0.9), max: s.at(-1)! };
}
const med = (xs: number[]) => dist(xs)?.median ?? null;
const quarterOf = (ym: string) => `${ym.slice(0, 4)}-Q${Math.ceil(Number(ym.slice(5, 7)) / 3)}`;

/** 전세 = 월세 0원. 월세·준월세·준전세는 모두 '월세'로 묶는다(보증금 + 월세 각각 분포). */
export function typeStats(ds: Deal[]): TypeStats {
  const je = ds.filter((d) => d.monthly === 0), wo = ds.filter((d) => d.monthly > 0);
  const bands = AREA_BANDS.map((b) => {
    const xs = ds.filter((d) => bandOf(d.area) === b.key);
    const j = xs.filter((d) => d.monthly === 0), w = xs.filter((d) => d.monthly > 0);
    // '이 가격 위치'(2026-11-27 제미나이 합의: 같은 유형·같은 면적 구간으로만): 30건 이상인 구간만 [최저,P10,P25,중위,P75,P90,최고]
    const qs7 = (v: number[]) => { if (v.length < 30) return undefined; const s = [...v].sort((a, b) => a - b); return [s[0], q(s, 0.1), q(s, 0.25), q(s, 0.5), q(s, 0.75), q(s, 0.9), s.at(-1)!]; };
    return { key: b.key, label: b.label, n: xs.length, jeonseMedian: med(j.map((d) => d.deposit)), wolseDepositMedian: med(w.map((d) => d.deposit)), wolseMonthlyMedian: med(w.map((d) => d.monthly)), jq: qs7(j.map((d) => d.deposit)), wq: qs7(w.map((d) => d.monthly)) };
  }).filter((b) => b.n >= K_MIN);
  const qs = [...new Set(ds.map((d) => quarterOf(d.ym)))].sort();
  return {
    n: ds.length,
    jeonse: dist(je.map((d) => d.deposit)),
    wolse: wo.length >= K_MIN ? { n: wo.length, deposit: dist(wo.map((d) => d.deposit)), monthly: dist(wo.map((d) => d.monthly)) } : null,
    newCount: ds.filter((d) => d.renewal === 'new').length, renewCount: ds.filter((d) => d.renewal === 'renew').length,
    usedRightCount: ds.filter((d) => d.usedRight === true).length,
    bands,
    quarters: qs.map((qq) => { const xs = ds.filter((d) => quarterOf(d.ym) === qq); return { q: qq, n: xs.length, jeonseMedian: med(xs.filter((d) => d.monthly === 0).map((d) => d.deposit)), wolseMonthlyMedian: med(xs.filter((d) => d.monthly > 0).map((d) => d.monthly)) }; }),
    buildYearMedian: med(ds.map((d) => d.buildYear).filter((x): x is number => x !== null)),
    renew: renewStats(ds),
  };
}

// ===== 갱신 계약 인상률(2026-12-01, '대기업이 구조상 못 하는 것' 2번) =====
// 국토부 전월세 실거래에는 계약구분(신규/갱신)과 종전 계약 보증금·월세가 있다. 같은 집의 앞뒤 금액이라 '재계약하면 보통 얼마나 올랐나'를 사실로 보여 줄 수 있다.
// 판정 없이 숫자만(올랐다·그대로·내렸다 건수와 변화율 중위값). 5%는 계약갱신요구권 상한이라 기준으로 센다(법 조문 사실).
/** 동·시군구 칸: 종전 금액이 있는 갱신 RENEW_MIN건 이상일 때만 */
export const RENEW_MIN = 10;
/** 건물: 같은 건물 전세 갱신 RENEW_BLD_MIN건 이상일 때만 */
export const RENEW_BLD_MIN = 3;
export interface ChangeDist { n: number; p25: number; median: number; p75: number; same: number; down: number; over5: number }
export interface RenewStats {
  /** 전세 → 전세 갱신: 보증금 변화율(%) */
  jeonse: ChangeDist | null;
  /** 월세 → 월세 갱신 중 보증금이 그대로인 계약: 월세 변화율(%) */
  wolse: ChangeDist | null;
  /** 계약갱신요구권을 쓴 전세 갱신의 변화율 중위값 */
  usedRight: { n: number; median: number } | null;
  /** 견줄 거리: 같은 동·같은 유형 '새 전세 계약' 중위값이 2년 전 같은 면적대보다 몇 % 달라졌나(같은 집이 아님) */
  market2y?: { pct: number; n: number } | null;
}
const r1 = (x: number) => Math.round(x * 10) / 10;
/** 변화율(%) 소수 1자리. 종전 금액이 0이면 null */
export const changePct = (now: number, pre: number) => (pre > 0 ? r1(((now - pre) / pre) * 100) : null);
/** 단위 오류 같은 이상값은 뺀다(갱신 계약이 절반 아래로 내리거나 2.5배 넘게 오르는 건 입력 오류일 가능성이 큼) */
const PCT_OK = (x: number | null): x is number => x !== null && x >= -50 && x <= 150;
const qf = (s: number[], p: number) => { const i = (s.length - 1) * p; const lo = Math.floor(i), hi = Math.ceil(i); return r1(s[lo] + (s[hi] - s[lo]) * (i - lo)); };
export function changeDist(xs: number[], min = RENEW_MIN): ChangeDist | null {
  if (xs.length < min) return null;
  const s = [...xs].sort((a, b) => a - b);
  return { n: s.length, p25: qf(s, 0.25), median: qf(s, 0.5), p75: qf(s, 0.75), same: s.filter((x) => x === 0).length, down: s.filter((x) => x < 0).length, over5: s.filter((x) => x > 5).length };
}
/** 갱신 계약 → 변화율 목록(전세→전세 보증금, 보증금 그대로인 월세→월세 월세, 갱신요구권 쓴 전세) */
export function renewChanges(ds: Deal[]) {
  const j: number[] = [], w: number[] = [], ju: number[] = [];
  for (const d of ds) {
    if (d.renewal !== 'renew' || !d.preDeposit) continue;
    if (d.monthly === 0 && d.preMonthly === 0) {
      const x = changePct(d.deposit, d.preDeposit);
      if (PCT_OK(x)) { j.push(x); if (d.usedRight) ju.push(x); }
    } else if (d.monthly > 0 && (d.preMonthly ?? 0) > 0 && d.deposit === d.preDeposit) {
      const x = changePct(d.monthly, d.preMonthly!);
      if (PCT_OK(x)) w.push(x);
    }
  }
  return { j, w, ju };
}
export function renewStats(ds: Deal[], min = RENEW_MIN): RenewStats | null {
  const { j, w, ju } = renewChanges(ds);
  const out: RenewStats = { jeonse: changeDist(j, min), wolse: changeDist(w, min), usedRight: ju.length >= min ? { n: ju.length, median: changeDist(ju, min)!.median } : null };
  return out.jeonse || out.wolse ? out : null;
}
/** 새 전세 계약 중위값의 2년 변화: 면적대마다 최근·2년 전 각 RENEW_MIN건 이상인 칸만, 최근 건수로 가중 평균 */
export function market2y(recent: Deal[], old: Deal[]) {
  let s = 0, n = 0;
  const nj = (xs: Deal[], k: string) => xs.filter((d) => d.renewal === 'new' && d.monthly === 0 && bandOf(d.area) === k).map((d) => d.deposit);
  for (const b of AREA_BANDS) {
    const a = nj(recent, b.key), o = nj(old, b.key);
    if (a.length < RENEW_MIN || o.length < RENEW_MIN) continue;
    const x = changePct(med(a)!, med(o)!);
    if (x === null) continue;
    s += x * a.length; n += a.length;
  }
  return n ? { pct: r1(s / n), n } : null;
}

/** 이번 달(수집 시점, 한국 시간)은 신고가 덜 들어와 뺀다 */
export const currentYm = (now = new Date()) => { const k = new Date(now.getTime() + 9 * 3600_000); return `${k.getUTCFullYear()}-${String(k.getUTCMonth() + 1).padStart(2, '0')}`; };

/** 최근 months개월(데이터의 마지막 '완결된' 달 포함) 거래만 남긴다 */
export function lastMonths(all: Deal[], months = 12, now = new Date()) {
  const cur = currentYm(now);
  const ds = all.filter((d) => d.ym < cur);
  const to = ds.map((d) => d.ym).sort().at(-1) ?? '';
  if (!to) return { from: '', to: '', deals: [] as Deal[] };
  const [y, m] = to.split('-').map(Number);
  const start = new Date(Date.UTC(y, m - months, 1));
  const from = `${start.getUTCFullYear()}-${String(start.getUTCMonth() + 1).padStart(2, '0')}`;
  return { from, to, deals: ds.filter((d) => d.ym >= from && d.ym <= to) };
}

/** 거래 목록 → 시·군·구 + 법정동 단위 통계. 지역 판정이 안 되는 거래 수도 돌려준다. */
export function aggregate(all: Deal[], { months = 12, isMock = false, now = new Date() } = {}) {
  const { from, to, deals } = lastMonths(all, months, now);
  const groups = new Map<string, { area: Omit<RentArea, 'n' | 'byType'>; ds: Deal[] }>();
  let unknown = 0;
  const add = (k: string, area: Omit<RentArea, 'n' | 'byType'>, d: Deal) => { const g = groups.get(k) ?? { area, ds: [] }; g.ds.push(d); groups.set(k, g); };
  // 아파트(2026-11-27 제미나이 13:55 합의 '빌라·오피스텔 | 아파트'): 동 칸은 빌라·오피스텔 거래로 만들고(페이지·색인 기준 n도 빌라·오피스텔만),
  // 아파트 통계는 그 칸에 byType.apt로 붙인다. 아파트만 있는 동은 아직 칸을 만들지 않는다. 원룸·다가구(house, 2026-12-01)도 같은 방식
  for (const d of deals) {
    if (SIDE_TYPES.includes(d.type)) continue;
    const r = regionOfDeal(d.code, d.dong);
    if (!r) { unknown++; continue; }
    add(`${r.sido}/${r.sigungu}/`, { sido: r.sido, sigungu: r.sigungu, sigunguName: r.sigunguName, dong: null }, d);
    add(`${r.sido}/${r.sigungu}/${d.dong}`, { sido: r.sido, sigungu: r.sigungu, sigunguName: r.sigunguName, dong: d.dong }, d);
  }
  const side = new Map<string, Deal[]>(); // `${유형}|${시도}/${시군구}/${동}`
  for (const d of deals) {
    if (!SIDE_TYPES.includes(d.type)) continue;
    const r = regionOfDeal(d.code, d.dong);
    if (!r) continue;
    for (const k of [`${r.sido}/${r.sigungu}/`, `${r.sido}/${r.sigungu}/${d.dong}`]) { const kk = `${d.type}|${k}`; const xs = side.get(kk) ?? []; xs.push(d); side.set(kk, xs); }
  }
  // 2년 전 같은 12개월(새 전세 중위값 견줄 거리, 2026-12-01). 자료가 36개월 넘게 있어야 생긴다
  const shift = (ym: string, k: number) => { const t = Number(ym.slice(0, 4)) * 12 + Number(ym.slice(5, 7)) - 1 + k; return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`; };
  const old = new Map<string, Deal[]>(); // `${유형}|${시도}/${시군구}/${동}`
  if (from) {
    const of = shift(from, -24), ot = shift(to, -24);
    for (const d of all) {
      if (d.ym < of || d.ym > ot || d.renewal !== 'new' || d.monthly !== 0) continue;
      const r = regionOfDeal(d.code, d.dong);
      if (!r) continue;
      for (const k of [`${r.sido}/${r.sigungu}/`, `${r.sido}/${r.sigungu}/${d.dong}`]) { const kk = `${d.type}|${k}`; const xs = old.get(kk) ?? []; xs.push(d); old.set(kk, xs); }
    }
  }
  const withMarket = (t: HouseType, key: string, xs: Deal[]) => {
    const st = typeStats(xs);
    const o = old.get(`${t}|${key}`);
    if (st.renew && o) st.renew.market2y = market2y(xs, o);
    return st;
  };
  const areas: RentArea[] = [...groups.values()].map(({ area, ds }) => {
    const byType: RentArea['byType'] = {};
    const key = `${area.sido}/${area.sigungu}/${area.dong ?? ''}`;
    for (const t of ['villa', 'officetel'] as HouseType[]) { const xs = ds.filter((d) => d.type === t); if (xs.length) byType[t] = withMarket(t, key, xs); }
    for (const t of SIDE_TYPES) { const xs = side.get(`${t}|${key}`); if (xs?.length) byType[t] = withMarket(t, key, xs); }
    return { ...area, n: ds.length, byType };
  }).sort((a, b) => `${a.sido}/${a.sigungu}/${a.dong ?? ''}`.localeCompare(`${b.sido}/${b.sigungu}/${b.dong ?? ''}`, 'ko'));
  const stats: RentStats = { from, to, generatedAt: new Date().toISOString(), isMock, areas };
  return { stats, unknown };
}

// ===== 페이지 규칙(얇은 페이지 방지) =====
/**
 * 동 페이지: 최근 12개월 거래 PAGE_MIN건 이상이면 만든다(그 아래는 시·군·구 페이지의 동별 표 한 줄로만).
 * 색인: INDEX_MIN건 이상 + 시·군·구 거래의 MAX_SHARE 이하(시·군·구 페이지와 거의 같은 중복 방지).
 *   근거: 중위값은 표본 30건 안팎부터 분기마다 크게 흔들리지 않고, 면적대 2~3칸(칸당 K_MIN건)을 채울 수 있다.
 */
// 2026-11-26 실데이터(수도권 45만 건): 동 1,398곳 중 10건+ 1,028곳, 30건+ 808곳 → 색인 30건 유지(제미나이 합의 범위 20~30의 상한).
// MIN_DONGS_IN_SIGUNGU(2026-11-26 제미나이 합의): 10건+ 동이 4곳 미만인 시·군·구(예: 관악구 3곳)는 동 페이지가 시·군·구 페이지와 겹쳐서 동 페이지 색인 안 함.
// 범위 표시는 최저~최고 대신 P10~P90(극단값 1건이 범위를 좌우하지 않게), RANGE_MIN건 미만이면 범위 생략.
export const RENT_RULE = { PAGE_MIN: 10, INDEX_MIN: 30, MAX_SHARE: 0.9, SIGUNGU_INDEX_MIN: 30, MIN_DONGS_IN_SIGUNGU: 4, RANGE_MIN: 10 };
export const sigunguAreas = (s: RentStats) => s.areas.filter((a) => a.dong === null);
export const dongAreasOf = (s: RentStats, sido: string, sigungu: string) => s.areas.filter((a) => a.dong !== null && a.sido === sido && a.sigungu === sigungu);
/** 모든 유형을 합친 거래 수. a.n은 빌라·오피스텔만이라(처음 만든 기준), 아파트·원룸이 들어온 뒤로는 페이지·목록 기준에 이걸 쓴다
 *  (2026-12-01 정합성 점검: 기본 유형이 아파트인데 빌라·오피스텔 수로 잘라 광명 하안동(아파트 3,117건) 같은 동이 페이지 없이 '거래 적은 동'에 들어가 있었음) */
export const allN = (a: RentArea) => a.n + (a.byType.apt?.n ?? 0) + (a.byType.house?.n ?? 0);
export function dongPages(s: RentStats) { return s.areas.filter((a) => a.dong !== null && allN(a) >= RENT_RULE.PAGE_MIN); }
export function dongIndexable(s: RentStats, a: RentArea) {
  const sg = s.areas.find((x) => x.dong === null && x.sido === a.sido && x.sigungu === a.sigungu);
  const total = sg ? allN(sg) : allN(a);
  const pagesInSigungu = s.areas.filter((x) => x.dong !== null && x.sido === a.sido && x.sigungu === a.sigungu && allN(x) >= RENT_RULE.PAGE_MIN).length;
  return allN(a) >= RENT_RULE.INDEX_MIN && allN(a) / total <= RENT_RULE.MAX_SHARE && pagesInSigungu >= RENT_RULE.MIN_DONGS_IN_SIGUNGU;
}
export const sigunguIndexable = (a: RentArea) => allN(a) >= RENT_RULE.SIGUNGU_INDEX_MIN;
/** 사이트맵에서 뺄 경로: 페이지의 noindex 기준과 같다(색인 기준 미달 시·군·구, 동) */
export function rentNoindexPaths(s: RentStats) {
  const out = new Set<string>();
  for (const a of sigunguAreas(s)) if (!sigunguIndexable(a)) out.add(`/rent/${a.sido}/${a.sigungu}/`);
  for (const a of dongPages(s)) if (!dongIndexable(s, a)) out.add(`/rent/${a.sido}/${a.sigungu}/${encodeURIComponent(a.dong!)}/`);
  return out;
}

/** 중간 80% 구간(P10~P90) 문구. 거래가 적거나 옛 파일(p10 없음)이면 중간 50%(P25~P75)로 */
export function bandText(d: Dist | null, fmt: (v: number) => string) {
  if (!d || d.n < RENT_RULE.RANGE_MIN) return null;
  return d.p10 !== undefined && d.p90 !== undefined ? { label: '거래 80%가', text: `${fmt(d.p10)} ~ ${fmt(d.p90)}` } : { label: '거래 절반이', text: `${fmt(d.p25)} ~ ${fmt(d.p75)}` };
}

/** 만원 → "2억 3,000만 원" */
export function manwon(v: number | null | undefined) {
  if (v === null || v === undefined) return '-';
  const eok = Math.floor(v / 10000), rest = v % 10000;
  if (!eok) return `${rest.toLocaleString('ko-KR')}만 원`;
  return rest ? `${eok}억 ${rest.toLocaleString('ko-KR')}만 원` : `${eok}억 원`;
}

/** 아파트로 신고됐지만 가장 큰 집이 이 넓이(전용㎡)보다 작은 건물은 원룸(도시형생활주택)으로 본다(2026-12-03 사용자 결정, 버그 찾기 43번:
 *  수원 인계동 씨즈더원 13㎡처럼 4~9평 원룸 건물이 아파트 시세·핀을 끌어내렸다). 아파트 통계·건물 핀에서 빼고 원룸·다가구 동 통계로 옮긴다 */
export const APT_ROOM_MAX = 30;
export function aptRoomsToHouse(deals: Deal[]): number {
  const key = (d: Deal) => `${d.code}|${d.dong}|${d.jibun ?? ''}|${d.bname ?? ''}`;
  const big = new Map<string, number>();
  for (const d of deals) if (d.type === 'apt' && d.jibun) big.set(key(d), Math.max(big.get(key(d)) ?? 0, d.area));
  let n = 0;
  for (const d of deals) if (d.type === 'apt' && d.jibun && (big.get(key(d)) ?? 99) < APT_ROOM_MAX) { d.type = 'house'; d.jibun = null; n++; }
  return n;
}
