// 건물 정보(건축물대장 표제부, 2026-12-01): scripts/fetch-bld.ts가 매일 나눠 받아 src/data/bld-reg/{sido}.json에 쌓는다.
// 지번 키 '{시군구 slug}|{동}|{지번}' → [사용승인 YYYYMM, 주용도, 구조, 세대수, 가구수, 호수, 승강기, 주차대수|null, 주건축물 동 수, 연면적㎡].
// 층수·내진·위반 같은 항목은 받지도 저장하지도 않는다(사실 값만, 판정 없음).
import { DATA_SOURCES } from '../config.ts';
type Reg = [string, string, string, number, number, number, number, number | null, number, number];
type RegFile = { sido: string; updated: string; r: Record<string, Reg> };
const files = Object.values(import.meta.glob<RegFile>('../data/bld-reg/*.json', { eager: true, import: 'default' }));
const bySido = new Map(files.map((f) => [f.sido, f]));
export const BLD_REG_UPDATED = files.map((f) => f.updated).sort().pop() ?? '';
/** 출처 표기(동 화면 아래 '자료 출처', 2026-12-01 법적 점검) */
export const BLD_SOURCES = BLD_REG_UPDATED ? [{ ...DATA_SOURCES.bldReg, label: '수집일', date: BLD_REG_UPDATED }] : [];
/** file = '{sido}__{slug}' */
export const regOf = (file: string, dong: string, jibun: string): Reg | 0 => {
  const [sido, slug] = file.split('__');
  return bySido.get(sido)?.r[`${slug}|${dong}|${jibun}`] ?? 0;
};
