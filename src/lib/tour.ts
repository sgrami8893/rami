// 동네 둘러보기(2026-12-01): 동 페이지 카드 + 이름 아래 소개 한 줄. 자료는 scripts/fetch-tour.ts(매주 자동, tour-data.yml).
// 자료 파일이 아직 없으면(활용신청 전) 아무것도 보이지 않는다.
import { nearest, clipNear, unflat, type StreamRow, type LL } from '../../scripts/lib/streams.ts';
import { pickForDong, introLine, festDays, walkIntro, pickWalk, walkMin, normName, tidyRow, WALK_MAX, type TourRow, type WalkRow } from '../../scripts/lib/tour.ts';
const files = import.meta.glob<{ default: { at?: string; rows: TourRow[] } }>('../data/life/tour.json', { eager: true });
const raw = files['../data/life/tour.json']?.default ?? null;
// 2026-12-01 사용자 '차 있는 사람 많아, 시장은 그냥 빼자'(젊은 1인·신혼부부 세입자): 전통시장은 화면 어디에도 쓰지 않는다
// 2026-12-03 사용자 '축제는 우리 방향에 안 맞는 듯'(1년에 며칠뿐, 2년 살 집 고르기·동네 홍보 둘 다 약함): 축제도 쓰지 않는다
const data = raw && { ...raw, rows: raw.rows.filter((r) => r.k !== 'market' && r.k !== 'fest').map(tidyRow) };
/** 둘러보기 카드·핀·소개 한 줄에 쓸 것(2026-12-03 사용자 '살고 싶은 동네 홍보', '관광지 없으면 아쉽지 않나'): 사는 사람이 매일 누리는 곳 —
 *  공원·천, 걸어서 갈 곳(언덕·길·숲·광장·둘레길·궁 등), 도서관·미술관·박물관. 기념관·관청·묘역·종교시설 같은 곳은 뺀다(동 위 그림에는 그대로 쓴다) */
const nm0 = (n: string) => n.replace(/\s*[\[(][^\])]*[\])]\s*/g, '').trim();
const WALK_SPOT = /(공원|숲|산|천|강|호수|저수지|길|거리|광장|수목원|유원지|둘레길|언덕|동산|정원|궁|성곽|성|마을|한옥마을|전망대|섬|코스|계곡|습지|원|정)$/;
const CULTURE = /(도서관|미술관|박물관|문학관|갤러리|아트센터|문화센터|문화회관|문화원|아트홀|공연장|극장)/;
const NOT_DAILY = /(묘|추모|납골|봉안|장례|기념관|기념탑|기념비|구청|시청|군청|청사|사무소|교회|성당|사찰|사당|절|암$|사$|본부|빌딩|타워$|리조트|병원|학원)/;
export const daily = (r: TourRow) => r.k === 'park' || r.k === 'water' || (r.k === 'sight' && !NOT_DAILY.test(nm0(r.n)) && (WALK_SPOT.test(nm0(r.n)) || CULTURE.test(nm0(r.n))));
const byDong = new Map<string, TourRow[]>();
for (const r of data?.rows ?? []) byDong.set(r.d, [...(byDong.get(r.d) ?? []), r]);
export const TOUR_AT = data?.at ?? null;
/** 빌드하는 날(한국 시각). 축제는 화면에서 끝난 날을 한 번 더 걸러 낸다 */
const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
export function tourOf(code: string | null | undefined) {
  const rows = code ? byDong.get(code) ?? [] : [];
  const d = rows.filter(daily);
  return { cards: pickForDong(d, today), intro: introLine(d), hasTourApi: d.some((r) => r.id.startsWith('t')), all: pickForDong(rows, today) };
}
export { festDays, WALK_MAX };
export type { TourRow, WalkRow };

// 걸어서 둘러보기: 0.01도 칸으로 나눠 가까운 칸만 본다(동 페이지 수천 장 빌드가 느려지지 않게)
const grid = new Map<string, TourRow[]>();
const cellOf = (lat: number, lng: number) => `${Math.floor(lat * 100)}|${Math.floor(lng * 100)}`;
for (const r of data?.rows ?? []) { const c = cellOf(r.lat, r.lng); grid.set(c, [...(grid.get(c) ?? []), r]); }
const meters = (a: [number, number], b: [number, number]) => { const k = Math.cos((a[0] * Math.PI) / 180); return Math.hypot(b[0] - a[0], (b[1] - a[1]) * k) * 111_320; };
/** 동 가운데(c = [위도, 경도])에서 걸어서 WALK_MAX분 안의 시장·공원·볼거리·(끝나지 않은)축제·천, 가까운 순. 같은 이름은 하나만 */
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
  for (const { row: _, ...r } of streamsNear(c)) out.push(r);
  return out.sort((a, b) => a.min - b.min).filter((r) => { const k = normName(r.n); if (seen.has(k)) return false; seen.add(k); return true; });
}
// 천 물길(2026-12-01 사용자 '천 같은 것도 은근 좋은 생활권, 러닝하기도 좋고'): scripts/fetch-streams.ts(매달, OpenStreetMap). 파일이 없으면 없는 대로
const sFiles = import.meta.glob<{ default: { at?: string; rows: StreamRow[] } }>('../data/life/streams.json', { eager: true });
const streams = sFiles['../data/life/streams.json']?.default ?? null;
export const STREAM_AT = streams?.at ?? null;
const sGrid = new Map<string, Set<StreamRow>>();
for (const r of streams?.rows ?? []) for (const f of r.w) for (const [a, b] of unflat(f)) { const c = cellOf(a, b); (sGrid.get(c) ?? sGrid.set(c, new Set()).get(c)!).add(r); }
/** 동 가운데에서 걸어서 WALK_MAX분 안의 천(물길마다 가장 가까운 천변 점), 가까운 순 */
export function streamsNear(c: [number, number] | null | undefined): (WalkRow & { row: StreamRow })[] {
  if (!c) return [];
  const la = Math.floor(c[0] * 100), ln = Math.floor(c[1] * 100), cand = new Set<StreamRow>();
  for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (const r of sGrid.get(`${la + i}|${ln + j}`) ?? []) cand.add(r);
  const out: (WalkRow & { row: StreamRow })[] = [], seen = new Set<string>();
  for (const r of cand) {
    const s = nearest(c, r), min = walkMin(s.d);
    if (min > WALK_MAX) continue;
    out.push({ k: 'water', id: r.id, n: r.n, sub: '', lat: Math.round(s.q[0] * 1e5) / 1e5, lng: Math.round(s.q[1] * 1e5) / 1e5, d: '', min, row: r });
  }
  return out.sort((a, b) => a.min - b.min).filter((r) => (seen.has(r.n) ? false : (seen.add(r.n), true)));
}
/** 지도에 그릴 천 선(동 가운데에서 1.6km 안 부분만) */
export const streamLines = (c: LL, rows: { row: StreamRow }[]) => rows.flatMap((r) => clipNear(c, r.row, 1600));

/** 동 페이지 위쪽: 소개 한 줄 + 카드 + 지도 핀(걸어서). 근처에 아무것도 없으면 그 동 안 자료로(분 없이) */
export function walkView(code: string | null | undefined, c: [number, number] | null | undefined) {
  const near = streamsNear(c);
  const all = walkOf(c);
  const list = all.filter(daily);
  const own = tourOf(code);
  // art: 동 위 그림(DongArt)은 시장·볼거리 지붕까지 그대로 그린다(2026-12-03 '동네 얼굴' 유지)
  return { list, art: all.length ? all : own.all, cards: list.length ? pickWalk(list) : own.cards, intro: walkIntro(list) ?? own.intro, walk: list.length > 0, lines: c && near.length ? streamLines(c, near.slice(0, 2)) : [], hasTourApi: (list.length ? list : own.cards).some((r) => r.id.startsWith('t')) };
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
    has('water') && { name: '천 물길: OpenStreetMap(© OpenStreetMap 기여자, ODbL)', url: 'https://www.openstreetmap.org/copyright', label: '수집일', date: STREAM_AT ?? '미상' },
    cards.some((r) => r.id.startsWith('t')) && { name: '한국관광공사 국문 관광정보 서비스(TourAPI), 사진 공공누리 제1유형', url: 'https://www.data.go.kr/data/15101578/openapi.do', label: '수집일', date },
  ].filter(Boolean) as { name: string; url: string; label: string; date: string }[];
}
