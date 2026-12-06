// 공공임대 지도 자료(2026-12-04, scripts/fetch-pubrent.ts → src/data/pubrent.json). 파일이 없으면(활용신청 전) 개발 화면에서만 견본을 쓰고,
// 실제 빌드에선 '공공임대' 칩을 숨긴다.
import sample from '../../scripts/fixtures/pubrent.sample.json';
export type PubUnit = [number, number, number]; // [전용㎡, 보증금 만원, 월세 만원]
/** [id|유형, 단지 이름, 공급 유형, 공급 기관, 세대 수, 위도, 경도, 도로명주소, 준공 해, 넓이별 금액, 공고 id] */
export type PubRow = [string, string, string, string, number, number, number, string, string, PubUnit[], string];
/** [공고 id, 공고 이름, 공급 기관, 공급 유형, 접수 시작 YYYYMMDD, 접수 끝, 링크, 시·도, 시·군·구] */
export type PubNotice = [string, string, string, string, string, string, string, string, string];
export type PubFile = { at: string; sample?: boolean; h: PubRow[]; n: PubNotice[]; buy: Record<string, number>; need?: string[] };
const real = Object.values(import.meta.glob<PubFile>('../data/pubrent.json', { eager: true, import: 'default' }))[0];
export const PUB: PubFile | null = real ?? (import.meta.env.DEV ? (sample as unknown as PubFile) : null);
export const HAS_PUB = !!PUB && PUB.h.length > 0;
/** 지금 접수 중이거나 곧 받는 공고 수(빌드 날 기준, 날마다 새벽 배포). 집값 판 한 줄(RentPubLine)에 쓴다 */
export const pubOpen = () => { const t = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10).replace(/-/g, ''); return PUB ? PUB.n.filter((x) => !x[5] || x[5] >= t) : []; };
