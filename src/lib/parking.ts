// /parking/ 빌드 데이터 접근.
// 실데이터 src/data/parking.json(국내 PC에서 npm run fetch-parking 으로 생성·커밋)이 있으면 그것을 쓰고,
// 없으면 PARKING_PREVIEW=1 빌드에서만 가짜 데이터(parking.mock.json)로 구조를 보여 준다.
// 배포 빌드에서 주차장 페이지가 생기는 조건: 실데이터가 있고 config.ts TOOLS의 parking이 'live'.
import mock from '../data/parking.mock.json';
import type { ParkingLot, DayHours, DayKey } from '../../scripts/lib/parking.ts';
import { freeHubIndexable, regionIndexable, lotIndexable, lotTwin, dedupeLots, withAmbiguousDays } from '../../scripts/lib/parking.ts';
import { SIDO, SIGUNGU, type SidoSlug } from '../../scripts/lib/regions.ts';
import { PARKING_PREVIEW, TOOLS } from '../config.ts';
import { calcFee } from '../../scripts/lib/parking-fee.ts';

export type { ParkingLot };
export { freeHubIndexable, regionIndexable, lotIndexable, lotTwin };
const real = Object.values(import.meta.glob('../data/parking.json', { eager: true, import: 'default' }))[0] as ParkingLot[] | undefined;
const LIVE = TOOLS.find((t) => t.slug === 'parking')?.status === 'live';
export const IS_MOCK = !real?.length;
// 원천 자료에 좌표가 없는 곳(마포구 등): PC에서 주소정보 DB로 찾은 건물 중심 좌표(npm run geo-kiosks → parking-geo.json)를 도로명주소로 붙인다(2026-12-01)
const pgeo = (Object.values(import.meta.glob('../data/parking-geo.json', { eager: true, import: 'default' }))[0] ?? {}) as Record<string, [number, number]>;
export const PARKING_GEO_N = Object.keys(pgeo).length;
const withGeo = (l: ParkingLot): ParkingLot => { const ll = l.lat === null ? pgeo[l.roadAddress || l.jibunAddress || ''] : undefined; return ll ? { ...l, lat: ll[0], lng: ll[1] } : l; };
// 관리번호만 다르고 이름·자리가 같은 중복(약 210쌍, 2026-12-03 버그 찾기 76번)은 하나만: 기준일이 새것, 같으면 칸이 더 채워진 것
const sameSpot = (ls: ParkingLot[]) => {
  const k = (l: ParkingLot) => (l.lat === null || l.lng === null ? `id:${l.id}` : `${l.name.replace(/\s/g, '')}|${l.lat.toFixed(5)}|${l.lng.toFixed(5)}`);
  const n = (l: ParkingLot) => Object.values(l).filter((v) => v !== null && v !== '').length;
  const best = new Map<string, ParkingLot>();
  for (const l of ls) { const o = best.get(k(l)); if (!o || (l.baseDate ?? '') > (o.baseDate ?? '') || ((l.baseDate ?? '') === (o.baseDate ?? '') && n(l) > n(o))) best.set(k(l), l); }
  return ls.filter((l) => best.get(k(l)) === l);
};
export const lots: ParkingLot[] = !IS_MOCK && (LIVE || PARKING_PREVIEW)
  ? sameSpot(dedupeLots(real!.map(withGeo)).lots).map(withAmbiguousDays)
  : PARKING_PREVIEW ? (mock as unknown as ParkingLot[]) : [];
const report = Object.values(import.meta.glob('../data/parking.report.json', { eager: true, import: 'default' }))[0] as { fetchedAt?: string } | undefined;
/** 수집일(한국 시간, YYYY-MM-DD). 기관별 데이터 기준일은 상세 페이지에 따로 표시. 출처 표기에 쓴다 */
export const PARKING_DATE = IS_MOCK || !report?.fetchedAt ? null : new Date(new Date(report.fetchedAt).getTime() + 9 * 3600e3).toISOString().slice(0, 10);
export const PARKING_BASE = '/parking/';
export const SIDOS: SidoSlug[] = (['seoul', 'gyeonggi', 'incheon'] as SidoSlug[]).filter((s) => lots.some((l) => l.sido === s));
export const sidoName = (s: SidoSlug) => SIDO[s].name;
export const sidoShort = (s: SidoSlug) => SIDO[s].aliases[0];
export const sigunguName = (s: SidoSlug, sg: string) => SIGUNGU[s].find((x) => x.slug === sg)?.name ?? sg;
export const parkingPath = (s?: SidoSlug, sg?: string) => `${PARKING_BASE}${s ? `${s}/` : ''}${sg ? `${sg}/` : ''}`;
export const lotPath = (l: Pick<ParkingLot, 'sido' | 'sigungu' | 'id'>) => `${PARKING_BASE}${l.sido}/${l.sigungu}/p/${encodeURIComponent(l.id)}/`;
export const freePath = (s: SidoSlug) => `${PARKING_BASE}${s}/free/`;
export const regionsOf = (s: SidoSlug) => {
  const by = new Map<string, ParkingLot[]>();
  lots.filter((l) => l.sido === s).forEach((l) => by.set(l.sigungu, [...(by.get(l.sigungu) ?? []), l]));
  return [...by].map(([sg, ls]) => ({ sigungu: sg, name: sigunguName(s, sg), lots: ls, free: ls.filter((l) => l.fee.type === 'free').length }))
    .sort((a, b) => a.name.localeCompare(b.name, 'ko'));
};
export const FEE_LABEL = { free: '무료', paid: '유료', mixed: '무료·유료 혼합', unknown: '요금 확인 필요' } as const;
// 2026-12-01 쉬운 말: 공공데이터 말(노상·노외·부설) 대신 보이는 모습으로
export const LOT_TYPE = { onStreet: '길가 주차', offStreet: '주차장 부지', attached: '건물 부설', unknown: '유형 미상' } as const;
export const hoursText = (h: DayHours, ambiguous = false) => (h === null ? '정보 없음' : h === '24h' ? (ambiguous ? '확인 필요' : '24시간') : `${h[0]}~${h[1]}`);
export const dayText = (l: ParkingLot, k: DayKey) => hoursText(l.hours[k], !!l.ambiguousDays?.includes(k));
export const won = (v: number | null) => (v === null ? '-' : `${v.toLocaleString('ko-KR')}원`);
export const toPoint = (l: ParkingLot) => ({
  id: l.id, name: l.name, lat: l.lat as number, lng: l.lng as number, href: lotPath(l), badge: FEE_LABEL[l.fee.type],
  meta: [`평일 ${dayText(l, 'weekday')}`, l.spaces !== null ? `${l.spaces}칸` : ''].filter(Boolean).join(' · '),
  addr: l.roadAddress || l.jibunAddress || undefined,
  // 핀 알약: 무료 / '1시간 N원' / 유료. 기본요금(300원/5분·600원/30분)은 곳마다 단위가 달라 견주기 어려워 1시간 값 하나로 맞춘다(개선 12·버그 79)
  tag: l.fee.type === 'free' ? '무료' : (() => { const r = calcFee(l, 60); return r.status === 'ok' ? `1시간 ${r.amount.toLocaleString('ko-KR')}원` : l.fee.type === 'paid' || l.fee.type === 'mixed' ? '유료' : '요금 확인'; })(),
  tone: l.fee.type,
  // 머물 시간별 요금(30분·1시간·2시간·3시간·종일=10시간, 2026-12-07 시안 C): 지도 칩 줄 '머물 시간'을 고르면 핀 글자가 이 값으로 바뀐다. 계산 못 하면 null
  fees: l.fee.type === 'free' ? undefined : [30, 60, 120, 180, 600].map((m) => { const r = calcFee(l, m); return r.status === 'ok' ? r.amount : null; }),
});
/** 세 요일 묶음(평일·토·공휴일)이 모두 24시간으로 확인된 곳('확인 필요'로 바꾼 00:00~00:00은 제외) */
export const is24hLot = (l: ParkingLot) => (['weekday', 'sat', 'holiday'] as const).every((k) => l.hours[k] === '24h' && !l.ambiguousDays?.includes(k));

/** 지도 위 지역 칩(RegionChips) 표: 고르면 그 지역 주차장 페이지로 이동(2026-11-26 '주차장도 전월세 지도와 같은 구성') */
import { parkingDongs as _pd } from '../../scripts/lib/parking.ts';
let _dongMemo: ReturnType<typeof _pd> | null = null;
export function parkingNav(sido: SidoSlug, sg?: string | null, dong?: string | null) {
  _dongMemo ??= _pd(lots);
  const n = (x: number) => `${x.toLocaleString('ko-KR')}곳`;
  return {
    cur: { sido, sgg: sg ?? null, dong: dong ?? null },
    label: { sido: sidoShort(sido), sgg: sg ? sigunguName(sido, sg) : null, dong: dong ?? null },
    sidos: SIDOS.map((s) => ({ value: s, label: sidoShort(s), href: parkingPath(s) })),
    sggs: [{ value: '', label: `${sidoShort(sido)} 전체`, href: parkingPath(sido) }, ...regionsOf(sido).map((r) => ({ value: r.sigungu, label: r.name, meta: n(r.lots.length), href: parkingPath(sido, r.sigungu) }))],
    dongs: sg ? [{ value: '', label: `${sigunguName(sido, sg)} 전체`, href: parkingPath(sido, sg) }, ..._dongMemo.filter((d) => d.sido === sido && d.sigungu === sg).sort((a, b) => a.dong.localeCompare(b.dong, 'ko'))
      .map((d) => ({ value: d.dong, label: d.dong, meta: n(d.lots.length), href: `${parkingPath(sido, sg)}${encodeURIComponent(d.dong)}/` }))] : [],
  };
}
export type ParkingNav = ReturnType<typeof parkingNav>;
/** 지도 위 조건 토글(목록의 [data-filter] 버튼과 같은 키) */
export const PARKING_MAP_FILTERS = [{ key: 'free', label: '무료만' }, { key: 'open', label: '지금 운영' }, { key: '24h', label: '24시간' }];
