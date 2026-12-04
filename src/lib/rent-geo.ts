// 전월세 지도(단계구분도) 데이터: 단순화한 법정동 경계(src/data/geo, scripts/geo/build-boundaries.py) + 전월세 통계를
// 빌드 때 합쳐 정적 JSON(/geo/rent/*.json)으로 낸다. 통계를 새로 올리면 빌드만 다시 하면 된다(경계는 그대로).
// 경계 출처: 도로명주소 기반 법정동 경계(행정안전부 주소정보, /about/#licenses). 좌표는 소수 5자리(약 1m)로 줄였다.
// 표시 원칙: 사실 숫자(중위값·건수)만. 위험·안전 판정 없음. b = 건물별 이력이 있는 건물 수(이력은 /geo/rent-b/, rent-buildings.ts).
import { stats, rentPath, hasDongPage, sidoShort, periodText, RENT_RULE, type RentArea } from './rent.ts';
import { buildingCount } from './rent-buildings.ts';
import { trendOf } from './rent-trend.ts';
import { saleMeds } from './sale.ts';
import type { SidoSlug } from '../../scripts/lib/regions.ts';

type Geo = { type: 'FeatureCollection'; features: { type: 'Feature'; properties: Record<string, unknown>; geometry: unknown }[] };
const emdFiles = import.meta.glob<Geo>('../data/geo/emd/*.json', { import: 'default' });
const sggFile = import.meta.glob<Geo>('../data/geo/sgg.json', { import: 'default' });

/** 색칠 지표 9종: [빌라 전세, 빌라 월세(월), 빌라 월세 보증금, 오피스텔 …, 아파트 …] 중위값(만원). 아파트는 2026-11-27 추가(뒤에 붙여 앞 6칸 순서는 그대로) */
// 원룸·다가구(h)는 2026-12-01 추가(뒤에 붙여 앞 9칸 순서는 그대로)
export const METRICS = ['vj', 'vw', 'vd', 'oj', 'ow', 'od', 'aj', 'aw', 'ad', 'hj', 'hw', 'hd'] as const;
const metrics = (a: RentArea | undefined) => {
  const v = a?.byType.villa, o = a?.byType.officetel, p = a?.byType.apt, h = a?.byType.house;
  return [v, o, p, h].flatMap((t) => [t?.jeonse?.median, t?.wolse?.monthly?.median, t?.wolse?.deposit?.median]).map((x) => x ?? null);
};
/** 칸 색·숫자를 보여 줄지 판단하는 거래 수: 빌라·오피스텔은 칸의 n, 아파트·원룸은 그 유형 거래 수(지표 번호 i로) */
const nOf = (a: RentArea, i: number) => (i >= 9 ? a.byType.house?.n ?? 0 : i >= 6 ? a.byType.apt?.n ?? 0 : a.n);
/** 원룸·다가구 크기별 값(2026-12-01 '이게 끝임?' → 확대하면 동 알약이 크기별 카드로 펼쳐짐).
 *  [평 글자, 건수, 전세 중위, 월세 보증금 중위, 월세 중위] × 원룸(20㎡↓)·1.5~투룸(20~40㎡)·그 이상(40~60㎡). 칸 K_MIN건 이상만 */
const HB = [['a20', '6평 이하'], ['a40', '6~12평'], ['a60', '12~18평']] as const;
const houseBands = (a: RentArea | undefined) => {
  const bs = a?.byType.house?.bands;
  if (!bs?.length) return undefined;
  const out = HB.flatMap(([k, lb]) => { const b = bs.find((x) => x.key === k); return b ? [[lb, b.n, b.jeonseMedian, b.wolseDepositMedian, b.wolseMonthlyMedian] as const] : []; });
  return out.length ? out : undefined;
};
/** 지도 '재계약' 보기(2026-12-04 사용자 시안 2 '시세/재계약'): [빌라 전세, 빌라 월세, 오피스텔 …, 아파트 …, 원룸 …] 같은 집 앞뒤 금액 오른 폭 가운데 값(%).
 *  동 화면 '재계약 맨 위 한 줄'과 같은 자료(byType.renew), 10건 안 되면 null(숫자 없이 '재계약 적음') */
export const RENEW_MIN = 10;
const renews = (a: RentArea | undefined) => (['villa', 'officetel', 'apt', 'house'] as const).flatMap((t) => {
  const r = a?.byType[t]?.renew;
  return [r?.jeonse, r?.wolse].map((x) => (x && x.n >= RENEW_MIN ? x.median : null));
});
/** 거래 적음(회색): 동 페이지 색인 기준과 같은 최근 12개월 INDEX_MIN건 미만 */
export const LOW_N = RENT_RULE.INDEX_MIN;
export const fileOf = (sido: string, slug: string) => `${sido}__${slug}`;
/** 지도 '1년 변화' 보기(2026-11-30): [빌라 전세, 빌라 월세, 오피스텔 …, 아파트 …] 최근 12개월 중위 vs 그 전 12개월(%). 건물 이력에서 계산(rent-trend.ts) */
const changes = (sido: string, slug: string, dong: string | null) => {
  const y = trendOf(sido, slug, dong)?.yoy;
  // 원룸·다가구(h)는 수집 때 계산한 흐름 파일에서(rent-trend.ts)
  return (['v', 'o', 'a', 'h'] as const).flatMap((t) => [y?.[t]?.j ?? null, y?.[t]?.w ?? null]);
};

/** 색 구간 경계 5개(6단계): 색칠되는 동(거래 LOW_N건 이상)의 분위수. 전세 1,000만·월세 5만 단위로 반올림 */
function breaks(i: number) {
  const xs = stats.areas.filter((a) => a.dong !== null && nOf(a, i) >= LOW_N).map((a) => metrics(a)[i]).filter((x): x is number => x !== null).sort((a, b) => a - b);
  if (xs.length < 6) return [];
  const step = METRICS[i].endsWith('w') ? 5 : 1000;
  const out: number[] = [];
  for (const p of [1, 2, 3, 4, 5]) {
    const v = Math.round(xs[Math.floor((xs.length - 1) * p / 6)] / step) * step;
    if (v > (out.at(-1) ?? 0)) out.push(v);
  }
  return out;
}

/** 목록 줄 색 칸(지도와 같은 색): BREAKS[지표]로 6단계 */
export const BREAKS: Record<string, number[]> = Object.fromEntries(METRICS.map((k, i) => [k, breaks(i)]));
export const MAP_COLORS = ['#FDF0C4', '#FBCB7A', '#F59A4F', '#E4634A', '#B23A5C', '#6B1F58'];
export const colorOf = (key: string, v: number | null) => { if (v === null) return '#DDE1E6'; const b = BREAKS[key] ?? []; let i = 0; while (i < b.length && v >= b[i]) i++; return MAP_COLORS[Math.min(i, 5)]; };

export async function sggCollection() {
  const load = Object.values(sggFile)[0];
  if (!load) return null;
  const geo = await load();
  const features = geo.features.map((f) => {
    const { sido, slug, l } = f.properties as { sido: SidoSlug; slug: string; l: number[] };
    const a = stats.areas.find((x) => x.dong === null && x.sido === sido && x.sigungu === slug);
    return { ...f, properties: { f: fileOf(sido, slug), nm: a?.sigunguName ?? slug, sd: sidoShort(sido), l, n: a?.n ?? 0, na: a?.byType.apt?.n ?? 0, nh: a?.byType.house?.n ?? 0, h: a ? rentPath(sido, slug) : null, m: metrics(a), ch: changes(sido, slug, null), rn: renews(a), sl: saleMeds(sido, slug, null), b: buildingCount(fileOf(sido, slug)) } };
  });
  return { type: 'FeatureCollection', period: periodText(), low: LOW_N, breaks: Object.fromEntries(METRICS.map((k, i) => [k, breaks(i)])), features };
}

export const emdFileNames = () => Object.keys(emdFiles).map((p) => p.split('/').pop()!.replace(/\.json$/, ''));

export async function emdCollection(file: string) {
  const load = emdFiles[`../data/geo/emd/${file}.json`];
  if (!load) return null;
  const geo = await load();
  const [sido, slug] = file.split('__');
  const features = geo.features.map((f) => {
    const { k, c, l } = f.properties as { k: string; c: string; l: number[] };
    const a = stats.areas.find((x) => x.dong === k && x.sido === sido && x.sigungu === slug);
    return { ...f, properties: { k, c, l, n: a?.n ?? 0, na: a?.byType.apt?.n ?? 0, nh: a?.byType.house?.n ?? 0, h: a && hasDongPage(a) ? rentPath(sido, slug, k) : null, m: metrics(a), ch: changes(sido, slug, k), rn: renews(a), sl: saleMeds(sido, slug, k), b: buildingCount(file, k), hb: houseBands(a) } };
  });
  return { type: 'FeatureCollection', features };
}

/** '내 예산으로 갈 수 있는 동네'(rent-budget-core.ts) 목록용: 전체 동의 [파일, 동, 건수, 중위값 6종, 동 페이지] + 시·군·구 이름.
 *  경계 없이 숫자만이라 작다(약 1,400행). 판정은 브라우저에서 예산과 비교만 한다 */
export function dongIndex() {
  const sgg: Record<string, [string, string, string | null]> = {};
  const d: [string, string, number, ReturnType<typeof metrics>, string | null, number][] = [];
  for (const a of stats.areas) {
    const f = fileOf(a.sido, a.sigungu);
    if (a.dong === null) { sgg[f] = [sidoShort(a.sido), a.sigunguName, rentPath(a.sido, a.sigungu)]; continue; }
    d.push([f, a.dong, a.n, metrics(a), hasDongPage(a) ? rentPath(a.sido, a.sigungu, a.dong) : null, a.byType.house?.n ?? 0]);
  }
  return { low: LOW_N, sgg, d };
}
