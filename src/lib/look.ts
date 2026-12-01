// 아이덴티티 비교 미리보기(2026-12-01): 주소에 ?look=d 를 붙이면 D '모던한 동네' 색으로, ?look=b 면 B '골목 종이'로 돌아가요.
// 고른 톤은 이 브라우저(localStorage)에만 남아요. 톤이 정해지면 이 파일과 BaseLayout의 바꾸기 스크립트를 지울 것.
// 열쇠 = 지금(B) 색, 값 = D 색. CSS(<style>)·요소 속성(style·fill·stroke)·지도 캔버스 색(lc) 모두 이 표 하나로 바꾼다.
export const LOOK_D: Record<string, string> = {
  // 바탕·면
  '#FFFDF8': '#FFFFFF', '#F6F2EA': '#F6F6F4', '#EFE9DD': '#EFEFEC', '#ECE6DA': '#ECECE8', '#E4DED2': '#E6E6E2',
  '#E2DACB': '#E3E3DF', '#D2C8B6': '#D3D3CE', '#C9BFAE': '#C6C7C2', '#CFC5B2': '#CFCFCA', '#A99F8E': '#A3A6A9',
  // 글자
  '#2A2722': '#1B1C1F', '#3E3A33': '#33363B', '#5C564B': '#55595F', '#685F53': '#5E6269', '#6E675B': '#62666D',
  '#8C8476': '#8E9299', '#857C6D': '#7D8188', '#514B42': '#44474D',
  // 강조: 이끼 → 콕 코랄(글자로 써도 흰 바탕 5.6:1)
  '#3F4A2B': '#B83E1C', '#55613A': '#D9542C', '#2A321C': '#8F2F14', '#EEF0E6': '#FDF0EA', '#DDE3CF': '#F9DCCD', '#D7DCC8': '#FFE6DC',
  '#D9663A': '#F2683A',
  // 의미 색
  '#3D6B2F': '#23794A', '#E6EDDC': '#E4F3EA', '#D6E2C8': '#CDEBD9', '#3A6A5C': '#2A6E73', '#9A4A1F': '#A9471B',
  '#F8EBDD': '#FFF1E8', '#F1DAC2': '#FBDCC8', '#FBF3E8': '#FFF6F0',
  // 지도 칸 색(모래 → 코랄 브라운)
  '#F1E9CF': '#F3F0EC', '#E2D3A0': '#E8DDD4', '#CDB476': '#DCC2B1', '#A9925A': '#CC9B80', '#76733F': '#B8714F',
  // 1년 변화(내림 청록 · 오름 코랄)
  '#BCD0C4': '#BFD7D6', '#DCD5C6': '#E2E2DE', '#EBC6A8': '#F5C9B6', '#C0794F': '#DD7A55', '#8A4423': '#A23A1B',
  '#E9C7A4': '#F6C9B5',
};
const M: Record<string, string> | undefined = typeof window !== 'undefined' ? (window as unknown as { __kkD?: Record<string, string> }).__kkD : undefined;
/** 지도 캔버스처럼 CSS 밖에서 쓰는 색. D 미리보기일 때만 바꾼다 */
export const lc = (h: string): string => (M && M[h.toUpperCase()]) || h;
