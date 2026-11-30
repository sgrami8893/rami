// 지도 동작 기록(2026-11-30 사용자 '개발자도구 열면 로그 보이게'). 콘솔 필터에 [kk]를 넣으면 이것만 보인다.
// 위치 좌표·주소창 밖 개인 정보는 남기지 않는다(누른 요소 이름·알약 id·판단 이유만).
const on = (() => { try { return localStorage.getItem('kk-log') !== '0'; } catch { return true; } })();
export const kk = (what: string, info?: Record<string, unknown>) => { if (on) console.info(`[kk] ${what}`, info ?? ''); };
/** 요소를 짧은 이름으로: 태그.첫 클래스 */
export const tagOf = (el: Element | null | undefined) => (el ? `${el.tagName.toLowerCase()}${el.classList.length ? '.' + [...el.classList].slice(0, 2).join('.') : ''}` : '(없음)');
