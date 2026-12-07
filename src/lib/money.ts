// 금액 글자 한 곳(2026-12-07 전체 점검: 같은 '만원 → 글자' 함수가 여러 파일에 따로 있어 '만'·'천' 빠짐이 되풀이됐다).
// 입력은 모두 만 원 단위 숫자. 사이트의 집값·보증금 글자는 이 파일 함수로만 만든다(scripts/test/money.test.ts가 지킴).
/** 1억 5,000만 / 4,000만 / 2억 (정확한 값, 표·카드 본문) */
export function won(v: number): string {
  const n = Math.round(v), e = Math.floor(n / 10000), r = n % 10000;
  if (!e) return `${r.toLocaleString('ko-KR')}만`;
  return r ? `${e}억 ${r.toLocaleString('ko-KR')}만` : `${e}억`;
}
/** 값이 없을 수 있는 곳: null·undefined → '–' */
export const wonOr = (v: number | null | undefined, none = '–') => (v === null || v === undefined ? none : won(v));
/** 짧게(핀·알약·그래프 눈금): 1.5억 / 9,500만 */
export const eok = (v: number) => (v >= 10000 ? `${(Math.round(v / 1000) / 10).toLocaleString('ko-KR')}억` : `${Math.round(v).toLocaleString('ko-KR')}만`);
/** 쉬운 말(집 구경 한 줄·예산 단추): 천만 단위로 반올림 '1억 8천' · '9천' · '500만' */
export const easy = (v: number) => { if (v < 1000) return `${Math.round(v).toLocaleString('ko-KR')}만`; const t = Math.round(v / 1000), e = Math.floor(t / 10), r = t % 10; return e ? `${e}억${r ? ` ${r}천` : ''}` : `${r}천`; };
/** 월세 한 덩어리: 보증금(1억 넘으면 짧게)/월세만 → '5,000/70만' · '1.7억/250만' */
export const wol = (dep: number, mon: number) => `${dep >= 10000 ? eok(dep) : Math.round(dep).toLocaleString('ko-KR')}/${mon}만`;
