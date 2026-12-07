// 같은 자리 묶음을 지도 위에서 바로 고르기(2026-12-07 사용자 "같은자리 두곳은 내가 지도에서도 선택하게").
// 확대해도 안 풀리는 묶음(같은 필지·붙은 건물, 같은 좌표 단지)을 누르면 목록으로 넘기지 않고 그 자리에서 핀을 펼친다.
// - 펼침(fan): 묶음 자리 위로 낱개 잎 핀을 한 줄(4곳부터 두 줄)로 펼치고, 자리 점에서 가는 선으로 잇는다. 생활 지도 묶음(markercluster)이 가장 가까이서 펼치는 것과 같은 생각.
// - 7곳 넘으면 펼친 핀이 너무 많아 지도 위 작은 고르기 목록(list)으로.
// - 키보드: 열면 첫 핀에 초점, ←·→(↑·↓) 옮기기, Enter 고르기, Esc 닫고 묶음 핀으로 초점(KWCAG 2.1.1·2.4.3).
// - 닫힘: 고르기 · Esc · 지도 빈 곳 누르기 · 확대/축소 · 묶음 핀이 지도에서 빠질 때.
// - 움직임: 자리에서 제자리로 0.3초 ease-out(핀 움직임 #313·#439과 같은 속도), 움직임 줄이기면 바로.
import type * as Leaflet from 'leaflet';
import { esc } from './pin-card.ts';

export type StackItem = {
  /** 띠 글자(이름) */ head: string;
  /** 값(이미 꾸민 html: 단위 작게 등) */ value: string;
  /** 값 아래 작은 줄(넓이 등) */ sub?: string;
  /** 읽어 주는 말 */ aria: string;
  /** 잎 핀에 더할 클래스(임대 핀 pr-lf 등) */ cls?: string;
};
type Opts = { title: string; from?: HTMLElement | null; kind?: 'fan' | 'list' };

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const FAN_MAX = 6;
let closeOpen: (() => void) | null = null;

/** 지금 열린 고르기를 닫는다(다른 핀을 누르거나 화면을 바꿀 때) */
export const closeStack = () => closeOpen?.();

/** 펼친 핀 띠에 들어갈 짧은 이름(10자까지). 같은 자리 묶음은 이름 앞이 같은 일이 많아('옥수파크힐스101동~116동' / '…117동~125동')
 *  길면 서로 같은 앞부분(숫자 앞에서 자름)을 떼고 다른 뒷부분을 보여 준다. 앞부분은 묶음 제목·읽어 주는 말에 그대로 있다 */
export const shortNames = (names: string[], max = 10) => {
  const clean = names.map((n) => n.trim());
  let k = 0; while (clean.length > 1 && clean.every((n) => n[k] !== undefined && n[k] === clean[0][k])) k++;
  while (k > 0 && /[0-9]/.test(clean[0][k - 1] ?? '')) k--;
  return clean.map((n, i) => {
    if (n.length <= max) return n;
    const tail = k >= 3 ? n.slice(k).replace(/^[\s(·,-]+|\)$/g, '').trim() : '';
    let t = tail.length >= 2 ? tail : n;
    if (t.length > max) t = `${t.slice(0, max - 1)}…`;
    return t;
  });
};

/** 묶음 자리(at)에서 items를 펼쳐 하나를 고르게 한다. 고르면 onPick(i). 돌려주는 함수로 닫는다 */
export function openStack(L: typeof Leaflet, map: Leaflet.Map, at: Leaflet.LatLng, items: StackItem[], onPick: (i: number) => void, o: Opts) {
  closeOpen?.();
  const kind = o.kind ?? (items.length > FAN_MAX ? 'list' : 'fan');
  const g = L.layerGroup().addTo(map);
  const els: HTMLElement[] = [];
  const back = o.from ?? null;
  back?.classList.add('stk-src');
  const ac = new AbortController();
  let shut = false;
  const close = (focusBack = false) => {
    if (shut) return; shut = true; closeOpen = null; ac.abort();
    map.off('zoomstart', onZoom); map.off('click', onMap);
    back?.classList.remove('stk-src');
    const go = () => g.remove();
    if (reduced()) go(); else { for (const e of els) e.classList.add('stk-out'); setTimeout(go, 180); }
    if (focusBack) back?.focus({ preventScroll: true });
  };
  closeOpen = () => close(false);
  const onZoom = () => close(false);
  const onMap = () => close(false);
  map.on('zoomstart', onZoom); map.on('click', onMap);
  const pick = (i: number) => { close(false); onPick(i); };
  const keys = (e: KeyboardEvent, i: number) => {
    const n = els.length;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(true); return; }
    const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (d) { e.preventDefault(); e.stopPropagation(); els[(i + d + n) % n]?.focus(); }
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); pick(i); }
  };
  const c0 = map.latLngToContainerPoint(at);

  if (kind === 'list') {
    const html = `<div class="kk-lf stk-list" role="dialog" aria-label="${esc(o.title)}, 하나를 고르세요"><p class="stk-lh"><span>${esc(o.title)}</span><button type="button" class="stk-x" aria-label="닫기">×</button></p><ul>${items.map((x, i) => `<li><button type="button" data-i="${i}" aria-label="${esc(x.aria)}"><span>${esc(x.head)}${x.sub ? `<small>${x.sub}</small>` : ''}</span><b>${x.value}</b></button></li>`).join('')}</ul></div>`;
    const m = L.marker(at, { keyboard: false, interactive: true, zIndexOffset: 5000, icon: L.divIcon({ className: 'stk-wrap', iconSize: [0, 0], html }) }).addTo(g);
    const root = m.getElement()!;
    L.DomEvent.disableClickPropagation(root); L.DomEvent.disableScrollPropagation(root);
    const bs = [...root.querySelectorAll<HTMLButtonElement>('button[data-i]')];
    bs.forEach((b, i) => { els.push(b); b.addEventListener('click', (e) => { e.stopPropagation(); pick(i); }, { signal: ac.signal }); b.addEventListener('keydown', (e) => keys(e, i), { signal: ac.signal }); });
    root.querySelector('.stk-x')?.addEventListener('click', (e) => { e.stopPropagation(); close(true); }, { signal: ac.signal });
    root.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(true); } }, { signal: ac.signal });
    if (!reduced()) { root.classList.add('stk-in'); requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('stk-in'))); }
    fitIn(map, root);
    bs[0]?.focus({ preventScroll: true });
    return () => close(false);
  }

  // 펼침: 한 줄에 3곳까지(2곳이면 나란히), 두 줄이면 아래 줄부터. 카드 아래 가운데가 자리 위 52px부터
  const n = items.length, per = n <= 3 ? n : Math.ceil(n / 2), GAP = 12, ROW = 78;
  // 자리 점(묶음 자리 표시)
  const dotHtml = '<i class="stk-dot" aria-hidden="true"></i>';
  L.marker(at, { interactive: false, keyboard: false, zIndexOffset: 4900, icon: L.divIcon({ className: 'stk-wrap', iconSize: [0, 0], html: dotHtml }) }).addTo(g);
  // ① 자리에 핀을 먼저 올려 실제 너비를 잰다 ② 가장 넓은 핀에 맞춰 줄 세운다
  const ms = items.map((x, i) => {
    const html = `<span class="kk-lf stk-lf${x.cls ? ` ${x.cls}` : ''}"><span class="kk-lfi"><span class="kk-h"><span class="kk-h1">${esc(x.head)}</span></span><b class="kk-v">${x.value}</b>${x.sub ? `<small class="kk-s">${x.sub}</small>` : ''}</span></span>`;
    const m = L.marker(at, { keyboard: true, title: '', zIndexOffset: 5000 - i, icon: L.divIcon({ className: 'stk-wrap', iconSize: [0, 0], html }) }).addTo(g);
    const el = m.getElement()!;
    el.setAttribute('role', 'button'); el.setAttribute('aria-label', `${x.aria} (${o.title} 중 ${i + 1}번째)`);
    els.push(el);
    m.on('click', (e) => { L.DomEvent.stopPropagation(e); pick(i); });
    el.addEventListener('keydown', (e) => keys(e, i), { signal: ac.signal });
    return m;
  });
  const W = Math.max(120, ...ms.map((m) => m.getElement()?.querySelector<HTMLElement>('.kk-lf')?.offsetWidth ?? 0));
  const H = Math.max(56, ...ms.map((m) => m.getElement()?.querySelector<HTMLElement>('.kk-lf')?.offsetHeight ?? 0));
  const spots: [number, number][] = [];
  ms.forEach((m, i) => {
    const row = Math.floor(i / per), col = i % per, inRow = Math.min(per, n - row * per);
    const cx = c0.x + (col - (inRow - 1) / 2) * (W + GAP), by = c0.y - 40 - row * Math.max(ROW, H + 10);
    spots.push([cx, by]);
    m.setLatLng(map.containerPointToLatLng([cx, by]));
    const el = m.getElement()!;
    // 자리 점까지 잇는 선: 핀 html 안에 그려 핀과 같이 움직인다(지도 SVG 층은 옮길 때 잘려 안 보였다)
    const lx = c0.x - cx, ly = c0.y - by;
    el.insertAdjacentHTML('afterbegin', `<i class="stk-leg" aria-hidden="true" style="width:${Math.hypot(lx, ly).toFixed(1)}px;rotate:${Math.atan2(ly, lx).toFixed(4)}rad"></i>`);
    const lf = el.querySelector<HTMLElement>('.kk-lf');
    if (lf && !reduced()) {
      // 자리에서 제자리로(카드 아래 가운데가 자리에서 출발)
      lf.style.transition = 'none'; lf.style.translate = `${lx}px ${ly}px`; lf.style.opacity = '0'; lf.style.scale = '.6';
      const lg = el.querySelector<HTMLElement>('.stk-leg');
      if (lg) { lg.style.scale = '0 1'; lg.style.translate = `${lx}px ${ly}px`; }
      requestAnimationFrame(() => requestAnimationFrame(() => { if (lg) { lg.style.transition = 'scale .3s ease-out, translate .3s ease-out'; lg.style.scale = '1 1'; lg.style.translate = '0px 0px'; } lf.style.transition = 'translate .3s ease-out, opacity .2s ease-in, scale .3s ease-out'; lf.style.translate = '0px 0px'; lf.style.opacity = '1'; lf.style.scale = '1'; }));
    }
  });
  // 펼친 핀이 화면 밖으로 나가면 지도를 조금 옮긴다(옮겨도 닫히지 않음: zoomstart만 닫음)
  // (펼치는 움직임 중이라 지금 그려진 자리 대신 갈 자리로 잰다)
  const cr = map.getContainer().getBoundingClientRect();
  fitRects(map, spots.map(([x, y]) => new DOMRect(cr.left + x - W / 2, cr.top + y - H, W, H)));
  els[0]?.focus({ preventScroll: true });
  return () => close(false);
}

// 펼친 것이 지도 칸 밖(PC는 왼쪽 판·위 칩 줄 아래)으로 나가면 그만큼 지도를 옮긴다
const fitRects = (map: Leaflet.Map, rs: DOMRect[]) => {
  const c = map.getContainer().getBoundingClientRect();
  const pane = document.getElementById('map-pane')?.getBoundingClientRect();
  const left = Math.max(c.left, 0, pane && pane.width > 300 && pane.left > c.left ? pane.left : c.left) + 12;
  const top = Math.max(c.top, 0) + 96, right = Math.min(c.right, innerWidth) - 12, bottom = Math.min(c.bottom, innerHeight) - 12;
  const x0 = Math.min(...rs.map((r) => r.left)), x1 = Math.max(...rs.map((r) => r.right));
  const y0 = Math.min(...rs.map((r) => r.top)), y1 = Math.max(...rs.map((r) => r.bottom));
  const dx = x0 < left ? x0 - left : x1 > right ? x1 - right : 0;
  const dy = y0 < top ? y0 - top : y1 > bottom ? y1 - bottom : 0;
  if (dx || dy) map.panBy([dx, dy], { animate: !reduced() });
};
const fitIn = (map: Leaflet.Map, root: HTMLElement) => requestAnimationFrame(() => { const r = root.querySelector('.stk-list')?.getBoundingClientRect(); if (r) fitRects(map, [r]); });
