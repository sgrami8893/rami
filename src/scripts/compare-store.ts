// 비교에 담은 동(2026-11-30 이사 동네 묶음): 이 브라우저 localStorage에만(서버 전송·로그인 없음). 최대 3곳.
// 저장하는 것은 법정동 코드와 동 이름뿐(위치 좌표 아님). 공유는 /rent/compare/?d=코드,코드 주소로만.
import { announce } from './copy.ts';
import { onPage } from './soft-nav.ts';

export const CMP_KEY = 'dnkk:cmp:v1';
export const CMP_MAX = 3;
export type CmpItem = { c: string; n: string };
/** 을/를: 마지막 글자 받침 여부(을지로1가 → 를) */
const eul = (w: string) => { const ch = w.charCodeAt(w.length - 1) - 0xac00; return ch >= 0 && ch <= 11171 && ch % 28 ? `${w}을` : `${w}를`; };
const ok = (x: unknown): x is CmpItem => !!x && typeof (x as CmpItem).c === 'string' && /^\d{8}$/.test((x as CmpItem).c) && typeof (x as CmpItem).n === 'string';

export function readCmp(): CmpItem[] {
  try { const v = JSON.parse(localStorage.getItem(CMP_KEY) || '[]'); return Array.isArray(v) ? v.filter(ok).slice(0, CMP_MAX) : []; } catch { return []; }
}
export function writeCmp(v: CmpItem[]) {
  try { if (v.length) localStorage.setItem(CMP_KEY, JSON.stringify(v.slice(0, CMP_MAX))); else localStorage.removeItem(CMP_KEY); } catch { /* 이번 화면에만 */ }
  paintCmp();
}
export const cmpHref = (v: CmpItem[]) => (v.length ? `/rent/compare/?d=${v.map((x) => x.c).join(',')}` : '/rent/compare/');

/** 화면의 '비교에 담기' 버튼과 지도 위 '비교 N' 칩을 지금 상태로 */
export function paintCmp() {
  const v = readCmp();
  document.querySelectorAll<HTMLButtonElement>('[data-cmp-add]').forEach((b) => {
    const on = v.some((x) => x.c === b.dataset.c);
    b.setAttribute('aria-pressed', String(on));
    b.hidden = false;
    const t = b.querySelector('span');
    if (t) t.textContent = on ? '비교에 담김' : '비교에 담기';
  });
  document.querySelectorAll<HTMLAnchorElement>('.rm-cmp').forEach((a) => {
    a.hidden = v.length === 0;
    a.href = cmpHref(v);
    const n = a.querySelector('b'); if (n) n.textContent = String(v.length);
    a.setAttribute('aria-label', `담은 동네 ${v.length}곳 비교하기`);
  });
}

let started = false;
export function initCompareStore() {
  onPage(paintCmp);
  if (started) return;
  started = true;
  addEventListener('storage', (e) => { if (e.key === CMP_KEY) paintCmp(); });
  document.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLButtonElement>('[data-cmp-add]');
    if (!b) return;
    const c = b.dataset.c!, n = b.dataset.n!;
    const v = readCmp();
    const msg = b.parentElement?.querySelector<HTMLElement>('.cmp-msg');
    if (v.some((x) => x.c === c)) {
      writeCmp(v.filter((x) => x.c !== c));
      if (msg) msg.hidden = true;
      announce(`${eul(n)} 비교에서 뺐어요.`);
      return;
    }
    if (v.length >= CMP_MAX) {
      if (msg) { msg.hidden = false; msg.textContent = `비교는 ${CMP_MAX}곳까지예요. 지도 위 '비교'에서 한 곳을 빼고 담아 주세요.`; }
      announce(`비교는 ${CMP_MAX}곳까지예요.`);
      return;
    }
    writeCmp([...v, { c, n }]);
    if (msg) msg.hidden = true;
    announce(`${eul(n)} 비교에 담았어요. 지금 ${v.length + 1}곳이에요.`);
  });
}
