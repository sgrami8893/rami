// 새 지도 v2 껍데기(2026-11-26 사용자 '지도도 예전 것 고려 없이 가장 편하게').
// 원칙
// 1) 지도는 목록이 보여 주는 것만 보여 준다. 지금 화면의 하위 지역만 색·숫자, 이웃은 흐리게.
// 2) 지도를 누르는 것 = 목록 줄을 누르는 것. PC는 그 페이지로 이동(지도는 그대로), 모바일은 요약 카드 1장 + '자세히 보기'.
// 3) 목록 줄에 마우스를 올리면 지도 칸이 강조되고, 지도 칸에 올리면 목록 줄이 강조된다([data-key]).
// 4) 지도 위 조작은 확대·축소와 작은 범례뿐. 단계 막대·선택 상자 없음, 확대해도 범위가 저절로 바뀌지 않는다.
// 모바일: '지도' 알약(data-map-open) → 전체 화면 대화상자, '목록'·뒤로 가기·Esc로 닫는다.
import { initSoftNav, type SwapDetail } from '../soft-nav.ts';
import { LG, reduced, holdPins, holdCut } from './base.ts';
import { holdFromMe, meHeld } from '../geo-hold.ts';
import { toast } from '../ui/toast.ts';
import { emptyBox, ES_ICONS, type EmptyAction } from '../ui/empty.ts';
import { mountSheet, sheetOn, type SheetState } from './sheet.ts';

export type Focus = Record<string, string | undefined>;
export type Pick = { key: string; title: string; sub?: string; value?: string; note?: string; href?: string | null; linkLabel?: string;
  /** 생활 지도 상세 카드(map/place-card.ts): PC에서도 넘어가지 않고 카드에 채운다. 카드가 열린 뒤 body를 받는다 */
  detail?: (body: HTMLElement) => void };
export interface Layer {
  /** 본문이 바뀌어 초점(지역)이 옮겨졌다 */
  focus(f: Focus, quiet?: boolean): void;
  hover(key: string | null): void;
  /** 목록 필터와 같은 조건으로 거르기(null = 모두) */
  filter?(keys: Set<string> | null): void;
  /** 맞추기가 끝나는 때를 알리려면 Promise를 돌려준다(그 뒤에 reveal) */
  resize(): void | Promise<unknown>;
  /** 고른 동·건물·핀이 지금 보이는 칸 밖이면 옮겨 온다(모바일 시트 높이가 바뀐 뒤) */
  reveal?(tries?: number): void;
  /** 핀 지도: 본문만 바뀐 이동에서 핀·고른 핀을 새 화면 것으로 */
  repin?(quiet?: boolean): void;
  /** 목록 줄을 눌렀다: 그 핀으로 지도를 옮기고 카드를 연다(약국·병원·체육관·화장실처럼 따로 화면이 없는 곳) */
  select?(key: string): void;
  /** '내 주변': 내 위치 점(좌표는 지도 메모리에만) */
  me?(pt: { lat: number; lng: number }, lots?: { lat: number; lng: number; name: string; href: string; tag: string; tone: string }[]): void;
  destroy(): void;
}
export type Ctx = {
  pane: HTMLElement; canvas: HTMLElement;
  /** 지도에서 무엇을 골랐다: PC면 이동, 모바일이면 카드 */
  pick(p: Pick, viaKeyboard?: boolean): void;
  /** 지도 칸에 마우스가 올라갔다(목록 줄 강조) */
  hovered(key: string | null): void;
  /** 이 이름으로 시작하는 카드가 열려 있으면 닫는다(전월세 종류를 바꿔 그 건물이 지도에서 빠질 때) */
  unpick?(prefix: string): void;
  /** 이 화면을 떠나면(dnkk:unmount) 중단된다. 다 뜨기 전에 떠났으면 늦게 끝난 그리기를 하지 않는다(2026-12-07 메뉴 연타 핀 겹침) */
  signal?: AbortSignal;
};

let inited = false;
let teardown: (() => void) | null = null;
export function initMapView() {
  if (!inited) {
    inited = true;
    document.addEventListener('dnkk:unmount', () => { teardown?.(); teardown = null; });
    document.addEventListener('dnkk:swap', (e) => { const d = (e as CustomEvent<SwapDetail>).detail; if (d.remount) { setup(); return; }
      // 같은 지도에서 다른 지역으로(목록·검색에서 고름): 핀을 지우고 다시 그리는 사이가 비지 않게 옛 핀 그림을 남긴다. 지도를 끌어 주소만 따라가는 조용한 이동은 핀이 그대로라 뺀다
      const m = (window as unknown as { kkMap?: Leaflet.Map }).kkMap; if (!d.quiet && m) { holdPins(m); if (new URL(d.url, location.href).pathname === '/kok/') holdCut(m, 80); /* 동네 찾기 첫 화면은 이름표 없이 시작한다: 집값 이름표를 오래 남기지 않는다 */ } });
  }
  setup();
  initSoftNav();
}

const MENU_VIEW = 'dnkk:menu-view';
let menuMem: string | null = null; // 내 위치에서 온 자리는 저장소 대신 여기(탭 메모리)
// 메뉴(PC 왼쪽 세로 메뉴·폰 아래 메뉴)를 누르는 순간의 지도 자리를 적어 둔다. 새 화면 지도가 뜨면 위에서 이어 붙인다
if (!(window as unknown as { __kkMenuView?: 1 }).__kkMenuView) { (window as unknown as { __kkMenuView?: 1 }).__kkMenuView = 1;
  // 2026-12-04 설계도 3-10 #10: 본문 링크(동 화면 '재계약·사면' 줄, 목록 줄 등)로 지도 화면끼리 옮길 때도 적는다(soft). 이건 새 화면이 같은 지역일 때만 이어 받는다
  document.addEventListener('click', (e) => { const a = (e.target as Element).closest?.<HTMLAnchorElement>('.v-logo[href], .v-tools a[href], .v-tab a[href], #main a[href], .kd-mseg a[href], .v-lchips a[href], .kk-swm a[href]'); /* 지도 위 칩 줄(묶음·층 칩)로 옮길 때도 보던 자리를 이어 간다: 칩을 누를 때마다 지도가 수도권 전체로 튀며 번쩍였다(2026-12-07) */ const m = (window as unknown as { kkMap?: { getCenter: () => { lat: number; lng: number }; getZoom: () => number; getContainer: () => HTMLElement } }).kkMap;
    if (!a || !m || !m.getContainer().isConnected || !(m as unknown as { _loaded?: boolean })._loaded) return; /* 지도가 자리를 잡기 전에 누르면 적을 자리가 없다(2026-12-08 급한 사람 검사: 'Set map center and zoom first') */ const c = m.getCenter();
    const u = new URL(a.href, location.href); if (u.origin !== location.origin) return;
    const v = JSON.stringify({ lat: c.lat, lng: c.lng, z: m.getZoom(), t: Date.now(), to: u.pathname, soft: !a.closest('.v-logo, .v-tools, .v-tab, .kd-mseg, .v-lchips, .kk-sw, .kk-swm') });
    // 내 위치로 옮긴 자리면 기기 저장소에 남기지 않고 이 탭 메모리로만 넘긴다(geo-hold.ts)
    if (meHeld()) { menuMem = v; return; }
    try { sessionStorage.setItem(MENU_VIEW, v); } catch { /* 없음 */ } }, true); }
// 뒤로 가기로 돌아오면 떠날 때 보던 지도 자리와 열어 둔 카드를 되살린다(2026-12-03 버그 찾기 12번: 홈 → 아현동 → 이 동네 자세히 → 뒤로 하면
// 카드가 사라지고 지도가 처음 자리로 돌아갔다). 지도가 멈출 때마다 이 주소의 자리를 적어 둔다. 카드(동 코드)는 둘러보기 지도가 적는다(explore.ts)
export const BACK_VIEW = 'dnkk:bv:';
type BackView = { lat: number; lng: number; z: number; sel?: string | null };
const isBackNav = () => { const w = window as unknown as { __kkPop?: number; __kkBackUsed?: 1 }; if (w.__kkPop && Date.now() - w.__kkPop < 8000) return true;
  if (w.__kkBackUsed) return false; w.__kkBackUsed = 1; return (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined)?.type === 'back_forward'; };
export function noteBackView(v: Partial<BackView>) { if (meHeld() && ('lat' in v || 'lng' in v)) return; try { const k = BACK_VIEW + location.pathname; const o = JSON.parse(sessionStorage.getItem(k) ?? '{}') as Partial<BackView>; sessionStorage.setItem(k, JSON.stringify({ ...o, ...v })); } catch { /* 없음 */ } }
const rowsOf = () => [...document.querySelectorAll<HTMLElement>('#main [data-key], #main [data-map-id]')];
const keyOf = (r: HTMLElement) => r.dataset.key ?? r.dataset.mapId ?? '';

function setup() {
  const pane = document.getElementById('map-pane');
  if (!pane || pane.dataset.bound) return;
  pane.dataset.bound = '1';
  const canvas = pane.querySelector<HTMLElement>('.map-canvas')!;
  const card = pane.querySelector<HTMLElement>('.mv-card');
  const ac = new AbortController();
  const sig = { signal: ac.signal };
  document.documentElement.classList.add('has-map');
  const showPills = () => document.querySelectorAll<HTMLElement>('[data-map-open]').forEach((b) => { b.hidden = false; });
  showPills();
  // 아래로 스크롤하면 알약을 숨기고, 위로 올리거나 맨 아래면 다시(2026-11-27 '지도 버튼이 문장을 가려')
  let lastY = scrollY;
  addEventListener('scroll', () => {
    const y = scrollY, end = y + innerHeight >= document.documentElement.scrollHeight - 8;
    if (Math.abs(y - lastY) < 6) return;
    document.documentElement.classList.toggle('pill-tuck', y > lastY && y > 40 && !end);
    lastY = y;
  }, { passive: true, ...sig });

  let layer: Layer | null = null;
  let loading: Promise<Layer> | null = null;
  let pendingFilter: Set<string> | null | undefined;
  let hoverRow: HTMLElement | null = null;
  let pendingMe: { focus: Focus; pt: { lat: number; lng: number } } | null = null;

  // ---- 카드(모바일 전용. PC는 바로 이동) ----
  let cardKey: string | null = null;
  // 모바일 시트(sheet.ts). 아래 closeCard·fillCard가 쓰므로 먼저 선언
  let sheet: ReturnType<typeof mountSheet> | null = null;
  const closeCard = () => { if (card) card.hidden = true; cardKey = null; sheet?.card(false); for (const r of rowsOf()) r.removeAttribute('data-active'); };
  // 뒤로 가기로 카드를 닫는다(2026-12-04 설계도 3-10 #9): 카드를 열 때 주소가 같은 기록 한 칸, 사람이 ✕·Esc로 닫으면 그 칸을 거둔다
  const userClose = () => { const had = !card?.hidden, quiet = card?.dataset.quiet === '1'; closeCard(); if (had && !quiet && history.state?.kkCard) history.back(); };
  addEventListener('popstate', () => { if (card && !card.hidden && !history.state?.kkCard) closeCard(); }, sig);
  const fillCard = (p: Pick, kb = false) => {
    if (!card) return;
    const set = (sel: string, t?: string | null) => { const el = card.querySelector<HTMLElement>(sel); if (el) { el.textContent = t ?? ''; el.hidden = !t; } };
    set('.mv-card-title', p.title); set('.mv-card-sub', p.sub); set('.mv-card-value', p.value); set('.mv-card-note', p.note);
    const body = card.querySelector<HTMLElement>('.mv-card-body');
    card.classList.toggle('is-detail', !!p.detail);
    if (body) { body.replaceChildren(); body.hidden = !p.detail; }
    const a = card.querySelector<HTMLAnchorElement>('.mv-card-link');
    if (a) { a.hidden = !p.href || !!p.detail; if (p.href) a.href = p.href; const lb = p.linkLabel ?? '자세히 보기'; if (a.firstChild?.nodeType === 3) a.firstChild.textContent = lb; a.setAttribute('aria-label', p.linkLabel ? lb : `${p.title} 자세히 보기`); }
    if (card.hidden && !history.state?.kkCard) history.pushState({ ...(history.state ?? {}), kkCard: 1 }, '');
    card.hidden = false; cardKey = p.key;
    sheet?.card(true);
    if (body && p.detail) p.detail(body);
    if (kb) card.focus();
  };
  card?.querySelector('.mv-card-close')?.addEventListener('click', userClose);
  card?.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); userClose(); } });
  card?.querySelector('.mv-card-link')?.addEventListener('click', () => { closeSheet(true); });

  const ctx: Ctx = {
    signal: ac.signal,
    pane, canvas,
    pick(p, kb) {
      // 2026-12-03 사용자: 마우스를 올릴 때는 목록을 움직이지 말고, 눌렀을 때만 그 줄로 스크롤
      // 지도에서 고른 곳을 목록에서도 표시(2026-12-04 사용자 '지도에서 눌렀을 때 목록 위치로 스크롤이 안 됨'). 위에 붙은 칸에 가리지 않게 가운데로
      { const rows = rowsOf(), row = rows.find((r) => keyOf(r) === p.key);
        for (const r of rows) if (r !== row) r.removeAttribute('data-active');
        if (row) { row.setAttribute('data-active', ''); if (LG.matches && row.offsetParent !== null) row.scrollIntoView({ block: 'center', behavior: reduced() ? 'auto' : 'smooth' }); } }
      if ((LG.matches || (sheetOn() && canvas.dataset.kind === 'rent')) && p.href && !p.detail) { void import('../soft-nav.ts').then((m) => m.navigate(new URL(p.href!, location.href))); return; }
      if (cardKey === p.key && !card?.hidden) { userClose(); return; }
      fillCard(p, kb);
    },
    unpick(prefix) { if (cardKey?.startsWith(prefix) && !card?.hidden) closeCard(); },
    hovered(key) {
      hoverRow?.classList.remove('is-hover'); hoverRow = null;
      if (!key || !LG.matches) return;
      hoverRow = rowsOf().find((r) => keyOf(r) === key) ?? null;
      if (!hoverRow || hoverRow.offsetParent === null) { hoverRow = null; return; }
      hoverRow.classList.add('is-hover');
    },
  };

  const gone: Layer = { focus: () => {}, hover: () => {}, resize: () => {}, destroy: () => {} };
  const ensure = () => (loading ??= (async () => {
    const kind = canvas.dataset.kind;
    const mod = kind === 'rent' ? await import('./rent.ts') : kind === 'explore' ? await import('./explore.ts') : kind === 'my' ? await import('./my.ts') : kind === 'apply' ? await import('./apply.ts') : await import('./pins.ts');
    // 지도를 그대로 둔 채 옮겨 왔고(메뉴·칩 줄) 보던 자리를 이어 갈 거면, 새 화면이 뜨는 동안 지도 자리를 잠근다(2026-12-07 사용자 '화면들 깜빡이는 게 너무 싫은데').
    // 안 잠그면 새 화면이 먼저 자기 자리(수도권 전체 등)로 튀었다가 0.7초 뒤 보던 자리로 돌아와 지도가 두 번 번쩍였다. 아래에서 자리를 이어 붙일 때 푼다
    let unlock: (() => void) | null = null;
    try { const v = JSON.parse(menuMem ?? sessionStorage.getItem(MENU_VIEW) ?? 'null') as { z: number; t: number; to: string; soft?: boolean } | null;
      const m = (window as unknown as { kkMap?: Record<string, unknown> & { getContainer: () => HTMLElement } }).kkMap;
      if (v && m && m.getContainer() === canvas && !v.soft && Date.now() - v.t < 30000 && v.to === location.pathname && !/^\/(my|kok|apply)\//.test(location.pathname) && !(kind === 'explore' && v.z < 12)) {
        const names = ['setView', 'fitBounds', 'flyTo', 'flyToBounds', 'panTo', 'setZoom'];
        for (const n of names) m[n] = () => m;
        unlock = () => { for (const n of names) delete m[n]; unlock = null; };
      }
    } catch { /* 저장소를 못 쓰면 잠그지 않음 */ }
    let l: Layer;
    // 다 뜨기 전에 다른 화면으로 옮겼으면(teardown이 이미 돎) 이 화면은 그리지 않는다(ctx.signal).
    // 안 그러면 늦게 끝난 옛 화면이 새 화면 위에 이름표·칩 줄·판을 한 벌 더 얹었다(2026-12-07 집 PC 점검: 첫 화면 로딩 중 메뉴 연타 → 판 두 벌·핀 3~4겹)
    if (ac.signal.aborted) { unlock?.(); return gone; }
    try { l = await mod.mount(ctx); } catch (e) { unlock?.(); throw e; }
    if (ac.signal.aborted) { unlock?.(); return gone; } // 옛 화면이 그린 것을 여기서 치우면(destroy) 같은 지도를 쓰는 새 화면 것까지 지워져 빈 지도가 됐다. 각 화면이 ctx.signal을 보고 스스로 그리지 않는다
    layer = l;
    // 스위치 줄에서 켠 장소 핀(설계도 0-3): 화면이 바뀌어도 같은 지도 위에 다시 얹는다. 담은 곳·동네 찾기엔 줄이 없어 얹지 않는다(pinsOn이 빈 목록)
    if (kind !== 'my') void Promise.all([import('./sw-pins.ts'), import('./switches.ts'), import('leaflet')]).then(([p, s, lf]) => { const m = (window as unknown as { kkMap?: Leaflet.Map }).kkMap; if (ac.signal.aborted || !m || m.getContainer() !== canvas) return; s.initSwitches(); p.attachSwPins(ctx, lf.default as unknown as typeof Leaflet, m); });
    // 메뉴를 바꿔도 보던 지도 자리를 이어 간다(2026-12-03 사용자 '누를 때마다 지도 위치 맞출 수 있나'). 메뉴 누를 때 적어 둔 자리(30초 안)만.
    // 담은 곳(담은 것을 한눈에)·동네 찾기(수도권에서 고르는 화면)는 그 화면이 정한 자리를 쓴다
    try { const raw = menuMem ?? sessionStorage.getItem(MENU_VIEW); menuMem = null;
      const v = JSON.parse(raw ?? 'null') as { lat: number; lng: number; z: number; t: number; to: string; soft?: boolean } | null;
      sessionStorage.removeItem(MENU_VIEW);
      const m = (window as unknown as { kkMap?: { setView: (c: [number, number], z: number, o?: object) => void; getBounds: () => { contains: (p: [number, number]) => boolean } } }).kkMap;
      // 메뉴로 옮기면 담은 곳·동네 찾기·임대·청약(수도권 공고를 한눈에, 2026-12-07 사용자 "임대청약지도 안 나와": 보던 동네에 머물러 공고 핀이 안 보였음) 빼고 늘, 본문 링크로 옮기면 새 화면이 맞춘 범위 안에 보던 자리가 있을 때만(같은 지역)
      const ok = v && m && Date.now() - v.t < 30000 && v.to === location.pathname && (v.soft ? !/^\/(my|kok|apply)\/$/.test(location.pathname) && m.getBounds().contains([v.lat, v.lng]) : !/^\/(my|kok|apply)\//.test(location.pathname));
      // 첫 화면은 동 이름표가 보이는 줌(12)보다 멀리서 온 자리는 이어 받지 않는다: 집값 수도권 전체(줌 9)에서 '동네'를 누르면 이름표 하나 없는 빈 지도가 됐다(2026-12-07)
      if (v && m && ok && !(kind === 'explore' && v.z < 12)) { const z = kind === 'explore' ? Math.min(v.z, 14) : v.z; /* 첫 화면은 옆 동 이름표도 보이게 줌 14까지만 이어 받는다(버그 70: 전월세 건물 단계 줌 16을 그대로 받아 이름표가 하나뿐) */ const go = () => m.setView([v.lat, v.lng], z, { animate: false }); requestAnimationFrame(go); setTimeout(() => { unlock?.(); go(); document.dispatchEvent(new CustomEvent('map:carried')); }, 700); } // PC는 지도 칸 크기가 늦게 잡혀 한 번 더
    } catch { /* 저장소를 못 쓰면 그 화면 자리 그대로 */ }
    if (unlock) setTimeout(() => unlock?.(), 800); // 이어 붙이기가 빠진 경우에도 잠금은 꼭 푼다
    try {
      const m = (window as unknown as { kkMap?: { setView: (c: [number, number], z: number, o?: object) => void; getCenter: () => { lat: number; lng: number }; getZoom: () => number; on: (e: string, f: () => void) => void; off: (e: string, f: () => void) => void } }).kkMap;
      const bv = isBackNav() ? JSON.parse(sessionStorage.getItem(BACK_VIEW + location.pathname) ?? 'null') as BackView | null : null;
      if (m && bv && Number.isFinite(bv.lat)) { const go = () => m.setView([bv.lat, bv.lng], bv.z, { animate: false }); requestAnimationFrame(go); setTimeout(() => { go(); if (bv.sel) document.dispatchEvent(new CustomEvent('map:reselect', { detail: bv.sel })); }, 700); }
      if (m) { let at = location.pathname; const onSw = (e: Event) => { if (!(e as CustomEvent<{ remount?: boolean }>).detail?.remount) at = location.pathname; }; document.addEventListener('dnkk:swap', onSw); /* 뒤로 가기 중(주소가 이미 바뀜) 떠나는 지도의 움직임은 적지 않는다 */
        const save = () => { if (m === (window as unknown as { kkMap?: unknown }).kkMap && location.pathname === at) { const c = m.getCenter(); noteBackView({ lat: c.lat, lng: c.lng, z: m.getZoom() }); } }; m.on('moveend', save); document.addEventListener('dnkk:unmount', () => { m.off('moveend', save); document.removeEventListener('dnkk:swap', onSw); }, { once: true }); }
    } catch { /* 없음 */ }
    canvas.querySelector('.map-loading')?.remove(); // 경계·핀까지 다 그린 뒤에 치운다
    if (pendingFilter !== undefined) l.filter?.(pendingFilter);
    if (pendingMe) { l.focus(pendingMe.focus); l.me?.(pendingMe.pt); pendingMe = null; }
    return l;
  })().catch((err) => {
    console.error('[map]', err);
    const el = canvas.querySelector('.map-loading');
    // 지도 칸을 흰 판으로 덮고 다시 시도·목록 보기(2026-12-01 빈 화면 B안). 폰은 '목록 보기'가 시트를 끝까지 올린다
    if (el) {
      const acts: EmptyAction[] = [{ label: '다시 시도', primary: true, icon: ES_ICONS.retry, onClick: () => location.reload() }];
      if (sheetOn()) acts.push({ label: '목록 보기', onClick: () => sheet?.set('full') });
      el.replaceChildren(emptyBox({ art: 'fail', title: '지도를 불러오지 못했어요', desc: navigator.onLine === false ? '인터넷 연결이 끊겨 있어요. 목록은 그대로 볼 수 있어요.' : '인터넷 연결이 잠시 불안정했을 수 있어요. 목록은 그대로 볼 수 있어요.', actions: acts }));
      el.classList.add('is-err');
    }
    toast(navigator.onLine === false ? '인터넷 연결이 끊겨 지도를 불러오지 못했어요. 목록은 그대로 볼 수 있어요.' : '지도를 불러오지 못했어요. 목록은 그대로 볼 수 있어요.', { key: 'map-fail' });
    throw err;
  }));
  teardown = () => { ac.abort(); sheet?.destroy(); layer?.destroy(); document.documentElement.classList.remove('map-sheet-open', 'has-map', 'pill-tuck'); };

  const initial = (): SheetState => {
    // 모바일 깔끔 버전(2026-11-30): 동 화면도 처음엔 접힘(지도가 먼저, 답은 한 줄). 올리면 자세히
    // 본문이 정한 처음 단(2026-11-30): 이사 준비는 펼침, 동네 비교는 반(지도에서 동네를 누르며 표를 봄)
    const want = document.querySelector<HTMLElement>('#main [data-sheet-start]')?.dataset.sheetStart;
    if (want === 'full' || want === 'half') return want;
    // 동네 찾기 '집 구경하기'(?home=1, 2026-12-02)는 목록 먼저(MapView 인라인과 같은 판정)
    if (canvas.dataset.kind === 'rent' && /[?&]home=1(&|$)/.test(location.search)) return 'full';
    if (canvas.dataset.kind === 'rent') return 'peek';
    return canvas.dataset.focusId ? 'half' : 'peek';
  };
  // 폰 동 화면(2026-12-08 사용자 시안 C): 지도 먼저 그대로 두고, 지도 아래쪽에 이 동 이름·한 줄·첫 숫자 카드(누르면 자세히). 5초 테스트에서 지도·가격만 보여 동네 소개인 줄 몰랐다
  if (document.documentElement.dataset.dong === '1' && !LG.matches) {
    const pk = document.createElement('button'); pk.type = 'button'; pk.className = 'dk-peek';
    const fill = () => {
      const nm = document.querySelector('#main .kokd-name')?.textContent?.trim() ?? '', intro = document.querySelector('#main .kokd-intro')?.textContent?.trim() ?? '';
      const h = document.documentElement.dataset, r = document.querySelector(`#main .rm-${h.rt ?? 'v'}${h.rk === 'w' ? 'w' : 'j'} .rrt-b:not(.rrt-none)`), rk = r?.querySelector('.k')?.textContent?.trim(), rb = r?.querySelector('b')?.textContent?.trim();
      pk.innerHTML = `<b>${nm}</b>${intro ? `<span>${intro}</span>` : ''}${rb ? `<em>${rk} <strong>${rb}</strong></em>` : ''}<i>자세히 보기 ›</i>`;
    };
    fill(); const mo = new MutationObserver(fill); mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-rt', 'data-rk'] }); ac.signal.addEventListener('abort', () => mo.disconnect());
    pk.addEventListener('click', () => document.getElementById('sh-toggle')?.click());
    pane!.append(pk); document.documentElement.classList.add("dk-peek-on"); ac.signal.addEventListener("abort", () => { pk.remove(); document.documentElement.classList.remove("dk-peek-on"); });
  }
  sheet = mountSheet({ signal: ac.signal, initial, settle: (s) => { if (s === 'full' || s === 'card') return; ensure().then((l) => Promise.resolve(l.resize()).then(() => l.reveal?.())).catch(() => {}); } });
  if (sheetOn()) ensure().catch(() => {});
  LG.addEventListener('change', () => { if (sheetOn()) ensure().catch(() => {}); }, sig);
  // 건물 카드(2026-11-27 제미나이 13:45 합의): 모바일 시트에서 건물 하나를 열면 시트 내용을 통째로 '이 건물'로(반 높이).
  // 동 페이지 나머지는 숨겼다가 '← 동 전체'(rent:bld-focus null)로 돌아온다. 본문 HTML은 그대로, 숨김 표시만.
  const unfocus = () => {
    document.documentElement.classList.remove('bld-card', 'm-full');
    document.querySelectorAll('[data-bf-hide]').forEach((e) => e.removeAttribute('data-bf-hide'));
  };
  let bfPrev: SheetState | null = null; // 건물 전체 화면 열기 전 시트 높이(닫으면 그대로)
  document.addEventListener('rent:bld-focus', (ev) => {
    if (!sheetOn()) return;
    const d0 = (ev as CustomEvent<{ id: string | null } | null>).detail;
    const d = d0?.id ? d0 : null; // 종류가 바뀌어 닫힘(id 없음)도 닫힘으로
    const m = document.getElementById('main')!;
    unfocus();
    if (d) {
      const hist = m.querySelector<HTMLElement>('#rent-bld .bld-hist');
      for (let el: HTMLElement | null = hist; el && el !== m; el = el.parentElement) {
        for (const sib of el.parentElement?.children ?? []) {
          if (sib !== el && !sib.matches('.sh-handle, .v-place')) sib.setAttribute('data-bf-hide', '');
        }
      }
      document.documentElement.classList.add('bld-card', 'm-full');
    }
    // 폰 건물 화면은 전체 화면(2026-12-01 사용자 '호갱처럼 상세 전환'): 열면 끝까지, 닫으면 반으로(지도는 그대로 밑에 있어 같은 자리)
    const was = document.documentElement.dataset.sheet;
    if (d && was !== 'full' && !bfPrev) bfPrev = was as SheetState;
    sheet?.set(d ? 'full' : bfPrev ?? 'half');
    if (!d) bfPrev = null;
    requestAnimationFrame(() => { m.scrollTop = 0; });
  }, sig);
  // 겹친 알약 목록(rent:bld-group): 시트를 반으로 올리고 건물 목록을 맨 위에
  document.addEventListener('rent:bld-group', () => {
    if (!sheetOn()) return;
    sheet?.set('half');
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const t = document.getElementById('tab-bld'), m = document.getElementById('main')!;
      if (t) m.scrollTop += t.getBoundingClientRect().top - m.getBoundingClientRect().top - 52;
    }));
  }, sig);
  document.addEventListener('rent:mode', () => sheet?.refreshPeek(), sig);
  // 모바일 '색 기준' 알약(전월세 범례는 2026-12-01 칸 색칠과 함께 없앰, 버튼이 없으면 아무것도 안 함)
  const lgBtn = pane.querySelector<HTMLButtonElement>('.mv-legend-btn');
  lgBtn?.addEventListener('click', () => {
    const open = lgBtn.getAttribute('aria-expanded') !== 'true';
    lgBtn.setAttribute('aria-expanded', String(open));
    pane.querySelector('.mv-legend')?.classList.toggle('is-open', open);
  }, sig);

  // ---- 모바일 전체 화면 ----
  let opener: HTMLElement | null = null;
  const isOpen = () => pane.hasAttribute('data-open');
  const openSheet = (from: HTMLElement | null) => {
    opener = from;
    pane.setAttribute('data-open', ''); pane.setAttribute('role', 'dialog'); pane.setAttribute('aria-modal', 'true');
    document.documentElement.classList.add('map-sheet-open');
    history.pushState({ ...(history.state ?? {}), dnkkMap: 1 }, '');
    pane.querySelector<HTMLElement>('.map-bar [data-map-close]')?.focus();
    ensure().then((l) => l.resize()).catch(() => {});
  };
  function closeSheet(silent = false) {
    if (!isOpen()) return;
    const p = pane!;
    p.removeAttribute('data-open'); p.removeAttribute('role'); p.removeAttribute('aria-modal');
    document.documentElement.classList.remove('map-sheet-open');
    closeCard();
    if (!silent && history.state?.dnkkMap) history.back();
    if (!silent) opener?.focus();
    opener = null;
  }
  document.addEventListener('click', (e) => {
    const b = (e.target as Element).closest?.('[data-map-open]') as HTMLElement | null;
    if (b) openSheet(b);
  }, sig);
  pane.querySelectorAll('[data-map-close]').forEach((b) => b.addEventListener('click', () => closeSheet()));
  addEventListener('popstate', () => { if (isOpen() && !history.state?.dnkkMap) closeSheet(true); }, sig);
  pane.addEventListener('keydown', (e) => {
    if (!isOpen()) return;
    if (e.key === 'Escape') { closeSheet(); return; }
    if (e.key !== 'Tab') return;
    const f = [...pane.querySelectorAll<HTMLElement>('a[href], button, [tabindex="0"]')].filter((x) => !x.hidden && x.offsetParent !== null && x.getAttribute('aria-hidden') !== 'true');
    if (!f.length) return;
    const [first, last] = [f[0], f[f.length - 1]];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });
  LG.addEventListener('change', () => { if (LG.matches) { closeSheet(true); closeCard(); ensure().catch(() => {}); } layer?.resize(); }, sig);
  if (LG.matches) {
    // 첫 화면은 바로(2026-12-03 개선 20: 한가한 때를 기다리다 이름표가 늦었다). 다른 화면은 한가할 때, 길어도 0.3초 안에
    const idle = (window as unknown as { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => void }).requestIdleCallback;
    if (canvas.dataset.kind === 'explore' || !idle) ensure().catch(() => {}); else idle(() => ensure().catch(() => {}), { timeout: 300 });
  }

  // ---- 목록 ↔ 지도 ----
  const main = document.getElementById('main')!;
  main.addEventListener('mouseover', (e) => {
    if (!LG.matches) return;
    const r = (e.target as Element).closest?.('[data-key], [data-map-id]') as HTMLElement | null;
    layer?.hover(r ? keyOf(r) : null);
  }, sig);
  main.addEventListener('mouseleave', () => layer?.hover(null), sig);
  // 목록 줄 누르면 지도가 그 곳으로(2026-12-04 사용자 '주차장 빼고는 목록 눌렀다고 지도 이동하지 않는다').
  // 주차장·발급기는 이름 링크가 자세한 화면(고른 핀)으로 넘어가서 이미 옮겨 간다. 따로 화면이 없는 약국·병원·체육관·화장실 줄만 여기서.
  // 전화·길찾기·주소 복사 같은 줄 안 버튼·링크는 그대로 둔다(이름 버튼 data-map-go만 예외)
  main.addEventListener('click', (e) => {
    const t = e.target as Element;
    const r = t.closest?.('[data-map-id]') as HTMLElement | null;
    if (!r || !r.querySelector('[data-map-go]')) return;
    const ctl = t.closest('a, button, input, select, summary, label, [role="button"]');
    if (ctl && !ctl.hasAttribute('data-map-go')) return;
    const key = keyOf(r);
    const go = (l: Layer) => l.select?.(key);
    if (!LG.matches && !sheetOn() && !isOpen()) openSheet(r.querySelector<HTMLElement>('[data-map-go]'));
    if (layer) go(layer); else ensure().then(go).catch(() => {});
  }, sig);
  main.addEventListener('focusin', (e) => {
    if (!LG.matches) return;
    const r = (e.target as Element).closest?.('[data-key], [data-map-id]') as HTMLElement | null;
    layer?.hover(r ? keyOf(r) : null);
  }, sig);
  const syncFilter = () => {
    const rows = rowsOf().filter((r) => r.hasAttribute('data-map-id'));
    // 이 화면 목록에 지도 핀이 없어도(좌표 없는 지역) 조건 칩은 다른 지역 핀에 걸리게 다시 그린다
    if (!rows.length) { if (layer?.filter) layer.filter(null); return; }
    const ids = new Set(rows.filter((r) => !r.hidden).map(keyOf));
    const all = ids.size === rows.length ? null : ids;
    if (layer?.filter) layer.filter(all); else pendingFilter = all;
  };
  document.addEventListener('list:filtered', syncFilter, sig);
  syncFilter();

  // '내 주변'(near.ts): 지도를 내 동으로 옮기고 내 위치 점을 찍는다
  document.addEventListener('map:near', (ev) => {
    holdFromMe(); // 이 자리는 내 위치: 손으로 움직이기 전까지 동 화면 따라가기·지도 자리 저장 안 함(geo-hold.ts)
    const d = (ev as CustomEvent<{ focus: Focus; pt: { lat: number; lng: number }; lots?: { lat: number; lng: number; name: string; href: string; tag: string; tone: string }[] }>).detail;
    if (canvas.dataset.kind !== 'rent') { const me = (l: Layer) => l.me?.(d.pt, d.lots); if (layer) me(layer); else if (LG.matches) ensure().then(me).catch(() => {}); return; }
    const run = (l: Layer) => { l.focus(d.focus); l.me?.(d.pt); };
    if (layer) run(layer); else { canvas.dataset.focus = JSON.stringify(d.focus); pendingMe = d; if (LG.matches) ensure().catch(() => {}); }
  }, sig);
  // 지도를 움직여 위쪽 지역 고르기 줄이 바뀌면 화면 읽기 프로그램에 조용히(polite) 한 번 알린다.
  // 움직이는 동안 여러 번 바뀌어도 멈춘 뒤 마지막 것만, 같은 곳이면 다시 알리지 않는다
  let placeTmr = 0, lastPlace = '';
  const PLACEHOLDER = new Set(['시·도', '수도권 전체', '시·군·구', '동']);
  const tellPlace = () => {
    clearTimeout(placeTmr);
    placeTmr = window.setTimeout(() => {
      const names = [...document.querySelectorAll<HTMLElement>('#main [data-place] summary')].map((x) => x.textContent?.trim() ?? '').filter((t) => t && !PLACEHOLDER.has(t));
      const now = names.length ? names.join(' ') : '수도권 전체';
      if (now === lastPlace) return;
      lastPlace = now;
      void import('../copy.ts').then((m) => m.announce(`지도 가운데 지역: ${now}`));
    }, 1200);
  };
  sig.signal.addEventListener('abort', () => clearTimeout(placeTmr));
  // 본문만 바뀐 이동(같은 지도 종류): 지도는 그대로 두고 초점만 옮긴다
  document.addEventListener('dnkk:swap', (ev) => {
    const d = (ev as CustomEvent<SwapDetail>).detail;
    if (d.remount) return;
    // 지도를 움직여 가운데 동네가 바뀐 것(quiet): 지도·시트 단계는 그대로, 본문과 초점만 새 동네로
    if (d.quiet) { tellPlace(); if (canvas.dataset.kind === 'rent') { if (d.focus) { canvas.dataset.focus = JSON.stringify(d.focus); layer?.focus(d.focus, true); } } else layer?.repin?.(true); sheet?.swapped(true); syncFilter(); return; }
    closeSheet(true); closeCard(); showPills();
    hoverRow = null;
    if (canvas.dataset.kind === 'rent') { if (d.focus) { canvas.dataset.focus = JSON.stringify(d.focus); if (layer) layer.focus(d.focus); } }
    else layer?.repin?.();
    unfocus();
    sheet?.swapped();
    syncFilter();
  }, sig);
}
