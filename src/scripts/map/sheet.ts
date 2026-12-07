// 모바일 지도 기반 화면(2026-11-27 사용자 '모바일 화면도 지도 기반이면', 제미나이 12:40 합의).
// 2026-12-02 사용자 '슬라이드 위로 올라오는 자체가 불편' → A안: 끌어 올리는 시트 대신 '지도 화면'(peek)과 '목록 화면'(full) 두 개를
// 아래 메뉴 바로 위 버튼 하나(#sh-toggle)로 바꾼다. 끌기·손잡이·반 높이 없음('half'는 목록으로 본다). 아래 옛 설명은 상태 이름을 그대로 쓰는 까닭으로 남김.
// 전월세·주차장 찾는 화면(폭 1023px 이하)에서: 지도가 화면 전체, 본문(#main)은 아래에서 끌어 올리는 시트.
// - 3단: 접힘(한 줄 답) · 반(답 카드까지) · 펼침(머리줄 아래 전체). 처음: 목록 단계는 접힘, 동·상세는 반.
// - 손잡이: 끌기 + 버튼(누르면 접힘→반→펼침→접힘, Enter/Space). 본문을 끌면 접힘·반에선 시트가 움직이고,
//   펼침에선 내용이 맨 위일 때 아래로 끄는 것만 시트(그 밖엔 내용 스크롤).
// - 본문 HTML·순서는 그대로(검색엔진·화면 읽기 프로그램은 지금과 같게 읽는다). 겉모습과 높이만 바뀐다.
// - 지도는 시트 위로 보이는 칸에 맞춘다(--shm). 시트가 멈출 때마다 지도 크기를 다시 재고, 고른 동·핀이 보이게 옮긴다.
import { LG, reduced } from './base.ts';

export type SheetState = 'peek' | 'half' | 'full' | 'card';

export const sheetOn = () => document.documentElement.classList.contains('msheet');
export const sheetWanted = () => !LG.matches && (document.documentElement.dataset.home === '1' || document.documentElement.dataset.dong === '1' || location.pathname.startsWith('/my/') || location.pathname.startsWith('/apply/') || ['rent', 'parking', 'muin', 'pharmacy', 'clinic', 'sports', 'toilet', 'childcare'].includes(document.documentElement.dataset.tool ?? ''));

type Opts = { signal: AbortSignal; settle: (s: SheetState) => void; initial: () => SheetState };

export function mountSheet(o: Opts) {
  const html = document.documentElement;
  const sig = { signal: o.signal };
  let state: SheetState = 'peek';
  let before: SheetState = 'peek'; // 카드를 닫으면 돌아갈 단
  const main = () => document.getElementById('main')!;
  // 아래 고정된 것들 높이: 상세 길찾기 바 + 폰 메뉴 줄(구조 v4). 시트는 그 위에 앉는다
  const bb = () => (document.querySelector<HTMLElement>('#v-bottom [data-bottom-bar]')?.offsetHeight ?? 0) + (document.querySelector<HTMLElement>('.v-tab')?.offsetHeight ?? 0) + (document.querySelector<HTMLElement>('html.has-nt #kk-nt')?.offsetHeight ?? 0); // 폰 공지 한 줄 띠(메뉴 줄 바로 위)

  // 지도 화면(peek)은 본문 0, 목록 화면(full)은 메뉴 줄 위 전체
  const heights = () => {
    const full = innerHeight - bb();
    return { peek: 0, half: full, full, card: 0 } as Record<SheetState, number>;
  };

  // 지도 ↔ 목록 버튼 하나(본문 밖, 메뉴 줄 바로 위). 옛 손잡이·한 줄 답 자리는 지운다
  const ICON_LIST = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/></svg>';
  const ICON_MAP = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2Z"/><path d="M9 4v14M15 6v14"/></svg>';
  const toggle = () => {
    let b = document.getElementById('sh-toggle') as HTMLButtonElement | null;
    if (!b) {
      b = document.createElement('button');
      b.type = 'button'; b.id = 'sh-toggle'; b.className = 'sh-toggle'; b.setAttribute('aria-controls', 'main');
      document.body.append(b);
    }
    return b;
  };
  const decorate = () => {
    main().querySelectorAll(':scope > .sh-handle, :scope > .sh-peek').forEach((e) => e.remove());
    toggle();
  };
  const fillPeek = () => {};

  const label = () => {
    const b = toggle();
    const list = state === 'full';
    b.innerHTML = `${list ? ICON_MAP : ICON_LIST}<span>${list ? '지도로 보기' : '목록으로 보기'}</span>`;
    b.setAttribute('aria-expanded', String(list));
    b.hidden = state === 'card';
  };

  let settleT = 0;
  const set = (s: SheetState, animate = true) => {
    if (s === 'half') s = 'full';
    if (s !== 'card' && state !== 'card') before = s;
    state = s;
    html.dataset.sheet = s; // 높이 재기 전에(접힘 한 줄 답은 이 값이 있어야 보인다)
    const H = heights();
    html.style.setProperty('--sh', `${H[s]}px`);
    html.style.setProperty('--bb', `${bb()}px`);
    // 지도 칸: 펼침·카드에선 그대로(지도는 시트 뒤에 있거나 카드가 덮는다)
    if (s === 'peek') html.style.setProperty('--shm', `${bb() + 20}px`);
    label();
    clearTimeout(settleT);
    settleT = window.setTimeout(() => o.settle(s), animate && !reduced() ? 240 : 0);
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
    document.getElementById('sh-toggle')?.remove();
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
  document.addEventListener('sheet:to', (e) => { const t = (e as CustomEvent<SheetState>).detail; if (sheetOn() && state === 'full' && t !== 'full') set('peek'); }, sig); // 지도가 보이게: 목록이면 지도 화면으로
  // ---- 지도 ↔ 목록 버튼 ----
  document.addEventListener('click', (e) => {
    if (!sheetOn() || !(e.target as Element).closest?.('#sh-toggle')) return;
    html.classList.add('sh-swap'); window.setTimeout(() => html.classList.remove('sh-swap'), 200);
    // 뒤로 가기로 목록을 닫는다(2026-12-04 설계도 3-10 #9): 목록으로 갈 때 주소가 같은 기록 한 칸, 버튼으로 지도로 돌아오면 그 칸을 거둔다
    if (state === 'full' && history.state?.kkList) { set('peek'); history.back(); return; }
    set(state === 'full' ? 'peek' : 'full');
    if (state === 'full') { main().scrollTop = 0; history.pushState({ ...(history.state ?? {}), kkList: 1 }, ''); }
  }, sig);
  addEventListener('popstate', () => { if (sheetOn() && state === 'full' && !history.state?.kkList) set('peek'); }, sig);
  // 키보드(Tab)로 본문 안(위치 줄·손잡이 밖)에 들어가면 펼쳐서 보이게. 터치·스크립트가 옮긴 초점은 그대로
  let kb = false;
  document.addEventListener('keydown', (e) => { if (e.key === 'Tab') kb = true; }, sig);
  document.addEventListener('pointerdown', () => { kb = false; }, sig);
  document.addEventListener('focusin', (e) => {
    // 키보드로 지도(핀·확대 버튼)에 들어갔는데 시트가 펼쳐져 지도를 덮고 있으면 접어서 초점이 보이게(WCAG 2.4.11)
    if (sheetOn() && kb && state === 'full' && (e.target as Element).closest?.('#map-pane')) { set('peek'); return; }
    // 손가락으로 시트 안 글자 칸(콕보기 역 찾기·건물 이름 찾기)을 누르면 키보드가 아래 절반을 덮는다 → 시트를 끝까지 올려 칸이 키보드 위에 오게(2026-12-01 점검)
    const tx = e.target as Element;
    if (sheetOn() && !kb && state !== 'full' && tx.matches?.('input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=button]), textarea') && tx.closest('#main') && !tx.closest('.v-place')) { set('full'); return; }
    if (!sheetOn() || state === 'full' || !kb) return;
    const t = e.target as Element;
    if (!t.closest?.('#main') || t.closest('.v-place')) return;
    set('full');
  }, sig);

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
