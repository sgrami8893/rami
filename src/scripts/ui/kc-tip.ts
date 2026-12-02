// 콕 그래프 말풍선(2026-12-02): data-kc가 붙은 막대·점·칸에 마우스를 올리거나 키보드로 가거나(초점) 폰에서 누르면
// 그 값을 흰 말풍선으로 보여 준다. 모든 그래프가 이 하나를 쓴다(src/lib/kc.ts가 data-kc를 만든다).
// 말풍선은 꾸밈이라 화면 읽기 프로그램에는 숨긴다(같은 값이 글자·sr-only·표에 이미 있다). 글자는 textContent로만 넣는다.
import type { KcTip } from '../../lib/kc.ts';

let tip: HTMLDivElement | null = null, cur: Element | null = null, shownAt = 0;

function build(d: KcTip) {
  const t = tip!;
  t.replaceChildren();
  const add = (tag: string, cls: string, text: string) => { const e = document.createElement(tag); e.className = cls; e.textContent = text; return e; };
  t.append(add('div', 't', d.t), add('div', 'v', d.v));
  for (const [k, l, b] of d.r ?? []) {
    const r = add('div', 'r', ''); const i = document.createElement('i'); if (k) i.className = k;
    r.append(i, add('span', '', l)); if (b) r.append(add('b', '', b)); t.append(r);
  }
}

/** 표시: 대상 위(자리 없으면 아래), 화면 안으로 */
export function showKc(target: Element, d: KcTip, at?: { x: number; y: number }) {
  if (!tip) { tip = document.createElement('div'); tip.className = 'kc-tip'; tip.setAttribute('aria-hidden', 'true'); document.body.append(tip); }
  build(d);
  document.querySelectorAll('.kc-on').forEach((x) => x !== target && x.classList.remove('kc-on'));
  if (cur !== target) shownAt = performance.now();
  target.classList.add('kc-on'); cur = target;
  const mark = target.querySelector('.md, .f') ?? target;
  const r = mark.getBoundingClientRect();
  const ax = at ? at.x : mark.classList.contains('f') ? r.right - 6 : r.left + r.width / 2;
  const ay = at ? at.y : r.top;
  tip.hidden = false; tip.classList.remove('below');
  const w = tip.offsetWidth, h = tip.offsetHeight, vw = document.documentElement.clientWidth;
  const left = Math.max(8, Math.min(ax - w / 2, vw - w - 8));
  let top = ay - h - 12;
  if (top < 8) { top = (at ? at.y : r.bottom) + 12; tip.classList.add('below'); }
  tip.style.left = `${left}px`; tip.style.top = `${top}px`;
  tip.style.setProperty('--ax', `${Math.max(14, Math.min(w - 14, ax - left))}px`);
}
export function hideKc() { if (tip) tip.hidden = true; cur?.classList.remove('kc-on'); cur = null; }

const read = (el: Element): KcTip | null => { try { return JSON.parse((el as HTMLElement).dataset.kc || 'null'); } catch { return null; } };

export function initKc() {
  const pick = (e: Event) => (e.target instanceof Element ? e.target.closest('[data-kc]') : null);
  document.addEventListener('pointerover', (e) => {
    if ((e as PointerEvent).pointerType === 'touch') return;
    const el = pick(e); if (!el) { if (cur && !(e.target instanceof Element && e.target.closest('[data-kc-own]'))) hideKc(); return; }
    if (el !== cur) { const d = read(el); if (d) showKc(el, d); }
  }, { passive: true });
  document.addEventListener('focusin', (e) => { const el = pick(e); if (el) { const d = read(el); if (d) showKc(el, d); } else if (cur) hideKc(); });
  document.addEventListener('focusout', (e) => { if (pick(e) === cur) hideKc(); });
  // 폰: 누르면 열고, 같은 것을 다시 누르거나 다른 곳을 누르면 닫는다(링크 줄은 그대로 이동)
  document.addEventListener('click', (e) => {
    const el = pick(e);
    if (!el) { if (cur && !(e.target instanceof Element && e.target.closest('[data-kc-own]'))) hideKc(); return; }
    if (el.tagName === 'A') return;
    // 누르면 초점(focusin)으로 먼저 열리므로, 방금 연 것은 닫지 않는다
    if (el === cur && (e as PointerEvent).pointerType === 'touch' && performance.now() - shownAt > 400) { hideKc(); return; }
    const d = read(el); if (d) showKc(el, d);
  });
  addEventListener('scroll', () => { if (cur) hideKc(); }, { passive: true, capture: true });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && cur) hideKc(); });
}
