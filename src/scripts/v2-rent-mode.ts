// 전월세 보기 상태(빌라/오피스텔/아파트 · 전세/월세). 아파트는 주소에도 ?t=apt로 남긴다(공유·새로고침, 2026-11-27 제미나이 13:55) — RentMode.astro. 버튼은 본문이 바뀌어도(soft-nav) 문서 위임으로 동작한다.
import { announce } from './copy.ts';
const KEY = 'dnkk:rm:v1';
export type RentModeState = { t: 'v' | 'o' | 'a' | 'h'; k: 'j' | 'w' };
/** 유형 이름(원룸 = 단독·다가구, 2026-12-01) */
export const T_NAME = { v: '빌라', o: '오피스텔', a: '아파트', h: '원룸·다가구' } as const;
export const rentMode = (): RentModeState => {
  const d = document.documentElement.dataset;
  return { t: d.rt === 'o' ? 'o' : d.rt === 'v' ? 'v' : d.rt === 'h' ? 'h' : 'a', k: d.rk === 'j' ? 'j' : 'w' }; // 기본은 아파트(2026-11-30 사용자)·월세(2026-12-03 사용자: 대상 세입자 대부분이 월세)
};
const paint = () => {
  const m = rentMode();
  document.querySelectorAll<HTMLElement>('.v-rentmode').forEach((el) => { el.hidden = false; });
  document.querySelectorAll<HTMLButtonElement>('[data-rm-t]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.rmT === m.t)));
  document.querySelectorAll<HTMLButtonElement>('[data-rm-k]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.rmK === m.k)));
  // 지도 '1년 변화' 보기(2026-11-30): 이 화면에서만(저장 안 함). html[data-rc="1"]
  document.querySelectorAll<HTMLButtonElement>('[data-rm-c]').forEach((b) => b.setAttribute('aria-pressed', String(document.documentElement.dataset.rc === '1')));
};
/** 기본(아파트)이 아니면 주소에 ?t=villa|officetel|house, 아파트면 뺀다(쪽 이동 없이 replaceState). 예전 ?t=apt 주소도 그대로 열린다 */
const syncUrl = (m: RentModeState) => {
  const u = new URL(location.href);
  if (m.t === 'a') u.searchParams.delete('t'); else u.searchParams.set('t', ({ v: 'villa', o: 'officetel', h: 'house' } as const)[m.t]);
  if (u.href === location.href) return;
  history.replaceState(history.state, '', u.href);
  void import('./soft-nav.ts').then((s) => s.noteUrl());
};
/** 건물을 열면 그 건물 유형으로 탭을 맞춘다(2026-12-01 사용자 '빌라 찾고 들어갔으면 탭이 빌라로 전환돼야지') */
export function setRentType(t: RentModeState['t']) {
  const d = document.documentElement.dataset;
  if (rentMode().t === t) return;
  d.rt = t;
  const m = rentMode();
  try { if (m.t === 'a' && m.k === 'w') localStorage.removeItem(KEY); else localStorage.setItem(KEY, m.t + m.k); } catch { /* 이번 화면에만 */ }
  paint(); syncUrl(m);
  document.dispatchEvent(new CustomEvent('rent:mode', { detail: m }));
}
let started = false;
export function initRentMode() {
  paint();
  if (started) return;
  started = true;
  document.addEventListener('dnkk:swap', () => requestAnimationFrame(() => { paint(); syncUrl(rentMode()); }));
  document.addEventListener('click', (e) => {
    const c = (e.target as Element).closest<HTMLButtonElement>('[data-rm-c]');
    if (c) {
      const h = document.documentElement.dataset;
      if (h.rc === '1') delete h.rc; else h.rc = '1';
      paint();
      document.dispatchEvent(new CustomEvent('rent:mode', { detail: rentMode() }));
      announce(h.rc === '1' ? '지도 카드를 1년 전보다 바뀐 정도로 바꿨어요.' : '지도 카드를 지금 시세로 바꿨어요.');
      return;
    }
    const b = (e.target as Element).closest<HTMLButtonElement>('[data-rm-t], [data-rm-k]');
    if (!b) return;
    const d = document.documentElement.dataset;
    // 원룸·다가구로 바꾸면 월세로(원룸 거래의 약 84%가 월세, 2026-12-01). 그 뒤 전세를 누르면 그대로 둔다
    if (b.dataset.rmT) { if (b.dataset.rmT === 'h' && d.rt !== 'h') d.rk = 'w'; d.rt = b.dataset.rmT; } else if (b.dataset.rmK) d.rk = b.dataset.rmK;
    const m = rentMode();
    try { if (m.t === 'a' && m.k === 'w') localStorage.removeItem(KEY); else localStorage.setItem(KEY, m.t + m.k); } catch { /* 이번 화면에만 */ }
    paint();
    syncUrl(m);
    document.dispatchEvent(new CustomEvent('rent:mode', { detail: m }));
    announce(`${T_NAME[m.t]} ${m.k === 'j' ? '전세' : '월세'} 기준으로 바꿨어요.`);
  });
}
