// 왼쪽 판(폰은 시트) '지도에 켠 것' 탭(설계도 0-3, 2026-12-08). 장소 핀을 켜면 이름 바로 아래에 탭 줄이 생긴다:
// [이 화면이 원래 보여 주던 것] [켠 핀마다 한 칸 + 지금 지도 안 개수]. 핀 칸을 고르면 판의 나머지 대신 지금 지도 안 그곳 목록을 보여 준다.
// 켠 핀이 없으면 탭 줄도 없다(판은 예전 그대로). 목록은 지도를 움직일 때마다 sw-pins.ts가 알려 준다(kk:sw-view).
import { pinsOn, pinLabel, numOn, ownPin, NUMS, type PinK } from './switches.ts';
import { swView, openSwPin } from './sw-pins.ts';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const SHOW = 40; // 목록에 보이는 줄 수(나머지는 지도를 더 확대하면 보인다)
let sel: PinK | null = null;
let hid: HTMLElement[] = [];

/** 탭을 놓을 자리: 이름(h1) 바로 아래. 동 화면은 이름 줄(이름 + 담기 · 공유) 아래 */
const anchor = () => { const h = document.querySelector<HTMLElement>('#main h1'); return h ? (h.closest<HTMLElement>('.kokd-title') ?? h) : null; };
const firstLabel = () => {
  const own = ownPin(); if (own) return pinLabel(own);
  const n = numOn(); if (n) return NUMS.find((x) => x.k === n)!.label;
  return document.querySelector('#main h1')?.textContent?.trim() || '동네';
};
const cntText = (t: PinK) => { const v = swView(t); return !v || v.n == null ? '' : v.n >= 160 ? '160+' : String(v.n); };
const show = (on: boolean, from: HTMLElement) => {
  hid.forEach((e) => e.classList.remove('sw-off')); hid = [];
  if (!on) return;
  const main = document.getElementById('main');
  for (let e: HTMLElement | null = from; e && e !== main; e = e.parentElement) {
    for (let x = e.nextElementSibling; x; x = x.nextElementSibling) if (x instanceof HTMLElement && !x.matches('.sw-tabs, .sw-list, footer, script, style, [data-sw-host]') && !x.querySelector('[data-sw-host]') && getComputedStyle(x).position !== 'fixed') { x.classList.add('sw-off'); hid.push(x); }
  }
};
function paint() {
  const a = anchor(), ts = pinsOn();
  let bar = document.querySelector<HTMLElement>('#main .sw-tabs'), list = document.querySelector<HTMLElement>('#main .sw-list');
  if (!a || !ts.length) { bar?.remove(); list?.remove(); show(false, document.body); sel = null; return; }
  if (sel && !ts.includes(sel)) sel = null;
  if (!bar || bar.previousElementSibling !== a) {
    bar?.remove(); list?.remove();
    bar = document.createElement('div'); bar.className = 'sw-tabs v-seg'; bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', '지도에 켠 것');
    list = document.createElement('div'); list.className = 'sw-list'; list.setAttribute('aria-live', 'polite');
    a.after(bar, list);
  }
  const html = `<button type="button" data-sw-tab="" aria-pressed="${!sel}">${esc(firstLabel())}</button>`
    + ts.map((t) => { const c = cntText(t); return `<button type="button" data-sw-tab="${t}" aria-pressed="${sel === t}">${pinLabel(t)}${c ? ` <span class="sw-tn">${c}</span>` : ''}</button>`; }).join('');
  if (bar.dataset.sig !== html) {
    const f = document.activeElement instanceof HTMLElement && bar.contains(document.activeElement) ? document.activeElement.dataset.swTab : undefined;
    bar.dataset.sig = html; bar.innerHTML = html;
    if (f !== undefined) bar.querySelector<HTMLElement>(`[data-sw-tab="${f}"]`)?.focus({ preventScroll: true });
  }
  let lh = '';
  if (sel) {
    const v = swView(sel), nm = pinLabel(sel);
    if (!v) lh = '<p class="sw-none">불러오고 있어요</p>';
    else if (v.n == null) lh = `<p class="sw-none">지도를 조금 더 크게 확대하면 ${nm} 목록이 보여요.</p>`;
    else if (sel === 'cctv') lh = `<p class="sw-none">지금 지도 안에 CCTV가 ${v.n}곳 있어요. 자리는 지도의 점으로 봐 주세요.</p>`;
    else if (!v.items.length) lh = `<p class="sw-none">지금 지도 안에는 ${nm} 자료가 없어요. 지도를 옮기거나 조금 작게 보면 나올 수 있어요.</p>`;
    else {
      // 같은 이름(노선마다 자리가 조금 다른 환승역)은 한 줄로
      const by = new Map<string, { key: string; name: string; tag: string }>();
      for (const r of v.items) { const o = by.get(r.name); if (!o) by.set(r.name, { ...r }); else if (sel === 'subway') o.tag = [...new Set([...o.tag.split(' · '), ...r.tag.split(' · ')])].join(' · '); else by.set(`${r.name}|${r.key}`, { ...r }); }
      const rows = [...by.values()].sort((x, y) => x.name.localeCompare(y.name, 'ko'));
      lh = `<p class="sw-cap">지금 지도 안 ${nm} ${v.n >= 160 ? '160곳 넘게' : `${v.n}곳`}</p><ul>${rows.slice(0, SHOW).map((r) => `<li><button type="button" class="sw-li" data-sw-go="${esc(r.key)}"><b>${esc(r.name)}</b>${r.tag ? `<small>${esc(r.tag)}</small>` : ''}</button></li>`).join('')}</ul>`
        + (rows.length > SHOW ? `<p class="sw-none">${SHOW}곳까지 보여요. 지도를 더 크게 확대하면 줄어들어요.</p>` : '');
    }
  }
  if (list!.dataset.sig !== lh) {
    const f = document.activeElement instanceof HTMLElement && list!.contains(document.activeElement) ? document.activeElement.dataset.swGo : undefined;
    list!.dataset.sig = lh; list!.innerHTML = lh;
    if (f) [...list!.querySelectorAll<HTMLElement>('[data-sw-go]')].find((e) => e.dataset.swGo === f)?.focus({ preventScroll: true });
  }
  list!.hidden = !sel;
  const want = !!sel, is = hid.length > 0 && hid[0].isConnected;
  if (want !== is || (want && !hid.every((e) => e.isConnected))) show(want, list!);
}
let started = false;
export function initSwTabs() {
  if (!started) {
    started = true;
    document.addEventListener('click', (e) => {
      const t = e.target as Element;
      const tab = t.closest?.<HTMLElement>('#main .sw-tabs [data-sw-tab]');
      if (tab) { sel = (tab.dataset.swTab || null) as PinK | null; paint(); return; }
      const go = t.closest?.<HTMLElement>('#main .sw-list [data-sw-go]');
      if (go) openSwPin(go.dataset.swGo!, (e as MouseEvent).detail === 0);
    });
    let tm = 0;
    const later = () => { clearTimeout(tm); tm = window.setTimeout(paint, 30); };
    ['kk:sw', 'kk:sw-view', 'dnkk:swap', 'rent:view', 'rent:mode', 'kk:lay'].forEach((ev) => document.addEventListener(ev, later));
    addEventListener('popstate', later);
  }
  paint();
}
