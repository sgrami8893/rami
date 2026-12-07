// 아이콘만 있는 버튼의 말풍선(2026-12-03 사용자 '아이콘으로만 된 친구들은 툴팁 개빠르게 뜨게 커스텀 툴팁 이쁘게').
// 글자가 안 보이는 버튼·링크(aria-label만 있음)에 마우스를 올리면 바로(60ms), 폰은 길게 누르면(400ms) 이름이 뜬다.
// 화면 읽기 프로그램은 원래 aria-label을 읽으므로 말풍선은 aria-hidden. 기본 title 말풍선(느림)은 뜨지 않게 title을 잠시 뺀다.
const SEL = 'button, a[href], [role="button"], summary';
let tip: HTMLDivElement | null = null, cur: HTMLElement | null = null, tm = 0, held = 0;
const nameOf = (el: HTMLElement) => {
  const lab = el.getAttribute('aria-label') || el.dataset.tip || el.getAttribute('title') || '';
  if (!lab) return '';
  // 화면에 글자가 보이면 말풍선 필요 없음(숨긴 글자·작은 보조 글자는 무시)
  const vis = [...el.querySelectorAll<HTMLElement>('span, b, em, small, i')].some((x) => x.offsetWidth > 0 && getComputedStyle(x).display !== 'none' && (x.textContent ?? '').trim() && !x.closest('.sr-only'));
  const own = [...el.childNodes].some((n) => n.nodeType === 3 && (n.textContent ?? '').trim());
  return vis || own ? '' : lab;
};
// 말풍선을 붙일 요소가 화면에 정말 있나(2026-12-07 사용자 '여기 위에 툴팁 뜰 때가 꽤 자주 있음'): 지도 이름표는 지도를 움직일 때마다 새로 그려져,
// 마우스를 올린 직후 그 이름표가 사라지면 자리(0,0)를 못 재 화면 맨 위 왼쪽에 말풍선이 뜨고, 사라진 요소라 '마우스 나감'도 안 와서 계속 남았다
const onScreen = (el: HTMLElement) => { if (!el.isConnected) return false; const r = el.getBoundingClientRect(); if (!(r.width > 0 && r.height > 0) || r.bottom < 0 || r.right < 0 || r.top > innerHeight || r.left > innerWidth) return false; return getComputedStyle(el).visibility !== 'hidden'; };
let watch = 0;
const show = (el: HTMLElement) => {
  if (!onScreen(el)) return;
  const t = nameOf(el); if (!t) return;
  tip ??= Object.assign(document.createElement('div'), { className: 'kk-itip' });
  tip.setAttribute('aria-hidden', 'true'); tip.textContent = t;
  if (!tip.isConnected) document.body.append(tip);
  if (el.title) { el.dataset.tipTitle = el.title; el.removeAttribute('title'); }
  const r = el.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight;
  // 기본은 버튼 왼쪽(지도 오른쪽 버튼들), 자리가 없으면 아래
  let x = r.left - w - 8, y = r.top + r.height / 2 - h / 2, side = 'l';
  if (x < 8) { x = Math.min(Math.max(8, r.left + r.width / 2 - w / 2), innerWidth - w - 8); y = r.bottom + 8; side = 'b'; if (y + h > innerHeight - 8) { y = r.top - h - 8; side = 't'; } }
  tip.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`; tip.dataset.side = side;
  tip.classList.add('is-on'); cur = el;
  // 떠 있는 동안 요소가 사라지거나 가려지면 바로 내린다
  clearInterval(watch); watch = window.setInterval(() => { if (cur && !onScreen(cur)) hide(); }, 200);
};
const hide = () => { clearTimeout(tm); clearInterval(watch); tip?.classList.remove('is-on'); if (cur?.dataset.tipTitle) { cur.title = cur.dataset.tipTitle; delete cur.dataset.tipTitle; } cur = null; };
export function initIconTip() {
  if ((window as unknown as { __kkTip?: 1 }).__kkTip) return; (window as unknown as { __kkTip?: 1 }).__kkTip = 1;
  document.addEventListener('pointerover', (e) => {
    if (e.pointerType !== 'mouse') return;
    const el = (e.target as Element).closest?.<HTMLElement>(SEL); if (el === cur) return; hide(); if (!el) return;
    tm = window.setTimeout(() => show(el), 60);
  });
  document.addEventListener('pointerout', (e) => { if (e.pointerType === 'mouse' && cur && !cur.contains(e.relatedTarget as Node)) hide(); else if (e.pointerType === 'mouse' && !cur) clearTimeout(tm); });
  // 폰: 길게 누르면 뜨고 손을 떼면 1.2초 뒤 사라짐. 길게 누른 뒤엔 누름(클릭)으로 치지 않는다
  document.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse') { hide(); return; }
    const el = (e.target as Element).closest?.<HTMLElement>(SEL); if (!el || !nameOf(el)) return;
    clearTimeout(held); held = window.setTimeout(() => { show(el); el.dataset.tipHeld = '1'; }, 400);
  }, { passive: true });
  const up = () => { clearTimeout(held); if (cur) { const el = cur; setTimeout(() => { if (cur === el) hide(); }, 1200); } };
  document.addEventListener('pointerup', up, { passive: true }); document.addEventListener('pointercancel', up, { passive: true });
  document.addEventListener('click', (e) => { const el = (e.target as Element).closest?.<HTMLElement>('[data-tip-held]'); if (el) { delete el.dataset.tipHeld; e.preventDefault(); e.stopPropagation(); } }, true);
  document.addEventListener('contextmenu', (e) => { if ((e.target as Element).closest?.('[data-tip-held]')) e.preventDefault(); });
  addEventListener('scroll', hide, { passive: true, capture: true }); addEventListener('keydown', hide);
  document.addEventListener('dnkk:swap', hide);
}
