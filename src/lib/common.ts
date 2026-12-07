// 어디나 있는 것(흔한 종류) 기준 한 곳(전체 점검 C-9, 2026-12-04 사용자 '헬스장 가까운 게 좋은 건가? 다 있는 거 아닌가?',
// 2026-12-07 사용자 전체 점검 결정 3번 추천대로: 첫 화면 이름표뿐 아니라 '알고 보면'·하루 카드·담은 동네 나란히·동네 찾기 설명에서도 뺀다).
// 수도권 사람(사람 300명 넘는 동, 사는 사람 수로 무게) 75% 넘게가 걸어서 10분 안이면 '흔함' = 동네끼리 차이가 안 나는 정보.
// 계산은 동 가운데에서 종류마다 가장 가까운 곳(shops.ts shopsNear). 확인: node scripts/check/spread.mjs, scripts/test/common-kinds.test.ts
export const COMMON_SHARE = 0.75, COMMON_MIN = 10, COMMON_POP = 300;

/** 마지막으로 잰 흔한 종류(2026-12-07 spread.mjs: 카페 97%·편의점 96%·마트 84%·헬스장 83%). spread.mjs가 다시 재서 다르면 실패 → 이 줄을 고친다 */
export const COMMON_NOW: Record<string, string> = { cafe: '카페', conv: '편의점', mart: '마트', gym: '헬스장' };

/** [걸어서 분 | null(15분 안 없음), 사람 수] 목록 → 흔한가 */
export function isCommon(pairs: [number | null, number][]): boolean {
  const base = pairs.filter(([, p]) => p >= COMMON_POP), T = base.reduce((a, [, p]) => a + p, 0);
  if (!T) return false;
  return base.reduce((a, [m, p]) => a + (m != null && m <= COMMON_MIN ? p : 0), 0) / T >= COMMON_SHARE;
}
