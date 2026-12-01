// 매매 실거래(2026-11-30, 세입자용 '매매가·전세가율'). 별도 매매 지도는 만들지 않고, 전월세 건물·동 화면 옆에 사실 숫자로만 붙인다.
// 원천: 국토교통부 매매 실거래가 API(공공데이터포털, 이용허락 '제한 없음')
//   - 연립다세대 매매 15126467(주소 끝 2: RTMSDataSvcRHTrade2, 2026-12-01 확인) · 오피스텔 매매 15126464 · 아파트 매매 15126469
// 개인정보 원칙(전월세와 같음): 층·동·호, 계약일(일), 매수·매도자 구분, 중개사 소재지는 읽지도 저장하지도 않는다.
//   해제(취소)된 거래는 뺀다. 위험·안전 판정 없음.
// 파일: src/data/sale-buildings/{sido}.json  [시군구 slug, 법정동, 지번, 유형(0 빌라·1 오피스텔·2 아파트), 면적들]
//   면적 하나 = [전용면적㎡(소수 1자리), 월 순번, 매매가(만원), 월 순번, 매매가, …]  (월 순번 = from부터 센 달 수)
import { regionOfDeal } from './rent-lawd.ts';
import { jibunKey } from './juso-geo.ts';
import { lastMonths, type HouseType as RentType } from './rent.ts';
/** 매매는 건물을 특정하는 세 유형만(원룸·다가구 제외) */
export type HouseType = Exclude<RentType, 'house'>;
import { monthIndex, BUILDING_MONTHS } from './rent-buildings.ts';
import type { SidoSlug } from './regions.ts';

export const SALE_API: Record<HouseType, string> = {
  villa: 'https://apis.data.go.kr/1613000/RTMSDataSvcRHTrade2/getRTMSDataSvcRHTrade2',
  officetel: 'https://apis.data.go.kr/1613000/RTMSDataSvcOffiTrade/getRTMSDataSvcOffiTrade',
  apt: 'https://apis.data.go.kr/1613000/RTMSDataSvcAptTrade/getRTMSDataSvcAptTrade',
};

/** 응답 필드 후보(2024 개편 영문 → 옛 한글). --sample 실제 응답으로 확인한다 */
export const SALE_FIELD = {
  code: ['sggCd', '지역코드'], dong: ['umdNm', '법정동'],
  y: ['dealYear', '년'], m: ['dealMonth', '월'],
  price: ['dealAmount', '거래금액'], area: ['excluUseAr', '전용면적'], buildYear: ['buildYear', '건축년도'],
  jibun: ['jibun', '지번'], bname: ['mhouseNm', 'offiNm', 'aptNm', '연립다세대', '단지', '아파트'],
  cancel: ['cdealType', '해제여부'],
} as const;
export const SALE_REQUIRED: (keyof typeof SALE_FIELD)[] = ['code', 'dong', 'y', 'm', 'price', 'area'];

const KEEP = new Set<string>(Object.values(SALE_FIELD).flat());
/** 캐시에 남길 필드만(층·계약일·매수매도자·중개사 정보 없음) */
export const slimSale = (item: Record<string, unknown>) => Object.fromEntries(Object.entries(item).filter(([k]) => KEEP.has(k)));

const num = (v: unknown) => { const n = Number(String(v ?? '').replace(/[,\s]/g, '')); return Number.isFinite(n) ? n : NaN; };
const pick = (item: Record<string, unknown>, f: keyof typeof SALE_FIELD) => { for (const k of SALE_FIELD[f]) if (k in item) return item[k]; return undefined; };
export const missingSaleFields = (item: Record<string, unknown>) => SALE_REQUIRED.filter((f) => pick(item, f) === undefined);

export interface Sale { type: HouseType; code: string; dong: string; ym: string; price: number; area: number; jibun: string | null; bname: string }

/** API 항목 1건 → Sale. 해제된 거래·이상한 값은 null, 'cancel'이면 따로 센다 */
export function normalizeSale(item: Record<string, unknown>, type: HouseType, fallbackCode = ''): Sale | 'cancel' | null {
  const cancel = String(pick(item, 'cancel') ?? '').trim();
  if (cancel === 'O' || cancel === '해제') return 'cancel';
  const code = String(pick(item, 'code') ?? fallbackCode).trim().slice(0, 5);
  const dong = String(pick(item, 'dong') ?? '').trim();
  const y = num(pick(item, 'y')), m = num(pick(item, 'm')), price = num(pick(item, 'price')), area = num(pick(item, 'area'));
  if (!code || !dong || !(y > 2000) || !(m >= 1 && m <= 12) || !(price > 0) || !(area > 0)) return null;
  return { type, code, dong, ym: `${y}-${String(m).padStart(2, '0')}`, price, area, jibun: jibunKey(pick(item, 'jibun')), bname: String(pick(item, 'bname') ?? '').trim().slice(0, 60) };
}

export type SaleRow = [string, string, string, 0 | 1 | 2, number[][]];
export interface SaleFile { v: 1; sido: SidoSlug; from: string; to: string; generatedAt: string; isMock: boolean; b: SaleRow[] }
const T = { villa: 0, officetel: 1, apt: 2 } as const;

/** 매매 거래 → 시·도별 건물 파일. 건물 열쇠는 전월세 건물과 같다(시군구·법정동·지번·유형) → 화면에서 지번으로 붙는다 */
export function buildSales(all: Sale[], { months = BUILDING_MONTHS, isMock = false, now = new Date() } = {}) {
  // lastMonths는 Deal을 받지만 ym만 쓴다
  const { from, to, deals } = lastMonths(all as never[], months, now) as unknown as { from: string; to: string; deals: Sale[] };
  const groups = new Map<string, { sido: SidoSlug; slug: string; ds: Sale[] }>();
  let noJibun = 0, unknown = 0;
  for (const d of deals) {
    if (!d.jibun) { noJibun++; continue; }
    const r = regionOfDeal(d.code, d.dong);
    if (!r) { unknown++; continue; }
    const k = `${r.sido}/${r.sigungu}/${d.dong}/${d.jibun}/${d.type}`;
    const g = groups.get(k) ?? { sido: r.sido, slug: r.sigungu, ds: [] };
    g.ds.push(d); groups.set(k, g);
  }
  const files = new Map<SidoSlug, SaleFile>();
  for (const { sido, slug, ds } of groups.values()) {
    const units = new Map<number, Sale[]>();
    for (const d of ds) { const a = Math.round(d.area * 10) / 10; const u = units.get(a); if (u) u.push(d); else units.set(a, [d]); }
    const u = [...units.entries()].sort((a, b) => a[0] - b[0]).map(([a, xs]) => [a, ...xs.sort((x, y) => x.ym.localeCompare(y.ym) || x.price - y.price).flatMap((x) => [monthIndex(from, x.ym), x.price])]);
    const f = files.get(sido) ?? { v: 1 as const, sido, from, to, generatedAt: new Date().toISOString(), isMock, b: [] };
    f.b.push([slug, ds[0].dong, ds[0].jibun!, T[ds[0].type], u]);
    files.set(sido, f);
  }
  for (const f of files.values()) f.b.sort((a, b) => `${a[0]}/${a[1]}/${a[2]}`.localeCompare(`${b[0]}/${b[1]}/${b[2]}`, 'ko'));
  return { from, to, files: [...files.values()], buildings: groups.size, deals: deals.length - noJibun - unknown, noJibun, unknown };
}
