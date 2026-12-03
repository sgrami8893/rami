// 동마다 새로 올라온 전월세 계약(2026-12-03). 원본 src/data/rent-new.json은 매일 05:07 rent-new.yml이 만든다(scripts/lib/rent-new.ts).
import type { NewFile, NewRow } from '../../scripts/lib/rent-new.ts';
export type { NewRow };
const files = import.meta.glob<NewFile>('../data/rent-new.json', { eager: true, import: 'default' });
const file: NewFile | undefined = Object.values(files)[0];
export const NEW_TYPE = ['빌라', '오피스텔', '아파트', '원룸·다가구'] as const;
/** 이 동의 새 계약 줄(올라온 날 최근 순). 없으면 빈 배열 */
export const newDealsOf = (sido: string, sigungu: string, dong: string): NewRow[] => file?.d?.[`${sido}/${sigungu}/${dong}`] ?? [];
