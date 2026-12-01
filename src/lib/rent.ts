// /rent/ 빌드 데이터 접근. 실데이터 rent-stats.json(PC에서 npm run fetch-rent), 미리보기에서 없으면 가짜 통계.
import mock from '../data/rent-stats.mock.json';
// 실데이터(npm run fetch-rent 결과)가 있으면 그것을, 없으면 가짜 데이터를 쓴다(파일이 없어도 빌드되게 glob)
const real = Object.values(import.meta.glob('../data/rent-stats.json', { eager: true, import: 'default' }))[0] as RentStats | undefined;
import { RENT_PREVIEW, DATA_SOURCES, TOOLS, MAP } from '../config.ts';
import { SIDO, SIGUNGU, type SidoSlug } from '../../scripts/lib/regions.ts';
import { sigunguAreas, dongAreasOf, dongPages, dongIndexable, sigunguIndexable, RENT_RULE, manwon, allN, type RentStats, type RentArea } from '../../scripts/lib/rent.ts';

export type { RentArea };
export { dongIndexable, sigunguIndexable, RENT_RULE };
export const IS_MOCK = !real;
const EMPTY: RentStats = { from: '', to: '', generatedAt: '', isMock: true, areas: [] };
// 배포 빌드: TOOLS의 rent가 'live'이고 실데이터가 있을 때만 페이지를 만든다(가짜 데이터는 미리보기에서만)
const LIVE = TOOLS.find((t) => t.slug === 'rent')?.status === 'live';
export const stats: RentStats = RENT_PREVIEW ? (real ?? (mock as unknown as RentStats)) : LIVE && real ? real : EMPTY;
export const HAS_PAGES = stats.areas.length > 0;
/** 전월세 지도(단계구분도)를 켤 수 있는지: 배경지도 설정 + 전월세 페이지가 있을 때. 페이지는 이때만 'map' 슬롯을 채운다(빈 2단 방지) */
export const RENT_MAP = MAP.enabled && HAS_PAGES;
export const RENT_BASE = '/rent/';
export const SIDOS: SidoSlug[] = (['seoul', 'gyeonggi', 'incheon'] as SidoSlug[]).filter((s) => stats.areas.some((a) => a.sido === s));
export const sidoName = (s: SidoSlug) => SIDO[s].name;
export const sidoShort = (s: SidoSlug) => SIDO[s].aliases[0];
export const sigunguOf = (s: SidoSlug) => sigunguAreas(stats).filter((a) => a.sido === s).sort((a, b) => a.sigunguName.localeCompare(b.sigunguName, 'ko'));
export const dongsOf = (s: string, sg: string) => dongAreasOf(stats, s, sg).sort((a, b) => b.n - a.n);
export const DONG_PAGES = dongPages(stats);
export const hasDongPage = (a: RentArea) => DONG_PAGES.includes(a);
export const rentPath = (s?: string, sg?: string, dong?: string | null) => `${RENT_BASE}${s ? `${s}/` : ''}${sg ? `${sg}/` : ''}${dong ? `${encodeURIComponent(dong)}/` : ''}`;
export const subGuText = (s: SidoSlug, sg: string) => { const x = SIGUNGU[s].find((y) => y.slug === sg); return x?.subGu?.length ? `(${x.subGu.join('·')})` : ''; };
/** "2025년 11월~2026년 10월" */
export const periodText = () => { const f = (ym: string) => `${ym.slice(0, 4)}년 ${Number(ym.slice(5, 7))}월`; return stats.from ? `${f(stats.from)}~${f(stats.to)}` : ''; };
/** 푸터 출처(국토부 실거래가 2종 + 계약 기간) */
/** 원룸·다가구(단독·다가구 전월세) 자료가 있는지(2026-12-01). 없으면 '원룸' 버튼·문구를 숨긴다(활용신청 승인 전) */
export const HAS_HOUSE = stats.areas.some((a) => a.byType.house);
/** 제목·설명에 쓰는 유형 나열 */
/** 원룸·다가구를 유형(버튼·지도·예산 찾기)으로 보여 줄지. 2026-12-01 사용자: 건물별로 못 보고 평균이 거칠어 동 화면 참고 한 줄로만(RentHouseLine). 자료 수집·갱신은 그대로 */
export const HOUSE_TYPE_UI = false;
export const HAS_HOUSE_UI = HAS_HOUSE && HOUSE_TYPE_UI;
export const KINDS = HAS_HOUSE_UI ? '아파트·빌라·오피스텔·원룸' : '아파트·빌라·오피스텔';
export const RENT_SOURCES = ([...(['rentVilla', 'rentOffi', 'rentApt'] as const), ...(HAS_HOUSE ? (['rentHouse'] as const) : [])] as const).map((k) => ({ ...DATA_SOURCES[k], label: '계약 기간', date: periodText() }));

/** 검색 결과 설명문: 거래 건수 + 빌라 전세 중위값(없으면 오피스텔) + 계산기 안내. 판단 표현 없이 사실만 */
/** 아파트까지 합친 실거래 건수(a.n은 빌라·오피스텔만, 아파트는 byType.apt). 페이지 규칙과 같은 함수 */
export { allN };
/** 공유 미리보기용 핵심 숫자(2026-12-01 '카톡 공유에 핵심 숫자'): 빌라 → 오피스텔 → 아파트 순으로 거래가 있는 유형의 보통 전세(가운데값). 사실만, 판단 없음 */
export function rentShare(place: string, a: RentArea) {
  const L = { villa: '빌라', officetel: '오피스텔', apt: '아파트' } as const;
  const k = (['villa', 'officetel', 'apt'] as const).find((t) => a.byType[t]?.jeonse?.median);
  const t = k ? a.byType[k]! : undefined;
  const head = k ? `${place} ${L[k]} 보통 전세 ${manwon(t!.jeonse!.median)}` : null;
  const w = (['villa', 'officetel', 'apt'] as const).map((x) => a.byType[x]?.wolse).find((x) => x?.deposit && x.monthly);
  const desc = [`최근 12개월 실제 계약 ${allN(a).toLocaleString('ko-KR')}건의 가운데값이에요.`, w ? `월세는 보증금 ${manwon(w.deposit!.median)}에 월 ${manwon(w.monthly!.median)}.` : '', '건물마다 3년 거래 이력도 봐요.'].filter(Boolean).join(' ');
  return { title: head, desc };
}

export function rentDescription(place: string, a: RentArea) {
  const v = a.byType.villa, o = a.byType.officetel;
  const facts: string[] = [];
  if (v?.jeonse) facts.push(`빌라 전세 중위값 ${manwon(v.jeonse.median)}`);
  else if (o?.jeonse) facts.push(`오피스텔 전세 중위값 ${manwon(o.jeonse.median)}`);
  const w = (v?.wolse?.monthly ? v : o)?.wolse;
  if (w?.deposit && w.monthly) facts.push(`월세는 보증금 ${manwon(w.deposit.median)}에 월 ${manwon(w.monthly.median)}이 중간값`);
  const head = `${place} ${KINDS} 전월세 실거래 ${allN(a).toLocaleString('ko-KR')}건(${periodText()}). 빌라·오피스텔도 건물마다 가격을 보여 줘요.`;
  // 검색 결과에서 잘리지 않게 160자 안으로: 사실 문장을 넣을 수 있을 만큼만 넣고, 남으면 계산기 안내
  let out = head;
  for (const f of facts) if ((out + ` ${f}.`).length <= 160) out += ` ${f}.`;
  if ((out + ' 전환·중개보수 계산기도 있어요.').length <= 160) out += ' 전환·중개보수 계산기도 있어요.';
  return out;
}
