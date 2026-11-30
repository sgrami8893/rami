// 사이트 디자인 드롭다운(2026-11-30 사용자 '브라우저 기본 셀렉트 말고 사이트 디자인'). 원래 <select>는 숨겨 값·change 이벤트를 그대로 쓰고,
// 그 자리에 버튼 + 목록(listbox)을 그린다. 키보드: ↑↓·Home·End로 옮기고 Enter·Space로 고름, Esc로 닫음. 화면 읽기 프로그램용 role·aria 포함.
let seq = 0;
export function enhanceSelect(sel: HTMLSelectElement) {
  const id = `dd${++seq}`;
  const wrap = document.createElement('div'); wrap.className = 'v-dd';
  const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'v-dd-btn';
  btn.setAttribute('aria-haspopup', 'listbox'); btn.setAttribute('aria-expanded', 'false');
  const lab = sel.getAttribute('aria-label'); if (lab) btn.setAttribute('aria-label', lab);
  const cur = document.createElement('span'); cur.className = 'v-dd-cur';
  const chev = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); chev.setAttribute('viewBox', '0 0 24 24'); chev.setAttribute('aria-hidden', 'true'); chev.classList.add('v-dd-chev');
  chev.innerHTML = '<path d="m6 9 6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>';
  btn.append(cur, chev);
  const list = document.createElement('ul'); list.className = 'v-dd-list'; list.id = id; list.setAttribute('role', 'listbox'); list.tabIndex = -1; list.hidden = true;
  if (lab) list.setAttribute('aria-label', lab);
  btn.setAttribute('aria-controls', id);
  sel.hidden = true; sel.tabIndex = -1;
  sel.before(wrap); wrap.append(btn, list, sel);
  let act = -1;
  const opts = () => [...sel.options];
  const paint = () => {
    cur.textContent = sel.selectedOptions[0]?.textContent ?? '';
    list.replaceChildren(...opts().map((o, i) => {
      const li = document.createElement('li'); li.id = `${id}-${i}`; li.setAttribute('role', 'option'); li.textContent = o.textContent;
      li.setAttribute('aria-selected', String(o.selected)); if (i === act) li.classList.add('is-act');
      li.addEventListener('click', () => choose(i)); li.addEventListener('mousemove', () => mark(i));
      return li;
    }));
  };
  const mark = (i: number) => { act = Math.max(0, Math.min(opts().length - 1, i)); list.querySelectorAll('.is-act').forEach((x) => x.classList.remove('is-act')); const li = list.children[act] as HTMLElement | undefined; li?.classList.add('is-act'); list.setAttribute('aria-activedescendant', li?.id ?? ''); li?.scrollIntoView({ block: 'nearest' }); };
  const open = () => { act = sel.selectedIndex; paint(); list.hidden = false; btn.setAttribute('aria-expanded', 'true'); wrap.classList.add('is-open'); mark(act); list.focus({ preventScroll: true }); setTimeout(() => document.addEventListener('pointerdown', outside), 0); };
  const close = (focus = true) => { list.hidden = true; btn.setAttribute('aria-expanded', 'false'); wrap.classList.remove('is-open'); document.removeEventListener('pointerdown', outside); if (focus) btn.focus({ preventScroll: true }); };
  const outside = (e: Event) => { if (!wrap.contains(e.target as Node)) close(false); };
  const choose = (i: number) => { if (sel.selectedIndex !== i) { sel.selectedIndex = i; sel.dispatchEvent(new Event('change', { bubbles: true })); } close(); paint(); };
  btn.addEventListener('click', () => (list.hidden ? open() : close()));
  btn.addEventListener('keydown', (e) => { if (['ArrowDown', 'ArrowUp'].includes(e.key)) { e.preventDefault(); open(); } });
  list.addEventListener('keydown', (e) => {
    const n = opts().length;
    if (e.key === 'ArrowDown') mark(act + 1); else if (e.key === 'ArrowUp') mark(act - 1);
    else if (e.key === 'Home') mark(0); else if (e.key === 'End') mark(n - 1);
    else if (e.key === 'Enter' || e.key === ' ') choose(act);
    else if (e.key === 'Escape' || e.key === 'Tab') { close(e.key === 'Escape'); if (e.key === 'Tab') return; }
    else return;
    e.preventDefault();
  });
  paint();
  return { refresh: paint, el: wrap };
}
