// 톤 비교 미리보기(2026-12-01): 주소에 ?look=c(맑은 코랄)·?look=m(맑은 민트)를 붙이면 이 브라우저에서만 포인트 색을 바꿔 보여 줘요. ?look=a 는 지금(자두).
// 바탕·회색·글자·지도 칸 색은 그대로 두고 포인트 색(자두 계열)만 바꾼다. 사용자: '골목 종이'·모던·따뜻한 모던 모두 "세기말 같아", "지도가 어두워져 눈 아파" → 접음.
// 열쇠 = 지금 색(자두), 값 = 바꿀 색. 지도 칸 색은 이 표와 겹치지 않게 1만큼 다른 값(#6B1F58 등)을 쓴다. 톤이 정해지면 이 파일과 BaseLayout 스크립트를 지울 것.
export const LOOKS: Record<string, Record<string, string>> = {
  c: {
    '#6B1F57': '#C8402D', '#7E2A69': '#D9533D', '#B23A5B': '#E8664D', '#5A1A49': '#A8331F',
    '#F9E9F1': '#FFF0EC', '#F6DCE9': '#FFE1D8', '#F1D6E4': '#FCD6CA', '#FBF3F7': '#FFF7F4', '#F7EEF3': '#FFF2EE', '#F7EAF1': '#FFEEE8', '#F2E2EB': '#FFE6DE',
    '#F59A4E': '#FFB547', 'rgb(107 31 87': 'rgb(200 64 45', 'rgb(40 8 30': 'rgb(60 20 10',
  },
  m: {
    '#6B1F57': '#0A7558', '#7E2A69': '#11866A', '#B23A5B': '#1FA382', '#5A1A49': '#085F48',
    '#F9E9F1': '#EAF7F2', '#F6DCE9': '#D3F0E5', '#F1D6E4': '#C6EBDD', '#FBF3F7': '#F3FBF8', '#F7EEF3': '#EEF8F4', '#F7EAF1': '#E8F6F0', '#F2E2EB': '#DDF2E9',
    'rgb(107 31 87': 'rgb(10 117 88', 'rgb(40 8 30': 'rgb(5 40 30',
  },
};
const M: Record<string, string> | undefined = typeof window !== 'undefined' ? (window as unknown as { __kkD?: Record<string, string> }).__kkD : undefined;
/** 지도 캔버스처럼 CSS 밖에서 쓰는 포인트 색. 비교 미리보기일 때만 바꾼다 */
export const lc = (h: string): string => (M && M[h.toUpperCase()]) || h;
