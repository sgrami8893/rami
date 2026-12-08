// 고르는 알약(2026-12-07 사용자 "이 UI UX 편하게 설계하고 모든 메뉴 공통 적용하자" → 시안 'B 고르는 알약' 고름, 설계도 3-4).
// 하나만 고르는 칩 묶음(집 종류 · 전세/월세/매매 · 장소 층 · 임대/청약)을 지금 값이 적힌 알약 하나로 접고, 누르면 작은 메뉴에서 고른다.
// 폰에서도 칩 줄이 한 줄에 다 들어가고, PC·폰이 같은 모양이다.
// 원래 칩(button · a)은 그대로 두고 숨기기만 한다: 메뉴에서 고르면 원래 칩을 대신 눌러서, 상태·주소·측정은 원래 코드 한 곳에서만 바뀐다(검색 로봇이 읽는 링크도 그대로).
// 작은 메뉴는 브라우저 popover로 띄운다(맨 위 층이라 칩 줄이 옆으로 밀려도 안 잘림). popover가 없는 옛 브라우저는 접지 않고 알약을 늘어놓은 채 둔다.
const GROUPS = '#main .v-rentmode > .v-seg:not(.rm-view), #main .v-lchips:not(.kk-swrow), #main .v-mapf > .v-stay, #main .lot-head > .lot-sort, .map-pane .kd-mseg.ap-seg, .map-pane .kd-mseg .kd-pk, .map-pane .kd-mseg:has(> .kd-gname)';
const CHEV = '<svg class="kk-pchev" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
const CHECK = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>';
type Opt = HTMLButtonElement | HTMLAnchorElement;
const optsOf = (g: HTMLElement) => [...g.querySelectorAll<Opt>(':scope > button, :scope > a')].filter((o) => !o.classList.contains('kk-pick') && !o.classList.contains('lc-back') && !o.classList.contains('kd-gback') && !o.classList.contains('kk-cmore') && !o.hidden);
const isOn = (o: Opt) => o.getAttribute('aria-pressed') === 'true' || o.hasAttribute('aria-current');
const text = (o: Element) => (o.textContent ?? '').trim();
let seq = 0;
const busy = new WeakSet<HTMLElement>();

function place(btn: HTMLElement, menu: HTMLElement) {
  const r = btn.getBoundingClientRect();
  menu.style.top = `${Math.round(r.bottom + 6)}px`;
  menu.style.left = `${Math.round(Math.max(8, Math.min(r.left, innerWidth - menu.offsetWidth - 8)))}px`;
}

function sync(g: HTMLElement) {
  if (busy.has(g)) return;
  busy.add(g);
  try {
    const os = optsOf(g);
    let btn = g.querySelector<HTMLButtonElement>(':scope > .kk-pick'), menu = g.querySelector<HTMLElement>(':scope > .kk-pickmenu');
    if (g.matches('.kd-mseg') && !g.querySelector(':scope > .kd-gname')) { btn?.remove(); menu?.remove(); delete g.dataset.pick; return; } // 묶음 고르기 줄(한눈에·오가기…)은 접지 않는다
    if (os.length < 2) { btn?.remove(); menu?.remove(); delete g.dataset.pick; return; } // 고를 것이 하나뿐이면 접지 않는다
    if (!btn || !menu) {
      btn?.remove(); menu?.remove();
      const id = `kk-pick-${++seq}`;
      btn = document.createElement('button'); btn.type = 'button'; btn.className = 'kk-pick'; btn.setAttribute('popovertarget', id); btn.setAttribute('aria-haspopup', 'true'); btn.setAttribute('aria-expanded', 'false');
      menu = document.createElement('div'); menu.className = 'kk-pickmenu'; menu.id = id; menu.setAttribute('popover', ''); menu.setAttribute('role', 'group');
      const b = btn, m = menu;
      m.addEventListener('toggle', (e) => { const open = (e as ToggleEvent).newState === 'open'; b.setAttribute('aria-expanded', String(open)); if (open) { place(b, m); (m.querySelector<HTMLElement>('[aria-pressed="true"]') ?? m.querySelector<HTMLElement>('button'))?.focus({ preventScroll: true }); } });
      m.addEventListener('click', (e) => {
        const it = (e.target as Element).closest<HTMLElement>('[data-pick-i]'); if (!it) return;
        const o = optsOf(g)[Number(it.dataset.pickI)];
        m.hidePopover(); b.focus({ preventScroll: true });
        if (o && !isOn(o)) o.click(); // 원래 칩을 대신 누른다
      });
      m.addEventListener('keydown', (e) => { // 위·아래 화살표로 옮기기
        if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
        const its = [...m.querySelectorAll<HTMLElement>('button')], i = its.indexOf(document.activeElement as HTMLElement);
        e.preventDefault(); its[(i + (e.key === 'ArrowDown' ? 1 : its.length - 1)) % its.length]?.focus();
      });
      const first = g.querySelector(':scope > .lc-g, :scope > .kd-gname') ?? os[0];
      first.before(b); g.append(m);
      g.dataset.pick = '1';
    }
    const cur = os.find(isOn);
    const name = g.getAttribute('aria-label') ?? g.dataset.l ?? '고르기';
    const ic = g.querySelector(':scope > .lc-g svg, :scope > .kd-gname svg')?.outerHTML ?? '';
    const label = cur ? text(cur) : (g.dataset.l ?? name);
    const html = `${ic}<span>${label}</span>${CHEV}`;
    // 바뀐 때만 다시 그린다. btn.innerHTML과 견주면 브라우저가 적는 꼴(<path></path>)이 달라 늘 다르다고 나와, 알약을 화면마다(1초 60번) 다시 그리며 손가락·마우스 누름을 놓쳤다(2026-12-07 사용자 '아파트 매매는 안 눌려')
    if (btn.dataset.sig !== html) { btn.innerHTML = html; btn.dataset.sig = html; }
    const al = `${name}: ${cur ? (cur.getAttribute('aria-label') ?? label) : '고르지 않음'}. 눌러서 바꾸기`;
    if (btn.getAttribute('aria-label') !== al) btn.setAttribute('aria-label', al);
    btn.classList.toggle('is-none', !cur);
    if (menu.getAttribute('aria-label') !== name) menu.setAttribute('aria-label', name);
    const items = os.map((o, i) => `<button type="button" data-pick-i="${i}" aria-pressed="${isOn(o)}">${CHECK}<span>${o.getAttribute('aria-label') && o.tagName === 'BUTTON' ? o.getAttribute('aria-label') : text(o)}</span></button>`).join('');
    if (menu.dataset.sig !== items) { menu.innerHTML = items; menu.dataset.sig = items; }
  } finally { queueMicrotask(() => busy.delete(g)); }
}

const seen = new WeakSet<HTMLElement>();
function scan() {
  document.querySelectorAll<HTMLElement>(GROUPS).forEach((g) => {
    if (!seen.has(g)) {
      seen.add(g);
      new MutationObserver(() => sync(g)).observe(g, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-pressed', 'aria-current', 'hidden'] });
    }
    sync(g);
  });
}

/** 칩을 방금 다시 그린 화면이 바로 접어 달라고 부른다(다음 그리기까지 기다리면 한 번 펼쳐 보인다) */
export function syncPicks() { if ('popover' in HTMLElement.prototype) scan(); }

export function initChipPick() {
  if (!('popover' in HTMLElement.prototype)) return;
  let raf = 0;
  const later = () => { if (raf) return; raf = requestAnimationFrame(() => { raf = 0; scan(); }); };
  later();
  document.addEventListener('dnkk:swap', later);
  addEventListener('load', later);
  addEventListener('resize', () => document.querySelectorAll<HTMLElement>('.kk-pickmenu:popover-open').forEach((m) => m.hidePopover()), { passive: true });
  for (const ms of [300, 1200, 3000]) setTimeout(later, ms); // 지도가 뒤늦게 붙이는 칩 줄(임대·청약 등)
  new MutationObserver(later).observe(document.body, { childList: true, subtree: true }); // 화면이 바뀌며 새로 생기는 칩 줄
}
