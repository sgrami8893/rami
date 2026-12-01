// 모바일 지도 기반 화면(2026-11-27 사용자 '모바일 화면도 지도 기반이면', 제미나이 12:40 합의).
// 전월세·주차장 찾는 화면(폭 1023px 이하)에서: 지도가 화면 전체, 본문(#main)은 아래에서 끌어 올리는 시트.
// - 3단: 접힘(한 줄 답) · 반(답 카드까지) · 펼침(머리줄 아래 전체). 처음: 목록 단계는 접힘, 동·상세는 반.
// - 손잡이: 끌기 + 버튼(누르면 접힘→반→펼침→접힘, Enter/Space). 본문을 끌면 접힘·반에선 시트가 움직이고,
//   펼침에선 내용이 맨 위일 때 아래로 끄는 것만 시트(그 밖엔 내용 스크롤).
// - 본문 HTML·순서는 그대로(검색엔진·화면 읽기 프로그램은 지금과 같게 읽는다). 겉모습과 높이만 바뀐다.
// - 지도는 시트 위로 보이는 칸에 맞춘다(--shm). 시트가 멈출 때마다 지도 크기를 다시 재고, 고른 동·핀이 보이게 옮긴다.
import { LG, reduced } from './base.ts';

export type SheetState = 'peek' | 'half' | 'full' | 'card';
const ORDER: SheetState[] = ['peek', 'half', 'full'];
const HEAD = 12; // 펼친 시트 위 여백(2026-12-01 구조 v3: 지도 화면엔 머리 줄이 없다)

export const sheetOn = () => document.documentElement.classList.contains('msheet');
export const sheetWanted = () => !LG.matches && (document.documentElement.dataset.home === '1' || ['rent', 'parking', 'muin', 'pharmacy', 'toilet'].includes(document.documentElement.dataset.tool ?? ''));

type Opts = { signal: AbortSignal; settle: (s: SheetState) => void; initial: () => SheetState };

export function mountSheet(o: Opts) {
  const html = document.documentElement;
  const sig = { signal: o.signal };
  let state: SheetState = 'peek';
  let before: SheetState = 'peek'; // 카드를 닫으면 돌아갈 단
  const main = () => document.getElementById('main')!;
  // 아래 고정된 것들 높이: 상세 길찾기 바 + 폰 메뉴 줄(구조 v4). 시트는 그 위에 앉는다
  const bb = () => (document.querySelector<HTMLElement>('#v-bottom [data-bottom-bar]')?.offsetHeight ?? 0) + (document.querySelector<HTMLElement>('.v-tab')?.offsetHeight ?? 0);

  const heights = () => {
    const vh = innerHeight, b = bb();
    const peekEl = main().querySelector<HTMLElement>('.sh-peek');
    const tabs = main().querySelector<HTMLElement>(':scope > .v-stools')?.offsetHeight ?? 0; // 도구 탭(시트 맨 위)
    const peek = Math.min(Math.round(vh * 0.36), 44 + tabs + (tabs ? 8 : 0) + (peekEl?.offsetHeight ?? 76));
    const full = vh - HEAD - 8 - b;
    return { peek, half: Math.min(full, Math.max(peek + 120, Math.round(vh * 0.5) - b)), full, card: 0 } as Record<SheetState, number>;
  };

  // 손잡이·한 줄 답을 본문 맨 앞에 넣는다(화면 이동으로 본문이 바뀌면 다시)
  const decorate = () => {
    const m = main();
    if (!m.querySelector(':scope > .sh-handle')) {
      const h = document.createElement('button');
      h.type = 'button'; h.className = 'sh-handle'; h.setAttribute('aria-controls', 'main');
      h.innerHTML = '<i aria-hidden="true"></i>';
      m.prepend(h);
      const p = document.createElement('div');
      p.className = 'sh-peek'; p.setAttribute('aria-hidden', 'true');
      h.after(p);
    }
    // 도구 탭은 손잡이 바로 아래(한 줄 답 위)
    const st = m.querySelector<HTMLElement>(':scope > .v-stools');
    const hd = m.querySelector(':scope > .sh-handle');
    if (st && hd && hd.nextElementSibling !== st) hd.after(st);
    fillPeek();
  };
  const fillPeek = () => {
    const p = main().querySelector<HTMLElement>('.sh-peek');
    if (!p) return;
    const h1 = (main().querySelector('h1') as HTMLElement | null)?.innerText?.replace(/\s+/g, ' ').trim() ?? ''; // 보이는 글자만(아파트/빌라·오피스텔 중 하나)
    // 지금 보이는 답 칸 첫 값(전월세는 고른 종류의 전세 중위, 주차장은 전체 곳 수)
    // 보이는 칸 중 값이 있는 것. 전월세는 지금 고른 전세/월세 칸을 먼저(전세 거래가 없는 동은 월세가 나오게)
    const val = (k: HTMLElement) => k.nextElementSibling?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
    const cells = [...main().querySelectorAll<HTMLElement>('.v-ans .k')].filter((k) => k.getClientRects().length > 0 && val(k) && val(k) !== '-');
    const deal = [...main().querySelectorAll<HTMLElement>('[aria-pressed="true"], [aria-checked="true"], [aria-selected="true"]')].map((e) => e.textContent?.trim()).find((t) => t === '전세' || t === '월세');
    const cell = cells.find((k) => deal && k.textContent?.includes(deal)) ?? cells[0];
    const k = (cell?.dataset.l ?? cell?.textContent)?.replace(/\s+/g, ' ').trim() ?? ''; // ⓘ 판 글자는 빼고 이름만(data-l)
    const v = cell?.nextElementSibling?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
    p.innerHTML = '';
    const a = document.createElement('p'); a.className = 'sh-peek-t'; a.textContent = h1; p.append(a);
    // 본문이 맨 위에 꺼내 두고 싶은 작은 버튼(첫 화면 '12월 축제 지도', 2026-12-01): 같은 줄 오른쪽에 복사(누름은 본문 쪽이 위임으로 받는다)
    const act = main().querySelector<HTMLElement>('[data-peek-act]');
    if (act && !act.closest('[hidden]')) { const c = act.cloneNode(true) as HTMLElement; c.removeAttribute('data-peek-act'); c.classList.add('sh-peek-act'); a.classList.add('has-act'); const t = document.createElement('span'); t.textContent = h1; a.replaceChildren(t, c); }
    if (k && v && v !== '-') { const b = document.createElement('p'); b.className = 'sh-peek-v'; b.innerHTML = '<span></span> <b></b>'; b.querySelector('span')!.textContent = k; b.querySelector('b')!.textContent = v; p.append(b); }
    const u = document.createElement('p'); u.className = 'sh-peek-u'; u.textContent = '위로 올리면 자세히 볼 수 있어요'; p.append(u);
  };

  const label = () => {
    const h = main().querySelector<HTMLButtonElement>('.sh-handle');
    if (!h) return;
    h.setAttribute('aria-expanded', String(state === 'full'));
    h.setAttribute('aria-label', state === 'full' ? '목록 접기' : state === 'half' ? '목록 더 펼치기' : '목록 펼치기');
  };

  let settleT = 0;
  const set = (s: SheetState, animate = true) => {
    if (s !== 'card' && state !== 'card') before = s;
    state = s;
    html.dataset.sheet = s; // 높이 재기 전에(접힘 한 줄 답은 이 값이 있어야 보인다)
    const H = heights();
    html.style.setProperty('--sh', `${H[s]}px`);
    html.style.setProperty('--bb', `${bb()}px`);
    // 지도 칸: 펼침·카드에선 그대로(지도는 시트 뒤에 있거나 카드가 덮는다)
    if (s !== 'full' && s !== 'card') html.style.setProperty('--shm', `${H[s] + bb()}px`);
    label();
    clearTimeout(settleT);
    settleT = window.setTimeout(() => { o.settle(s); document.dispatchEvent(new Event('kk:sheet')); }, animate && !reduced() ? 240 : 0); // kk:sheet → 지도 핀 Tab 대상 다시 계산(base.ts)
  };

  const on = () => {
    html.classList.add('msheet');
    decorate();
    set(o.initial(), false);
    // 첫 그리기 전에 켠 시트(sh-pre, BaseLayout): 이번 높이까지는 움직임 없이 맞추고 그다음부터 애니메이션
    requestAnimationFrame(() => requestAnimationFrame(() => html.classList.remove('sh-pre')));
  };
  const off = () => {
    html.classList.remove('msheet', 'sh-drag', 'sh-pre');
    delete html.dataset.sheet;
    main().querySelectorAll(':scope > .sh-handle, :scope > .sh-peek').forEach((e) => e.remove());
  };
  if (sheetWanted()) on();
  // iOS 사파리는 body overflow:hidden이어도 창이 밀려 올라갈 때가 있다(키보드·주소창·고무줄 스크롤). 그러면 머리말이 위로 빠지고
  // 그 자리가 흰 칸으로 남는다(2026-11-30 사용자 제보) → 시트 화면에선 창 스크롤을 늘 0으로 되돌린다(머리말도 fixed로 고정)
  const pin = () => { if (sheetOn() && (scrollY || scrollX)) scrollTo(0, 0); };
  addEventListener('scroll', pin, { passive: true, signal: o.signal });
  visualViewport?.addEventListener('resize', pin, sig);
  LG.addEventListener('change', () => { if (sheetWanted()) on(); else off(); }, sig);
  addEventListener('resize', () => { if (sheetOn()) set(state, false); }, { passive: true, ...sig });

  document.addEventListener('sheet:refresh', () => { if (sheetOn()) fillPeek(); }, sig);
  // 다른 곳에서 시트 높이 바꾸기(축제·둘러보기 지도를 켜면 지도가 보이게 'half'로, 2026-12-01). 이미 그보다 낮으면 그대로
  document.addEventListener('sheet:to', (e) => { const t = (e as CustomEvent<SheetState>).detail; if (sheetOn() && ORDER.indexOf(state) > ORDER.indexOf(t)) set(t); }, sig);
  // ---- 손잡이 버튼 ----
  document.addEventListener('click', (e) => {
    if (!sheetOn() || !(e.target as Element).closest?.('#main > .sh-handle')) return;
    if (dragged) return;
    const i = ORDER.indexOf(state === 'card' ? before : state);
    set(ORDER[(i + 1) % ORDER.length]);
  }, sig);
  // 키보드(Tab)로 본문 안(위치 줄·손잡이 밖)에 들어가면 펼쳐서 보이게. 터치·스크립트가 옮긴 초점은 그대로
  let kb = false;
  document.addEventListener('keydown', (e) => { if (e.key === 'Tab') kb = true; }, sig);
  document.addEventListener('pointerdown', () => { kb = false; }, sig);
  document.addEventListener('focusin', (e) => {
    // 키보드로 지도(핀·확대 버튼)에 들어갔는데 시트가 펼쳐져 지도를 덮고 있으면 접어서 초점이 보이게(WCAG 2.4.11)
    if (sheetOn() && kb && (state === 'full' || state === 'half') && (e.target as Element).closest?.('#map-pane')) {
      // 이미 보이는 핀·버튼이면 그대로 둔다(접으면 지도 위 버튼이 내려와 방금 고른 핀을 덮을 수 있다, 2026-12-01 접근성 점검)
      const el = e.target as HTMLElement; const r = (el.getBoundingClientRect().height ? el : (el.firstElementChild as HTMLElement) ?? el).getBoundingClientRect();
      if (state === 'full' || r.bottom > main().getBoundingClientRect().top) set('peek');
      return;
    }
    // 손가락으로 시트 안 글자 칸(콕보기 역 찾기·건물 이름 찾기)을 누르면 키보드가 아래 절반을 덮는다 → 시트를 끝까지 올려 칸이 키보드 위에 오게(2026-12-01 점검)
    const tx = e.target as Element;
    if (sheetOn() && !kb && state !== 'full' && tx.matches?.('input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=button]), textarea') && tx.closest('#main') && !tx.closest('.v-place')) { set('full'); return; }
    if (!sheetOn() || state === 'full' || !kb) return;
    const t = e.target as Element;
    if (!t.closest?.('#main') || t.closest('.sh-handle, .v-place')) return;
    set('full');
    // 펼쳐진 뒤 초점 칸이 위 손잡이 밑에 남지 않게 다시 보이게(scroll-padding 반영)
    setTimeout(() => { if (document.activeElement === t) t.scrollIntoView({ block: 'nearest' }); }, reduced() ? 0 : 260);
  }, sig);

  // ---- 끌기 ----
  let from: SheetState = 'peek';
  let y0 = 0, x0 = 0, h0 = 0, t0 = 0, mode: '' | 'wait' | 'drag' | 'scroll' = '', dragged = false, lastY = 0, lastT = 0, v = 0;
  const start = (e: TouchEvent) => {
    if (!sheetOn() || state === 'card' || e.touches.length !== 1) return;
    const t = e.target as Element;
    if (!t.closest?.('#main') || t.closest('.v-place')) return;
    y0 = lastY = e.touches[0].clientY; x0 = e.touches[0].clientX; t0 = lastT = performance.now();
    h0 = main().getBoundingClientRect().height; from = state; mode = 'wait'; dragged = false; v = 0;
  };
  const move = (e: TouchEvent) => {
    if (!mode || mode === 'scroll') return;
    const y = e.touches[0].clientY, dy = y - y0, dx = e.touches[0].clientX - x0;
    if (mode === 'wait') {
      if (Math.abs(dy) < 6 && Math.abs(dx) < 6) return;
      const onHandle = !!(e.target as Element).closest?.('.sh-handle, .sh-peek');
      const vertical = Math.abs(dy) > Math.abs(dx);
      const atTop = main().scrollTop <= 0;
      if (!vertical) { mode = 'scroll'; return; }
      if (onHandle || state !== 'full' || (atTop && dy > 0)) { mode = 'drag'; html.classList.add('sh-drag'); }
      else { mode = 'scroll'; return; }
    }
    e.preventDefault();
    dragged = true;
    const now = performance.now();
    v = (y - lastY) / Math.max(1, now - lastT); lastY = y; lastT = now;
    const H = heights();
    const h = Math.max(H.peek - 30, Math.min(H.full, h0 - dy));
    html.style.setProperty('--sh', `${h}px`);
  };
  const end = () => {
    if (mode !== 'drag') { mode = ''; return; }
    mode = '';
    html.classList.remove('sh-drag');
    const H = heights();
    const h = main().getBoundingClientRect().height;
    let next: SheetState;
    if (Math.abs(v) > 0.5) {
      // 빠르게 튕기면 그 방향 다음 단
      // 빠르게 튕기면 끌기 시작한 단의 바로 다음 단(접힘에서 위로 튕기면 반)
      const i = ORDER.indexOf(from);
      next = ORDER[Math.max(0, Math.min(2, i + (v < 0 ? 1 : -1)))];
    } else {
      next = ORDER.reduce((a, b) => (Math.abs(H[b] - h) < Math.abs(H[a] - h) ? b : a));
    }
    set(next);
    setTimeout(() => { dragged = false; }, 50);
  };
  document.addEventListener('touchstart', start, { passive: true, ...sig });
  document.addEventListener('touchmove', move, { passive: false, ...sig });
  document.addEventListener('touchend', end, sig);
  document.addEventListener('touchcancel', end, sig);

  return {
    get state() { return state; },
    set,
    /** 지도 핀 카드가 열리고 닫힐 때 */
    card(open: boolean) { if (!sheetOn()) return; if (open) set('card'); else if (state === 'card') set(before); },
    /** 본문이 바뀌었다(화면 이동) */
    swapped(keep = false) { if (!sheetWanted()) { off(); return; } html.classList.add('msheet'); decorate(); if (keep) fillPeek(); else set(o.initial(), false); },
    refreshPeek: fillPeek,
    destroy: off,
  };
}
