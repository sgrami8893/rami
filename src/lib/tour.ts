// 동네 둘러보기(2026-12-01): 동 페이지 카드 + 이름 아래 소개 한 줄. 자료는 scripts/fetch-tour.ts(매주 자동, tour-data.yml).
// 자료 파일이 아직 없으면(활용신청 전) 아무것도 보이지 않는다.
import { pickForDong, introLine, festDays, walkIntro, pickWalk, walkMin, normName, WALK_MAX, type TourRow, type WalkRow } from '../../scripts/lib/tour.ts';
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
export { festDays, WALK_MAX };
export type { TourRow, WalkRow };

// 걸어서 둘러보기: 0.01도 칸으로 나눠 가까운 칸만 본다(동 페이지 수천 장 빌드가 느려지지 않게)
const grid = new Map<string, TourRow[]>();
const cellOf = (lat: number, lng: number) => `${Math.floor(lat * 100)}|${Math.floor(lng * 100)}`;
for (const r of data?.rows ?? []) { const c = cellOf(r.lat, r.lng); grid.set(c, [...(grid.get(c) ?? []), r]); }
const meters = (a: [number, number], b: [number, number]) => { const k = Math.cos((a[0] * Math.PI) / 180); return Math.hypot(b[0] - a[0], (b[1] - a[1]) * k) * 111_320; };
/** 동 가운데(c = [위도, 경도])에서 걸어서 WALK_MAX분 안의 시장·공원·볼거리·(끝나지 않은)축제, 가까운 순. 같은 이름은 하나만 */
export function walkOf(c: [number, number] | null | undefined): WalkRow[] {
  if (!c) return [];
  const out: WalkRow[] = [], seen = new Set<string>();
  const la = Math.floor(c[0] * 100), ln = Math.floor(c[1] * 100);
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const r of grid.get(`${la + i}|${ln + j}`) ?? []) {
    if (r.k === 'fest' && (r.e ?? r.s ?? '') < today) continue;
    const min = walkMin(meters(c, [r.lat, r.lng]));
    if (min > WALK_MAX) continue;
    out.push({ ...r, min });
  }
  return out.sort((a, b) => a.min - b.min).filter((r) => { const k = normName(r.n); if (seen.has(k)) return false; seen.add(k); return true; });
}
/** 동 페이지 위쪽: 소개 한 줄 + 카드 + 지도 핀(걸어서). 근처에 아무것도 없으면 그 동 안 자료로(분 없이) */
export function walkView(code: string | null | undefined, c: [number, number] | null | undefined) {
  const list = walkOf(c);
  const own = tourOf(code);
  return { list, cards: list.length ? pickWalk(list) : own.cards, intro: walkIntro(list) ?? own.intro, walk: list.length > 0, hasTourApi: (list.length ? list : own.cards).some((r) => r.id.startsWith('t')) };
}
/** 축제(끝나지 않은 것, 시작 날짜 순). 화면에서 이번 달 것만 다시 거른다 */
export const FESTS = (data?.rows ?? []).filter((r) => r.k === 'fest' && (r.e ?? r.s ?? '') >= today).sort((a, b) => (a.s ?? '').localeCompare(b.s ?? ''));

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
