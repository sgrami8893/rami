// 지금 신청할 수 있는 무료 프로그램(2026-12-03): 서울 동의 '오늘 우리 동네'에 구 단위로. 자료 scripts/fetch-programs.ts(매주, programs-data.yml).
// 파일이 없거나 그 구에 없으면 줄이 사라진다. 마감 지난 줄은 브라우저에서 한 번 더 거른다(kok-dong.ts).
import type { ProgRow } from '../../scripts/lib/programs.ts';
const files = import.meta.glob<{ default: { at?: string; gu: Record<string, ProgRow[]> } }>('../data/life/programs.json', { eager: true });
const data = files['../data/life/programs.json']?.default ?? null;
export const PROG_AT = data?.at ?? null;
export const PROG_SOURCE = '서울시 공공서비스예약(서울 열린데이터광장)';
/** 서울 구 이름(예: '마포구') → 줄. 서울 밖이면 빈 배열 */
export const progsOf = (sido: string, gu: string | undefined): ProgRow[] => (sido === 'seoul' && gu ? data?.gu[gu] ?? [] : []);
