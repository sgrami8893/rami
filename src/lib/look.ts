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
// E '따뜻한 모던'(2026-12-01 사용자 "모던하면서 정감 가는 건 없나"): 아주 옅은 웜 화이트, 따뜻한 회색, 살구·테라코타 포인트
export const LOOK_E: Record<string, string> = {
  '#FFFDF8': '#FFFEFB', '#F6F2EA': '#FBF6EF', '#EFE9DD': '#F5EEE5', '#ECE6DA': '#F3ECE2', '#E4DED2': '#EDE5DA',
  '#E2DACB': '#EADFD2', '#D2C8B6': '#DDD0C1', '#C9BFAE': '#D3C5B4', '#CFC5B2': '#D8CBBB', '#A99F8E': '#AFA396',
  '#2A2722': '#26221F', '#3E3A33': '#3B3530', '#5C564B': '#5E554D', '#685F53': '#655B52', '#6E675B': '#6A6057',
  '#8C8476': '#8F857B', '#857C6D': '#857A70', '#514B42': '#4C443D',
  '#3F4A2B': '#B04A27', '#55613A': '#E0714A', '#2A321C': '#8C3A1D', '#EEF0E6': '#FDF0E8', '#DDE3CF': '#F8DCCB', '#D7DCC8': '#FFE7DB',
  '#D9663A': '#F08A5D',
  '#3D6B2F': '#2E7A52', '#E6EDDC': '#E6F3EA', '#D6E2C8': '#CFEAD9', '#3A6A5C': '#2D6F6A', '#9A4A1F': '#A5501F',
  '#F8EBDD': '#FFF1E6', '#F1DAC2': '#FADDC6', '#FBF3E8': '#FFF7EE',
  '#F1E9CF': '#FBF0E4', '#E2D3A0': '#F6DCC4', '#CDB476': '#EFC09D', '#A9925A': '#E29A72', '#76733F': '#CC7650',
  '#BCD0C4': '#C4DAD6', '#DCD5C6': '#ECE5DC', '#EBC6A8': '#F7CDB5', '#C0794F': '#E2865E', '#8A4423': '#A9431F',
  '#E9C7A4': '#F7D2BD',
};
/** 비교 미리보기 표: 글자 하나(?look=d·e)와 그 색 표, 그림자 색(rgb(60 50 30)을 바꿀 값 */
export const LOOKS = { d: { m: LOOK_D, sh: 'rgb(20 22 28' }, e: { m: LOOK_E, sh: 'rgb(70 45 25' } };
const M: Record<string, string> | undefined = typeof window !== 'undefined' ? (window as unknown as { __kkD?: Record<string, string> }).__kkD : undefined;
/** 지도 캔버스처럼 CSS 밖에서 쓰는 색. D 미리보기일 때만 바꾼다 */
export const lc = (h: string): string => (M && M[h.toUpperCase()]) || h;
