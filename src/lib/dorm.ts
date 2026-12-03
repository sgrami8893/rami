// 대학 기숙사 수용 현황(2026-12-03, 한국사학진흥재단 15161344, scripts/fetch-dorm.ts 매달 7일). 사실 숫자만, 좋다·나쁘다 없음.
import type { Uni } from './uni-list.ts';
const files = import.meta.glob<{ default: { year: number; at: string; rows: [string, string, number, number, number, number, number][] } }>('../data/dorm.json', { eager: true });
const data = files['../data/dorm.json']?.default ?? null;
export const DORM_YEAR = data?.year ?? null;
export const DORM_AT = data?.at ?? null;
export type Dorm = { students: number; beds: number; rate: number; applicants: number; comp: number };
export function dormOf(u: Uni): Dorm | null {
  if (!data || !u.dorm) return null;
  const r = data.rows.find((x) => x[0] === u.dorm![0] && x[1].startsWith(u.dorm![1]));
  if (!r || !r[2] || !r[3]) return null;
  return { students: r[2], beds: r[3], rate: r[4], applicants: r[5], comp: r[6] };
}
/** 수용률 % → '열 명 중 두 명꼴'(반올림, 1 아래는 '열 명 중 한 명이 안 돼요') */
export function inTen(rate: number): string {
  const n = Math.round(rate / 10);
  const k = ['', '한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉', '열'];
  return n < 1 ? '열 명 중 한 명이 안 돼요' : n >= 10 ? '모두 들어갈 만큼 자리가 있어요' : `열 명 중 ${k[n]} 명꼴`;
}
