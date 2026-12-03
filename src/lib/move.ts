// 이사 동네 묶음(2026-11-30 사용자 '다해볼까'): 동네 한 장(동 화면 아래 '이사할 때 함께 보기') · 동네 비교(/rent/compare/) · 이사 준비(/rent/move/).
// 동은 법정동 코드 8자리(시·군·구 5 + 읍·면·동 3, 경계 파일 properties.c)로 가리킨다 → 공유 주소가 짧고 한글이 깨지지 않는다.
// 표시 원칙: 사실 숫자만 나란히. '더 싸요·좋아요'·순위·추천 없음. 층 없음. 로그인·서버 저장 없음(담은 동은 이 브라우저 localStorage만).
import { DONG_PAGES, stats, allN, rentPath, sidoShort, periodText, type RentArea } from './rent.ts';
import { fileOf } from './rent-geo.ts';
import { trendOf } from './rent-trend.ts';
import { buildingRows } from './rent-buildings.ts';
import { lots as parkingLots, parkingPath, regionsOf as parkingRegionsOf } from './parking.ts';
import { parkingDongs } from '../../scripts/lib/parking.ts';
import { kiosks, regionsIn, regionPath } from './data.ts';
import type { SidoSlug } from '../../scripts/lib/regions.ts';

type Geo = { features: { properties: { k: string; c: string; l: [number, number] } }[] };
const emdFiles = import.meta.glob<Geo>('../data/geo/emd/*.json', { eager: true, import: 'default' });
/** '시도__시군구' → 동 이름 → 법정동 코드 */
const codes = new Map<string, Map<string, { c: string; l: [number, number] }>>();
for (const [p, g] of Object.entries(emdFiles)) {
  const m = new Map<string, { c: string; l: [number, number] }>();
  for (const f of g.features) if (f.properties.k && f.properties.c) m.set(f.properties.k, { c: f.properties.c, l: f.properties.l });
  codes.set(p.split('/').pop()!.replace(/\.json$/, ''), m);
}
export const dongCode = (sido: string, sigungu: string, dong: string) => codes.get(fileOf(sido, sigungu))?.get(dong)?.c ?? null;
/** 동 숫자를 재는 자리. 보통은 동 칸 가운데(이름표 자리, 경계 파일 l).
 *  큰 동(2026-12-03 사용자 '둘 다 방안대로', 신림동이 서울대 한가운데서 재지던 버그): 전월세 거래 건물이 LIVE_MIN곳 이상이고
 *  그 집들 가운데(위도·경도 각각 가운데값)가 동 칸 가운데와 LIVE_KM 넘게 떨어지면 '집들 가운데'에서 잰다(약 180곳).
 *  약국·막차·오르막·출퇴근·옆 동네·첫 화면 두드러진 점이 모두 이 한 자리를 쓴다. 사용자 위치 아님 */
export const LIVE_MIN = 10, LIVE_KM = 1;
let homesBy: Map<string, Map<string, [number, number][]>> | null = null;
const homesOf = (file: string, dong: string) => {
  homesBy ??= new Map();
  let m = homesBy.get(file);
  if (!m) { m = new Map(); for (const r of buildingRows(file)?.rows ?? []) { if (!r[6] || !r[7]) continue; const a = m.get(r[1]) ?? []; a.push([r[6], r[7]]); m.set(r[1], a); } homesBy.set(file, m); }
  return m.get(dong) ?? [];
};
const midOf = (v: number[]) => { const a = [...v].sort((x, y) => x - y); return a[a.length >> 1]; };
/** file(시도__시군구)·동 이름·동 칸 가운데 → 재는 자리 */
export function liveCenter(file: string, dong: string, l: [number, number] | null): [number, number] | null {
  if (!l) return l;
  const h = homesOf(file, dong);
  if (h.length < LIVE_MIN) return l;
  const m: [number, number] = [midOf(h.map((x) => x[0])), midOf(h.map((x) => x[1]))];
  const d = Math.hypot(m[0] - l[0], (m[1] - l[1]) * Math.cos((l[0] * Math.PI) / 180)) * 111;
  return d > LIVE_KM ? [Math.round(m[0] * 1e5) / 1e5, Math.round(m[1] * 1e5) / 1e5] : l;
}
export const dongCenter = (sido: string, sigungu: string, dong: string) => liveCenter(fileOf(sido, sigungu), dong, codes.get(fileOf(sido, sigungu))?.get(dong)?.l ?? null);

/** 이 동의 공영주차장(동 페이지가 있으면 그 주소, 없으면 시·군·구) */
const pDongs = parkingDongs(parkingLots);
export function parkingOf(sido: SidoSlug, sigungu: string, dong: string) {
  const list = parkingLots.filter((l) => l.sido === sido && l.sigungu === sigungu && l.dong === dong);
  const hasDongPage = pDongs.some((x) => x.sido === sido && x.sigungu === sigungu && x.dong === dong);
  const sgOk = parkingRegionsOf(sido).some((r) => r.sigungu === sigungu);
  // 동 페이지가 없으면 시·군·구 목록의 그 동 묶음(#동이름)으로 — 시 전체 59곳에서 다시 찾지 않게(버그 80, 약국 '보기'와 같게)
  return { lots: list, href: hasDongPage ? `${parkingPath(sido, sigungu)}${dong}/` : sgOk ? `${parkingPath(sido, sigungu)}${list.length ? `#${encodeURIComponent(dong)}` : ''}` : null };
}
/** 이 동 주소의 무인민원발급기(동 이름이 같은 곳). 목록 주소는 시·군·구 */
export function kiosksOf(sido: SidoSlug, sigungu: string, dong: string) {
  const list = kiosks.filter((k) => k.sido === sido && k.sigungu === sigungu && k.dong === dong);
  return { list, href: regionsIn(sido).some((r) => r.sigungu === sigungu) ? regionPath(sido, sigungu) : null };
}

const med = (a: RentArea, t: 'villa' | 'officetel' | 'apt' | 'house') => {
  const x = a.byType[t];
  return [x?.jeonse?.median ?? null, x?.jeonse?.n ?? 0, x?.wolse?.deposit?.median ?? null, x?.wolse?.monthly?.median ?? null, x?.wolse?.n ?? 0] as const;
};

/** 비교용 작은 색인(/geo/rent/compare.json). 동 페이지가 있는 동만.
 *  행 = [코드, 동, 시·도 짧은 이름, 시·군·구 이름, 동 주소, 유형 4종(빌라·오피스텔·아파트·원룸) × [전세 중위, 전세 건수, 월세 보증금 중위, 월세 중위, 월세 건수], 1년 변화 6칸(v j·w, o j·w, a j·w),
 *        [주차장 수, 면 수, 주차장 주소], [발급기 수, 24시간 수, 발급기 주소], 동 칸 가운데 [위도, 경도]] */
export function compareIndex() {
  const rows = [];
  // 동 페이지가 없는 동(거래 10건 미만·아파트만 있는 동)도 넣는다: 지도에서 눌렀는데 안 담기던 원인(2026-12-01 사용자 '안 눌리는 동네도 간혹')
  const pages = new Set(DONG_PAGES.map((a) => `${a.sido}|${a.sigungu}|${a.dong}`));
  for (const a of stats.areas) {
    if (a.dong === null || !allN(a)) continue;
    const c = dongCode(a.sido, a.sigungu, a.dong!);
    if (!c) continue;
    const y = trendOf(a.sido, a.sigungu, a.dong)?.yoy;
    const p = parkingOf(a.sido as SidoSlug, a.sigungu, a.dong!), k = kiosksOf(a.sido as SidoSlug, a.sigungu, a.dong!);
    rows.push([c, a.dong!, sidoShort(a.sido as SidoSlug), a.sigunguName, pages.has(`${a.sido}|${a.sigungu}|${a.dong}`) ? rentPath(a.sido, a.sigungu, a.dong) : rentPath(a.sido, a.sigungu),
      [med(a, 'villa'), med(a, 'officetel'), med(a, 'apt'), med(a, 'house')], // 원룸·다가구는 2026-12-01(뒤에 붙임)
      (['v', 'o', 'a', 'h'] as const).flatMap((t) => [y?.[t]?.j ?? null, y?.[t]?.w ?? null]), // 원룸·다가구는 수집 때 계산한 흐름 파일
      [p.lots.length, p.lots.reduce((s, l) => s + (l.spaces ?? 0), 0), p.href],
      [k.list.length, k.list.filter((x) => x.is24h).length, k.href],
      dongCenter(a.sido, a.sigungu, a.dong!)]);
  }
  return { period: periodText(), d: rows };
}
