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
