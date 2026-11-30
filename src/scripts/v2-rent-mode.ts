// 전월세 보기 상태(빌라/오피스텔/아파트 · 전세/월세). 아파트는 주소에도 ?t=apt로 남긴다(공유·새로고침, 2026-11-27 제미나이 13:55) — RentMode.astro. 버튼은 본문이 바뀌어도(soft-nav) 문서 위임으로 동작한다.
import { announce } from './copy.ts';
const KEY = 'dnkk:rm:v1';
export type RentModeState = { t: 'v' | 'o' | 'a'; k: 'j' | 'w' };
export const rentMode = (): RentModeState => {
  const d = document.documentElement.dataset;
  return { t: d.rt === 'o' ? 'o' : d.rt === 'v' ? 'v' : 'a', k: d.rk === 'w' ? 'w' : 'j' }; // 기본은 아파트(2026-11-30 사용자)
};
/** 면적 구간(2026-11-30 사용자 '필터 더'): 지도 알약 가격을 그 면적 거래로만. 0=전체, 1=40㎡ 이하, 2=40~60, 3=60~85, 4=85 초과. 이 화면(탭)에서만 기억 */
export const AREA_BANDS = [{ t: '면적 전체', lo: 0, hi: 9999 }, { t: '40㎡ 이하', lo: 0, hi: 40 }, { t: '40~60㎡', lo: 40.01, hi: 60 }, { t: '60~85㎡', lo: 60.01, hi: 85 }, { t: '85㎡ 초과', lo: 85.01, hi: 9999 }] as const;
export const rentArea = () => { const i = Number(document.documentElement.dataset.ra ?? 0); return AREA_BANDS[i] ? i : 0; };
export const inBand = (area: number, i = rentArea()) => { const b = AREA_BANDS[i]; return area >= b.lo && area <= b.hi; };
const paint = () => {
  const m = rentMode();
  document.querySelectorAll<HTMLElement>('.v-rentmode').forEach((el) => { el.hidden = false; });
  document.querySelectorAll<HTMLButtonElement>('[data-rm-t]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.rmT === m.t)));
  document.querySelectorAll<HTMLButtonElement>('[data-rm-k]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.rmK === m.k)));
  // 지도 '1년 변화' 보기(2026-11-30): 이 화면에서만(저장 안 함). html[data-rc="1"]
  document.querySelectorAll<HTMLButtonElement>('[data-rm-c]').forEach((b) => b.setAttribute('aria-pressed', String(document.documentElement.dataset.rc === '1')));
  document.querySelectorAll<HTMLSelectElement>('select[data-rm-a]').forEach((sel) => { sel.value = String(rentArea()); sel.dispatchEvent(new Event('dd:refresh')); });
};
/** 기본(아파트)이 아니면 주소에 ?t=villa|officetel, 아파트면 뺀다(쪽 이동 없이 replaceState). 예전 ?t=apt 주소도 그대로 열린다 */
const syncUrl = (m: RentModeState) => {
  const u = new URL(location.href);
  if (m.t === 'a') u.searchParams.delete('t'); else u.searchParams.set('t', m.t === 'v' ? 'villa' : 'officetel');
  if (u.href === location.href) return;
  history.replaceState(history.state, '', u.href);
  void import('./soft-nav.ts').then((s) => s.noteUrl());
};
let started = false;
export function initRentMode() {
  // 면적 고르기를 사이트 드롭다운으로(본문이 바뀔 때마다 새 것만)
  const enh = () => document.querySelectorAll<HTMLSelectElement>('select[data-rm-a]:not([data-dd])').forEach((sel) => { sel.dataset.dd = '1'; void import('./ui/dropdown.ts').then(({ enhanceSelect }) => { const d = enhanceSelect(sel); sel.addEventListener('dd:refresh', d.refresh); d.el.classList.add('v-dd-chip'); }); });
  enh(); document.addEventListener('dnkk:swap', () => requestAnimationFrame(enh));
  paint();
  if (started) return;
  started = true;
  document.addEventListener('dnkk:swap', () => requestAnimationFrame(() => { paint(); syncUrl(rentMode()); }));
  document.addEventListener('change', (e) => {
    const sel = (e.target as Element).closest<HTMLSelectElement>('select[data-rm-a]');
    if (!sel) return;
    document.documentElement.dataset.ra = sel.value;
    paint();
    document.dispatchEvent(new CustomEvent('rent:mode', { detail: rentMode() }));
    announce(`${AREA_BANDS[rentArea()].t} 거래로 지도 가격을 보여 줘요.`);
  });
  document.addEventListener('click', (e) => {
    const c = (e.target as Element).closest<HTMLButtonElement>('[data-rm-c]');
    if (c) {
      const h = document.documentElement.dataset;
      if (h.rc === '1') delete h.rc; else h.rc = '1';
      paint();
      document.dispatchEvent(new CustomEvent('rent:mode', { detail: rentMode() }));
      announce(h.rc === '1' ? '지도를 1년 전보다 바뀐 정도로 칠했어요.' : '지도를 지금 시세로 칠했어요.');
      return;
    }
    const b = (e.target as Element).closest<HTMLButtonElement>('[data-rm-t], [data-rm-k]');
    if (!b) return;
    const d = document.documentElement.dataset;
    if (b.dataset.rmT) d.rt = b.dataset.rmT; else if (b.dataset.rmK) d.rk = b.dataset.rmK;
    const m = rentMode();
    try { if (m.t === 'a' && m.k === 'j') localStorage.removeItem(KEY); else localStorage.setItem(KEY, m.t + m.k); } catch { /* 이번 화면에만 */ }
    paint();
    syncUrl(m);
    document.dispatchEvent(new CustomEvent('rent:mode', { detail: m }));
    announce(`${m.t === 'v' ? '빌라' : m.t === 'o' ? '오피스텔' : '아파트'} ${m.k === 'j' ? '전세' : '월세'} 기준으로 바꿨어요.`);
  });
}
