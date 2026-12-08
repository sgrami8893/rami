// 합친 한 장 지도의 스위치 줄(설계도 0-3, 2026-12-08 사용자 'B 스위치 줄' 고름).
// 지도 화면 어디서나 같은 줄 [집값][지하철역][약국][임대·청약][+ 더 보기]. 집값 · 임대·청약은 이제 메뉴 칸이 아니라 여기서 켠다.
// - 동마다 숫자(두드러진 점·집값·재계약 오른 폭·역까지·출근 시간·공원·천)는 하나만: 이미 있는 화면(/, /rent/…, /?v=)으로 지도를 둔 채 옮긴다(링크라 옛 주소·검색 유입 그대로).
// - 장소 핀(지하철역·약국·병원…)은 세 개까지 같이: 어느 화면 위에나 작은 핀으로 얹고(sw-pins.ts), 화면을 옮겨도 남는다. 주소엔 ?p=subway,pharmacy.
// 줄은 화면마다 그 화면 칩 줄 맨 앞 칸([data-sw-host])에 그린다(첫 화면 .kd-mseg.ex-lay · 집값 .v-rentmode · 장소 화면 .v-lchips · 임대·청약 .kd-mseg).
import { toast } from '../ui/toast.ts';
import { ICONS } from '../../lib/icons.ts';

export type PinK = 'subway' | 'pharmacy' | 'clinic' | 'childcare' | 'sports' | 'parking' | 'toilet' | 'apply' | 'cctv';
export type NumK = 'a' | 'rent' | 'renew' | 'st' | 'hub' | 'gr';
// 지하철 아이콘은 묶음 '오가기'와 같은 그림(map-groups.ts)
const TRAIN = '<rect x="6" y="3.5" width="12" height="13" rx="3"/><path d="M6 11h12M9.5 14h.01M14.5 14h.01M8.5 20.5l1.5-4M15.5 20.5l-1.5-4"/>';
export const PINS: { k: PinK; label: string; ic: string }[] = [
  { k: 'subway', label: '지하철역', ic: TRAIN },
  { k: 'pharmacy', label: '약국', ic: ICONS.pill },
  { k: 'clinic', label: '병원', ic: ICONS.clinic },
  { k: 'childcare', label: '어린이집', ic: ICONS['baby-carriage'] },
  { k: 'sports', label: '체육관', ic: ICONS.sports },
  { k: 'parking', label: '주차장', ic: ICONS['square-parking'] },
  { k: 'toilet', label: '화장실', ic: ICONS.toilet },
  { k: 'apply', label: '임대·청약', ic: ICONS.apply },
  { k: 'cctv', label: 'CCTV', ic: ICONS.cctv },
];
export const NUMS: { k: NumK; label: string; note: string }[] = [
  { k: 'a', label: '두드러진 점', note: '동마다 눈에 띄는 것 두 가지' },
  { k: 'rent', label: '집값', note: '최근 1년 실제 계약' },
  { k: 'renew', label: '재계약 오른 폭', note: '같은 집 앞뒤 계약' },
  { k: 'st', label: '역까지', note: '가까운 역까지 걸어서' },
  { k: 'hub', label: '출근 시간', note: '강남·여의도·광화문·판교' },
  { k: 'gr', label: '공원·천', note: '걸어서 닿는 공원과 물길' },
];
/** 줄에 늘 꺼내 두는 핀(나머지는 '더 보기' 안. 켜면 줄에도 보인다) */
const ROW: PinK[] = ['apply', 'subway', 'pharmacy'];
// 임대·청약 칩은 집값 바로 옆에 접수 중 공고 수와 함께(2026-12-08 사용자 "임대청약은 찾기 힘든데" → 시안 'A 칩을 앞으로 + 건수').
// 누르면 집값처럼 공고 목록 화면(/apply/)으로 간다. 다른 화면 위에 핀만 얹는 것은 '더 보기' 판에서.
let applyN = 0;
try { applyN = Number(sessionStorage.getItem('dnkk:apln') ?? 0) || 0; } catch { /* 없이 */ }
let applyAsked = false;
const askApplyN = () => { if (applyAsked) return; applyAsked = true;
  void import('../dv.ts').then(({ dv }) => fetch(dv('/geo/apply.json'))).then((r) => (r.ok ? r.json() : null)).then((j: { items?: unknown[] } | null) => {
    const n = j?.items?.length ?? 0; if (n === applyN) return; applyN = n; try { sessionStorage.setItem('dnkk:apln', String(n)); } catch { /* 없이 */ } paintSwitches(); }).catch(() => { applyAsked = false; }); };
const applyCnt = () => (applyN ? ` <span class="kk-swn">${applyN}<span class="sr-only">건 접수 중</span></span>` : '');
export const MAX_PINS = 3;
const isPin = (k: string): k is PinK => PINS.some((p) => p.k === k);
export const pinLabel = (k: PinK) => PINS.find((p) => p.k === k)!.label;
export const pinSvg = (k: PinK, s = 16) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${PINS.find((p) => p.k === k)!.ic}</svg>`;
const CHECK = '<svg class="kk-swck" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>';

// ---- 동 화면: 이 동네에서만 볼 수 있는 것(집값 · 생활 가게 · 출근 · 막차 …)은 동 화면이 알려 준다(kok-dong.ts). 하나만 ----
export type LocalItem = { k: string; label: string; note?: string };
export type Local = { title: string; base: string; items: () => LocalItem[]; on: () => string; pick: (k: string) => void };
let local: Local | null = null;
export const setLocal = (l: Local | null) => { local = l; paintSwitches(); };
export const clearLocal = (l: Local) => { if (local === l) { local = null; paintSwitches(); } };
const dongScreen = () => /^\/kok\/(?!to\/|uni\/)[^/]+\/[^/]+\/[^/]+\/$/.test(location.pathname);
const loc = () => (dongScreen() ? local : null);

// ---- 상태 ----
let on: PinK[] = [];
let read = false;
// 처음 읽을 때 주소에 ?p= 가 없으면 이 쪽을 처음 받은 주소도 본다(집값 첫 화면처럼 화면이 뜨면서 주소를 다듬는 곳은 ?p= 가 먼저 지워진다)
const firstP = () => { const q = new URLSearchParams(location.search).get('p'); if (q != null) return q;
  try { const u = new URL((performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined)?.name ?? '', location.href); return u.pathname === location.pathname ? (u.searchParams.get('p') ?? '') : ''; } catch { return ''; } };
const readUrl = () => { if (read) return; read = true; on = [...new Set(firstP().split(',').filter(isPin))].slice(0, MAX_PINS); };
/** 이 화면이 스스로 보여 주는 장소(약국 화면의 약국, 임대·청약 화면의 공고). 핀 세 개에 같이 센다 */
export const ownPin = (): PinK | null => { const s = location.pathname.split('/')[1] ?? ''; return isPin(s) && s !== 'subway' && s !== 'cctv' ? s : null; };
/** 스위치 줄이 있는 화면(첫 화면 · 집값 · 장소 6종 · 임대·청약) */
export const swScreen = () => location.pathname === '/' || location.pathname.startsWith('/rent/') || !!ownPin() || dongScreen();
/** 얹어 그릴 핀(이 화면이 스스로 그리는 것은 뺀다) */
export const pinsOn = (): PinK[] => { readUrl(); const own = ownPin(); return swScreen() ? on.filter((k) => k !== own).slice(0, own ? MAX_PINS - 1 : MAX_PINS) : []; };
const shown = (): PinK[] => { const own = ownPin(); return own ? [own, ...pinsOn()] : pinsOn(); };
export const numOn = (): NumK | null => {
  if (location.pathname === '/') { const v = new URLSearchParams(location.search).get('v'); return v === 'st' || v === 'hub' || v === 'gr' ? v : 'a'; }
  if (location.pathname.startsWith('/rent/')) { const d = document.documentElement.dataset; return d.rr === '1' && d.rs !== '1' ? 'renew' : 'rent'; }
  return null;
};

// ---- 주소 ----
let rentHref = '/rent/';
const numHref = (k: NumK) => (k === 'a' ? '/' : k === 'rent' ? rentHref : k === 'renew' ? `${rentHref}?r=1` : `/?v=${k}`);
const syncUrl = () => {
  if (!swScreen()) return;
  const u = new URL(location.href), want = on.join(',');
  if ((u.searchParams.get('p') ?? '') === want) return;
  if (want) u.searchParams.set('p', want); else u.searchParams.delete('p');
  history.replaceState(history.state, '', u.href.replace(/%2C/g, ','));
  void import('../soft-nav.ts').then((s) => s.noteUrl());
};
type MapLike = { getCenter(): unknown; getZoom(): number; on(e: string, f: () => void): void; off(e: string, f: () => void): void; getContainer(): HTMLElement };
const kkMap = () => (window as unknown as { kkMap?: MapLike }).kkMap ?? null;
let hrefT = 0;
const refreshHref = () => { clearTimeout(hrefT); hrefT = window.setTimeout(async () => {
  const m = kkMap(); if (!m || !m.getContainer().isConnected || !(m as unknown as { _loaded?: boolean })._loaded) return;
  const { toolAreaHref } = await import('./area-href.ts');
  const h = await toolAreaHref(m as never, 'rent');
  if (h === rentHref) return; rentHref = h;
  document.querySelectorAll<HTMLAnchorElement>('a[data-sw-n="rent"]:not([aria-current]), a[data-sw-n="renew"]:not([aria-current])').forEach((a) => a.setAttribute('href', numHref(a.dataset.swN as NumK)));
}, 120); };

// ---- 줄 그리기 ----
const chipPin = (k: PinK, own: PinK | null, set: PinK[]) => (k === own
  ? `<a class="kk-swc" data-sw-p="${k}" href="/" aria-current="true" aria-label="${pinLabel(k)} 끄기">${CHECK}${pinLabel(k)}${k === 'apply' ? applyCnt() : ''}</a>`
  : k === 'apply' && !set.includes(k) ? `<a class="kk-swc" data-sw-p="apply" href="/apply/">${CHECK}${pinLabel(k)}${applyCnt()}</a>`
  : `<button type="button" class="kk-swc" data-sw-p="${k}" aria-pressed="${set.includes(k)}">${CHECK}${pinLabel(k)}${k === 'apply' ? applyCnt() : ''}</button>`);
const rowHtml = () => {
  const n = numOn(), own = ownPin(), set = pinsOn();
  const rent = n === 'rent' || n === 'renew';
  const extraN = n && n !== 'a' && n !== 'rent' ? NUMS.find((x) => x.k === n)! : null;
  const extraP = shown().filter((k) => !ROW.includes(k));
  const l = loc(), lo = l?.on(), lx = l && lo !== l.base ? l.items().find((x) => x.k === lo) : null;
  return (l ? `<button type="button" class="kk-swc" data-sw-l="${l.base}" aria-pressed="${lo === l.base}">${CHECK}${l.items().find((x) => x.k === l.base)?.label ?? '집값'}</button>`
    + (lx ? `<button type="button" class="kk-swc" data-sw-l="${lx.k}" aria-pressed="true" aria-label="${lx.label} 끄기">${CHECK}${lx.label}</button>` : '')
    : `<a class="kk-swc" data-sw-n="rent" href="${rent ? '/' : rentHref}"${rent ? ' aria-current="true" aria-label="집값 끄기"' : ''}>${CHECK}집값</a>`)
    + (extraN ? `<a class="kk-swc" data-sw-n="${extraN.k}" data-sw-off href="${n === 'renew' ? location.pathname : '/'}" aria-current="true" aria-label="${extraN.label} 끄기">${CHECK}${extraN.label}</a>` : '')
    + ROW.map((k) => chipPin(k, own, set)).join('') + extraP.map((k) => chipPin(k, own, set)).join('')
    + `<button type="button" class="kk-swc kk-swmore" data-sw-more aria-haspopup="dialog" aria-expanded="${!!panel?.matches(':popover-open')}"><span aria-hidden="true">+</span> 더 보기</button>`;
};
/** 화면의 스위치 줄 칸을 지금 상태로 다시 그린다. 글자가 같으면 건드리지 않는다(누르는 도중 칩이 바뀌지 않게) */
export function paintSwitches() {
  readUrl(); askApplyN();
  const html = rowHtml();
  document.querySelectorAll<HTMLElement>('[data-sw-host]').forEach((h) => {
    if (h.dataset.sig === html) return;
    const f = document.activeElement instanceof HTMLElement && h.contains(document.activeElement) ? document.activeElement : null;
    const key = f?.dataset.swP ? `[data-sw-p="${f.dataset.swP}"]` : f?.dataset.swN ? `[data-sw-n="${f.dataset.swN}"]` : f?.dataset.swL ? `[data-sw-l="${f.dataset.swL}"]` : f?.hasAttribute('data-sw-more') ? '[data-sw-more]' : null;
    h.dataset.sig = html; h.innerHTML = html;
    h.setAttribute('role', 'group'); h.setAttribute('aria-label', '지도에 켤 것');
    if (key) (h.querySelector<HTMLElement>(key) ?? h.querySelector<HTMLElement>('.kk-swc'))?.focus({ preventScroll: true });
  });
  paintPanel();
}

// ---- 더 보기 판 ----
let panel: HTMLElement | null = null;
const panelHtml = () => {
  const n = numOn(), own = ownPin(), set = shown(), l = loc(), lo = l?.on();
  const nums = l
    ? `<div class="kk-swm-g" role="group" aria-labelledby="kk-swm-n"><p id="kk-swm-n">${l.title} <small>하나만</small></p>
      ${l.items().map((x) => `<button type="button" class="kk-swm-i" data-sw-l="${x.k}" aria-pressed="${x.k === lo}">${CHECK}<span>${x.label}${x.note ? `<small>${x.note}</small>` : ''}</span></button>`).join('')}</div>`
    : `<div class="kk-swm-g" role="group" aria-labelledby="kk-swm-n"><p id="kk-swm-n">동마다 숫자 <small>하나만</small></p>
      ${NUMS.map((x) => `<a class="kk-swm-i" data-sw-n="${x.k}" href="${numHref(x.k)}"${x.k === n ? ' aria-current="true"' : ''}>${CHECK}<span>${x.label}<small>${x.note}</small></span></a>`).join('')}</div>`;
  return `<div class="kk-swm-h"><b id="kk-swm-t">지도에 켤 것</b><button type="button" class="kk-swm-x" data-sw-close aria-label="닫기"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>
    ${nums}
    <div class="kk-swm-g" role="group" aria-labelledby="kk-swm-p"><p id="kk-swm-p">장소 핀 <small>세 개까지 같이</small></p>
      <div class="kk-swm-pins">${PINS.map((x) => (x.k === own
    ? `<a class="kk-swm-c" data-sw-p="${x.k}" href="/" aria-current="true">${pinSvg(x.k)}${x.label}</a>`
    : `<button type="button" class="kk-swm-c" data-sw-p="${x.k}" aria-pressed="${set.includes(x.k)}">${pinSvg(x.k)}${x.label}</button>`)).join('')}</div></div>`;
};
const paintPanel = () => { if (!panel) return; const html = panelHtml(); if (panel.dataset.sig === html) return; panel.dataset.sig = html;
  const f = document.activeElement instanceof HTMLElement && panel.contains(document.activeElement) ? document.activeElement : null;
  const key = f?.dataset.swP ? `[data-sw-p="${f.dataset.swP}"]` : f?.dataset.swN ? `[data-sw-n="${f.dataset.swN}"]` : f?.dataset.swL ? `[data-sw-l="${f.dataset.swL}"]` : null;
  panel.innerHTML = html; if (key) panel.querySelector<HTMLElement>(key)?.focus({ preventScroll: true }); };
const placePanel = (btn: HTMLElement) => {
  if (!panel) return;
  if (!matchMedia('(min-width: 1024px)').matches) { panel.style.top = ''; panel.style.left = ''; return; } // 폰은 아래에서 올라오는 판(CSS)
  const r = btn.getBoundingClientRect();
  panel.style.top = `${Math.round(r.bottom + 8)}px`;
  panel.style.left = `${Math.round(Math.max(8, Math.min(r.left, innerWidth - panel.offsetWidth - 8)))}px`;
};
let opener: HTMLElement | null = null;
const openPanel = (btn: HTMLElement) => {
  if (!panel) {
    panel = document.createElement('div'); panel.id = 'kk-swm'; panel.className = 'kk-swm'; panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-labelledby', 'kk-swm-t');
    if ('popover' in panel) panel.setAttribute('popover', '');
    document.body.append(panel);
    panel.addEventListener('toggle', () => { const open = panel!.matches(':popover-open');
      document.querySelectorAll('[data-sw-more]').forEach((b) => b.setAttribute('aria-expanded', String(open)));
      if (!open && opener?.isConnected && panel!.contains(document.activeElement)) opener.focus({ preventScroll: true }); });
  }
  if (panel.matches(':popover-open')) { panel.hidePopover(); return; }
  opener = btn; paintPanel();
  if (panel.showPopover) panel.showPopover(); else panel.hidden = false;
  placePanel(btn);
  panel.querySelector<HTMLElement>('[aria-current], [aria-pressed="true"]')?.focus({ preventScroll: true });
};
const closePanel = () => { if (panel?.matches(':popover-open')) panel.hidePopover(); };

// ---- 누르기 ----
const changed = () => { syncUrl(); paintSwitches(); document.dispatchEvent(new CustomEvent('kk:sw')); };
const togglePin = (k: PinK) => {
  readUrl();
  if (on.includes(k)) on = on.filter((x) => x !== k);
  else { const own = ownPin(); if (pinsOn().length + (own ? 1 : 0) >= MAX_PINS) { toast('세 개까지 같이 볼 수 있어요. 하나를 끄고 켜 주세요.', { key: 'sw-max' }); return; }
    on = [...on.filter((x) => x !== own), k].slice(-MAX_PINS); }
  changed();
};
let started = false;
export function initSwitches() {
  readUrl();
  if (!started) {
    started = true;
    // 판·줄의 링크 가운데 '이 화면 안에서 바뀌는 것'(첫 화면의 숫자 바꾸기, 집값 화면의 시세↔재계약)은 화면을 새로 받지 않고 그 자리에서 바꾼다. soft-nav보다 먼저(capture)
    document.addEventListener('click', (e) => {
      const t = e.target as Element;
      if (t.closest?.('[data-sw-close]')) { closePanel(); return; }
      const more = t.closest?.<HTMLElement>('[data-sw-more]'); if (more) { openPanel(more); return; }
      const pb = t.closest?.<HTMLElement>('button[data-sw-p]'); if (pb) { togglePin(pb.dataset.swP as PinK); return; }
      const lb = t.closest?.<HTMLElement>('button[data-sw-l]');
      if (lb) { const l = loc(); if (!l) return; const inP = !!lb.closest('#kk-swm'), now = l.on(); let k = lb.dataset.swL!;
        if (inP) closePanel();
        if (k === now) { if (k === l.base || inP) return; k = l.base; } // 줄에서 켜진 칩을 누르면 끈다(집값으로 돌아간다)
        l.pick(k); paintSwitches(); return; }
      const na = t.closest?.<HTMLAnchorElement>('a[data-sw-n]');
      if (!na || (e as MouseEvent).metaKey || (e as MouseEvent).ctrlKey) return;
      const k = na.dataset.swN as NumK, now = numOn(), off = na.closest('[data-sw-host]') && na.hasAttribute('aria-current'); // 줄에서 켜진 칩을 누르면 끈다
      const want: NumK = off ? (k === 'renew' ? 'rent' : 'a') : k;
      const inPanel = !!na.closest('#kk-swm');
      if (inPanel) closePanel();
      if (want === now) { e.preventDefault(); e.stopPropagation(); return; }
      const home = location.pathname === '/', rentScr = location.pathname.startsWith('/rent/');
      if (home && (want === 'a' || want === 'st' || want === 'hub' || want === 'gr')) { e.preventDefault(); e.stopPropagation(); document.dispatchEvent(new CustomEvent('kk:lay', { detail: want })); return; }
      if (rentScr && (want === 'rent' || want === 'renew')) { e.preventDefault(); e.stopPropagation(); document.querySelector<HTMLButtonElement>(`[data-rm-r="${want === 'renew' ? 1 : 0}"]`)?.click(); return; }
      // 나머지는 링크대로 옮긴다(soft-nav가 지도를 둔 채 판만 바꾼다)
    }, true);
    document.addEventListener('dnkk:swap', () => { syncUrl(); paintSwitches(); bindMap(); });
    document.addEventListener('rent:mode', () => paintSwitches());
    document.addEventListener('rent:view', () => paintSwitches());
    addEventListener('popstate', () => setTimeout(paintSwitches, 0));
    addEventListener('resize', () => { if (panel?.matches(':popover-open') && opener?.isConnected) placePanel(opener); }, { passive: true });
  }
  syncUrl(); paintSwitches(); bindMap();
}
let bound: MapLike | null = null;
const bindMap = () => { const m = kkMap(); if (!m || m === bound) { if (m) refreshHref(); return; } bound?.off('moveend', refreshHref); bound = m; m.on('moveend', refreshHref); refreshHref(); };
