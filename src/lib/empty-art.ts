// 빈 화면·오류 화면 그림(콕 라인, 48 격자). 동네콕콕이 직접 그린 자체 저작물.
// 규칙: 선 2.2·둥근 끝, 그릇은 왼쪽 아래만 각진 '모서리 콕', 유칼립투스 방점(class="kd") 하나만.
// 2026-12-01 '빈 화면·오류 화면' 시안 B안(옅은 판 위 선 그림).
export const EMPTY_ART = {
  /** 404: 모서리 콕 핀 몸통 안 물음표, 물음표 점이 방점 */
  lost: '<path d="M9 35V16a8 8 0 0 1 8-8h14a8 8 0 0 1 8 8v11a8 8 0 0 1-8 8Z"/><path d="M19.6 16.6a4.4 4.4 0 0 1 8.6 1.2c0 3-4.2 3.4-4.2 6.2"/><circle class="kd" cx="24" cy="29" r="2.1"/><path d="M6 41h10" opacity=".45"/>',
  /** 찾기 결과 없음: 돋보기 렌즈 안이 비어 있고 방점은 렌즈 밖 */
  search: '<circle cx="20" cy="21" r="11"/><path d="M28.2 29.2 37 38"/><circle cx="20" cy="21" r="4.6" stroke-dasharray="1.6 3" opacity=".55"/><circle class="kd" cx="38.5" cy="10" r="2.4"/>',
  /** 조건에 맞는 결과 없음: 조절 막대, 꺼 볼 손잡이가 방점 */
  filter: '<path d="M7 13h8M22 13h19M7 24h21M35 24h6M7 35h4M18 35h23"/><circle cx="18.5" cy="13" r="3.4"/><circle class="kd" cx="31.5" cy="24" r="3.6"/><circle cx="14.5" cy="35" r="3.4"/>',
  /** 불러오기 실패: 접힌 지도의 가운데 조각이 안 옴 */
  fail: '<path d="M5 38V13l12-5v25Z"/><path d="M31 13l12-5v25l-12 5Z"/><path d="M17 8l14 5v25l-14-5" stroke-dasharray="0.5 4" opacity=".55"/><circle class="kd" cx="37" cy="20.5" r="2.3"/>',
  /** 자료·거래 없음: 모서리 콕 카드 안 빈 막대 */
  nodata: '<path d="M7 40V14a7 7 0 0 1 7-7h20a7 7 0 0 1 7 7v19a7 7 0 0 1-7 7Z"/><path d="M15 31v-4M22 31v-9M29 31v-6" stroke-dasharray="0.5 3.2"/><path d="M13 31.5h18" opacity=".55"/><circle class="kd" cx="34" cy="31.5" r="2"/>',
} as const;
export type EmptyArt = keyof typeof EMPTY_ART;
export const artSvg = (a: EmptyArt, size: number) =>
  `<svg viewBox="0 0 48 48" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${EMPTY_ART[a]}</svg>`;
