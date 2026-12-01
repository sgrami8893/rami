// 동네 둘러보기(2026-12-01): 동 페이지 카드 + 이름 아래 소개 한 줄. 자료는 scripts/fetch-tour.ts(매주 자동, tour-data.yml).
// 자료 파일이 아직 없으면(활용신청 전) 아무것도 보이지 않는다.
import { pickForDong, introLine, festDays, type TourRow } from '../../scripts/lib/tour.ts';
const files = import.meta.glob<{ default: { at?: string; rows: TourRow[] } }>('../data/life/tour.json', { eager: true });
const data = files['../data/life/tour.json']?.default ?? null;
const byDong = new Map<string, TourRow[]>();
for (const r of data?.rows ?? []) byDong.set(r.d, [...(byDong.get(r.d) ?? []), r]);
export const TOUR_AT = data?.at ?? null;
/** 빌드하는 날(한국 시각). 축제는 화면에서 끝난 날을 한 번 더 걸러 낸다 */
const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
export function tourOf(code: string | null | undefined) {
  const rows = code ? byDong.get(code) ?? [] : [];
  return { cards: pickForDong(rows, today), intro: introLine(rows), hasTourApi: rows.some((r) => r.id.startsWith('t')) };
}
export { festDays };
export type { TourRow };

/** 동 페이지 바닥 '자료 출처'에 붙일 것(그 동에 보이는 종류만). 이용허락: 전통시장·도시공원·문화축제 표준데이터 모두 '저작자표시'(2026-12-01 사용자 확인) */
const PORTAL = (q: string) => `https://www.data.go.kr/tcs/dss/selectDataSetList.do?keyword=${encodeURIComponent(q)}`;
export function tourSources(cards: TourRow[]) {
  if (!cards.length) return [];
  const has = (k: string) => cards.some((r) => r.k === k);
  const date = TOUR_AT ?? '미상';
  return [
    has('market') && { name: '전국전통시장표준데이터(공공데이터포털, 이용허락 저작자표시)', url: PORTAL('전국전통시장표준데이터'), label: '수집일', date },
    has('park') && { name: '전국도시공원정보표준데이터(공공데이터포털, 이용허락 저작자표시)', url: 'https://www.data.go.kr/data/15012890/standard.do', label: '수집일', date },
    cards.some((r) => r.k === 'fest' && r.id.startsWith('f')) && { name: '전국문화축제표준데이터(공공데이터포털, 이용허락 저작자표시)', url: 'https://www.data.go.kr/data/15013104/standard.do', label: '수집일', date },
    cards.some((r) => r.id.startsWith('t')) && { name: '한국관광공사 국문 관광정보 서비스(TourAPI), 사진 공공누리 제1유형', url: 'https://www.data.go.kr/data/15101578/openapi.do', label: '수집일', date },
  ].filter(Boolean) as { name: string; url: string; label: string; date: string }[];
}
