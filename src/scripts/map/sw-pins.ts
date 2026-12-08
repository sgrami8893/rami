// 스위치 줄에서 켠 장소 핀을 지금 화면 지도 위에 작은 잎 아이콘 핀(.lo-pin)으로 얹는다(설계도 0-3, 2026-12-08). 세 개까지 같이.
// 예전 집값 지도 '생활 편의'(life-overlay.ts, 약국·주차장·화장실·CCTV 한 번에 하나)를 모든 지도 화면으로 넓힌 것.
// - 자리마다 핀 하나를 두고 다시 쓴다: 켜고 끌 때 바뀌는 핀만 넣고 뺀다(전부 지우고 다시 그리지 않음).
// - 수가 많은 것(약국·병원…)은 크게 확대(동 단계)했을 때만, 드문 것(지하철역·임대·청약)은 구 단계부터. 멀리서 여럿을 켜면 종류 색 점.
// - 누르면 짧은 카드 한 장(넘어가지 않는다). 자료는 장소 화면과 같은 파일(/geo/{종류}.json)을 켤 때 한 번만 받는다.
import type * as Leaflet from 'leaflet';
import { dv } from '../dv.ts';
import { SYNC_Z } from './base.ts';
import { arm } from './motion.ts';
import { toast, josa } from '../ui/toast.ts';
import type { Ctx } from './shell.ts';
import { pinsOn, pinLabel, pinSvg, type PinK } from './switches.ts';

type Row = [number, number, string, string, string, ...unknown[]];
type Pt = { lat: number; lng: number; name: string; href: string; tag: string; id?: string; body?: string };
const MAX = 160; // 한 종류가 한 화면에 그리는 핀 수 상한
const FAR_OK: PinK[] = ['subway']; // 드문 것: 구 단계(줌 12)부터 보인다
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const data = new Map<PinK, Promise<Pt[]>>();
const load = (t: PinK): Promise<Pt[]> => {
  if (data.has(t)) return data.get(t)!;
  const get = async (): Promise<Pt[]> => {
    if (t === 'subway') {
      const r = await fetch(dv('/geo/subway.json')); if (!r.ok) throw new Error('subway');
      const j = (await r.json()) as { s: [string, string, number, number][] };
      // 같은 역의 노선은 한 핀으로(이름 + 가까운 자리)
      const by = new Map<string, Pt>();
      for (const [nm, line, lat, lng] of j.s) { const k = `${nm}|${lat.toFixed(2)},${lng.toFixed(2)}`; const p = by.get(k); if (p) { if (!p.tag.split(' · ').includes(line)) p.tag += ` · ${line}`; } else by.set(k, { lat, lng, name: `${nm}역`, href: '', tag: line, id: k }); }
      return [...by.values()];
    }
    if (t === 'apply') {
      const r = await fetch(dv('/geo/apply.json')); if (!r.ok) throw new Error('apply');
      const j = (await r.json()) as { items: { k: 'r' | 'a'; pins: { id: string; nm: string; ll?: [number, number]; v: string; s?: string }[] }[] };
      return j.items.flatMap((it) => it.pins.filter((p) => p.ll).map((p) => ({ lat: p.ll![0], lng: p.ll![1], name: p.nm, href: '/apply/', tag: `${it.k === 'r' ? '임대' : '청약'} · ${p.v}`, id: p.id, body: p.s ?? '' })));
    }
    const r = await fetch(dv(`/geo/${t}.json`)); if (!r.ok) throw new Error(t);
    return ((await r.json()) as Row[]).map(([lat, lng, name, href, tag]) => ({ lat, lng, name, href, tag }));
  };
  const p = get().catch(() => { data.delete(t); return [] as Pt[]; });
  data.set(t, p); return p;
};
// CCTV는 8만 곳이라 보이는 0.05도 칸만 받는다(칸마다 한 번)
const cctvCells = new Map<string, Promise<[number, number, number][]>>();
const cctvIn = (bb: Leaflet.LatLngBounds) => {
  const ks: string[] = [];
  for (let a = Math.floor(bb.getSouth() * 20); a <= Math.floor(bb.getNorth() * 20); a++) for (let o = Math.floor(bb.getWest() * 20); o <= Math.floor(bb.getEast() * 20); o++) ks.push(`${a}_${o}`);
  if (ks.length > 16) return Promise.resolve([] as [number, number, number][]);
  return Promise.all(ks.map((k) => { if (!cctvCells.has(k)) cctvCells.set(k, fetch(dv(`/geo/cctv/${k}.json`)).then((r) => (r.ok ? r.json() : [])).catch(() => { cctvCells.delete(k); return []; })); return cctvCells.get(k)!; })).then((xs) => xs.flat());
};

type St = { map: Leaflet.Map; L: typeof Leaflet; layer: Leaflet.LayerGroup; cams: Leaflet.LayerGroup; dots: Leaflet.Canvas; pins: Map<string, Leaflet.Marker>; later: () => void };
let st: St | null = null;
let ctxNow: Ctx | null = null;
let seq = 0, fresh = false, hinted = '', was = '';
// 왼쪽 판 '지도에 켠 것' 탭(sw-tabs.ts)이 읽는 것: 종류마다 지금 지도 안 곳(n = null 은 '확대하면 보여요')
export type SwView = { n: number | null; items: { key: string; name: string; tag: string }[] };
const view = new Map<PinK, SwView>();
const ptOf = new Map<string, [PinK, Pt]>();
export const swView = (t: PinK): SwView | null => view.get(t) ?? null;
const tell = () => document.dispatchEvent(new CustomEvent('kk:sw-view'));
/** 판 목록에서 고른 곳: 지도 밖이면 그 자리로 옮기고 카드를 연다 */
export const openSwPin = (key: string, kb: boolean) => { const v = ptOf.get(key); if (!v || !st) return; const [t, p] = v;
  if (!st.map.getBounds().pad(-0.1).contains([p.lat, p.lng])) st.map.panTo([p.lat, p.lng]);
  open(t, p, kb); };

const drop = (ks: Iterable<string>) => { if (!st) return; const s = st;
  for (const k of [...ks]) { const m = s.pins.get(k); if (!m) continue; s.pins.delete(k);
    const el = m.getElement(); if (!el || matchMedia('(prefers-reduced-motion: reduce)').matches) { s.layer.removeLayer(m); continue; }
    el.classList.add('kk-out'); setTimeout(() => s.layer.removeLayer(m), 220); } };

const open = (t: PinK, p: Pt, kb: boolean) => {
  ctxNow?.pick({ key: `sw:${t}:${p.id ?? p.href}`, title: p.name, detail: (body) => {
    if (t === 'subway') { body.innerHTML = `<p class="pd-st">${esc(p.tag)}</p>`; return; }
    if (t === 'apply') { body.innerHTML = `<p class="pd-st">${esc(p.tag)}</p>${p.body ? `<p class="pr-tn">${esc(p.body)}</p>` : ''}<p class="lo-more"><a href="/apply/">임대·청약 공고 모아 보기</a></p>`; return; }
    if (t === 'parking') { body.innerHTML = `<p class="pd-st">${esc(p.tag || '요금 정보 없음')}</p><p class="lo-more"><a href="${esc(p.href)}">주차장 자세히 보기</a></p>`; return; }
    if (t === 'cctv') return;
    body.innerHTML = '<p class="pd-load">불러오고 있어요</p>';
    void import('./place-card.ts').then(async (pc) => {
      const r = await pc.placeCardHtml(t, p);
      if (!body.isConnected || body.closest('.mv-card')?.hasAttribute('hidden')) return;
      body.innerHTML = r.html;
    });
  } }, kb);
};

async function draw() {
  if (!st) return;
  const s = st, { map, L } = s, my = ++seq;
  if (!map.getContainer().isConnected || !(map as unknown as { _loaded?: boolean })._loaded) return; // 자리를 잡기 전(다 뜨기 전에 화면을 옮김)엔 그리지 않는다. 자리를 잡으면 moveend가 다시 부른다
  const ts = pinsOn();
  const sig = ts.join(','); if (sig !== was) { fresh = true; was = sig; }
  s.cams.clearLayers(); // CCTV 점만(캔버스 한 장). 장소 핀은 아래에서 바뀌는 것만 넣고 뺀다
  const c = map.getContainer();
  c.classList.toggle('kk-cctv', ts.includes('cctv'));
  c.classList.toggle('lo-far', ts.length > 1 && map.getZoom() < 16);
  if (ts.length < 2) legend(s, []);
  if (!ts.length) { drop(s.pins.keys()); if (view.size) { view.clear(); ptOf.clear(); tell(); } return; }
  const z = map.getZoom();
  const can = (t: PinK) => t === 'apply' || z >= (FAR_OK.includes(t) ? SYNC_Z.sgg : SYNC_Z.dong); // 임대·청약은 수가 적어 어느 확대 단계에서나 보인다(2026-12-08 사용자 "레벨 상관없이 보였으면")
  const hid = ts.filter((t) => !can(t));
  if (hid.length && hinted !== sig) { hinted = sig; const w = hid.length > 1 ? '켠 장소들' : pinLabel(hid[0]); toast(`조금 더 크게 확대하면 ${w}${josa(w, '이', '가')} 보여요`, { key: 'lo-zoom' }); }
  const b = map.getBounds().pad(0.1);
  const lists = await Promise.all(ts.map((t) => (t === 'cctv' || !can(t) ? Promise.resolve([] as Pt[]) : load(t))));
  const cctv = ts.includes('cctv') && can('cctv') ? await cctvIn(b) : [];
  if (my !== seq || s !== st) return;
  if (fresh) { fresh = false; arm(map); }
  { const near = z >= 17; let k = 0;
    for (const p of cctv) { if (!b.contains([p[0], p[1]])) continue;
      if (near && k++ < 400) L.marker([p[0], p[1]], { icon: icon(L, 'cctv'), interactive: false, keyboard: false, pane: 'markerPane' }).addTo(s.cams);
      else L.circleMarker([p[0], p[1]], { renderer: s.dots, pane: 'lifePane', radius: 3.5, weight: 1.5, color: '#fff', fillColor: '#8A4B5C', fillOpacity: 0.9, interactive: false }).addTo(s.cams); } } // design-ok: 옛 life-overlay.ts의 CCTV 점 색을 그대로 옮김
  const want = new Set<string>();
  const cnt: [PinK, number | null][] = [];
  view.clear(); ptOf.clear();
  ts.forEach((t, i) => {
    let n = 0;
    if (t === 'cctv') { const c = can(t) ? cctv.filter((p) => b.contains([p[0], p[1]])).length : null; cnt.push([t, c]); view.set(t, { n: c, items: [] }); return; }
    const items: SwView['items'] = [];
    for (const p of lists[i]) {
      if (!b.contains([p.lat, p.lng])) continue;
      if (++n > MAX) break;
      const k = `${t}|${p.id ?? p.href}|${p.lat},${p.lng}`;
      want.add(k); items.push({ key: k, name: p.name, tag: p.tag }); ptOf.set(k, [t, p]);
      if (s.pins.has(k)) continue;
      const m = L.marker([p.lat, p.lng], { pane: 'lifePane', icon: icon(L, t), keyboard: true, alt: `${pinLabel(t)} ${p.name}`, title: p.name }).addTo(s.layer);
      m.on('click', (e) => { L.DomEvent.stopPropagation(e); open(t, p, (e as Leaflet.LeafletMouseEvent).originalEvent instanceof KeyboardEvent); });
      s.pins.set(k, m);
    }
    cnt.push([t, can(t) ? Math.min(n, MAX) : null]);
    view.set(t, { n: can(t) ? Math.min(n, MAX) : null, items });
  });
  tell();
  if (ts.length >= 2) legend(s, cnt);
  drop([...s.pins.keys()].filter((k) => !want.has(k)));
}
// 여럿을 켜면 지도 오른쪽 위에 종류 색 · 이름 · 지금 지도 안 개수(멀리서는 색 점으로만 보여서 어느 색이 무엇인지 알려 준다). 읽어 주는 말은 줄의 켠 칩이 이미 한다
const legend = (s: St, cnt: [PinK, number | null][]) => {
  const c = s.map.getContainer();
  let el = c.querySelector<HTMLElement>(':scope > .sw-leg');
  if (!cnt.length) { if (el) el.hidden = true; return; }
  if (!el) { el = document.createElement('div'); el.className = 'sw-leg'; el.setAttribute('aria-hidden', 'true'); c.append(el); }
  const html = `<b>지도에 켠 것</b>${cnt.map(([t, n]) => `<div><i class="lo-pin lo-${t}"></i>${pinLabel(t)}<small>${n == null ? '확대하면 보여요' : n === 0 ? '이 근처엔 없어요' : n >= MAX ? `${MAX}곳 넘게` : `${n}곳`}</small></div>`).join('')}`;
  if (el.dataset.sig !== html) { el.dataset.sig = html; el.innerHTML = html; }
  el.hidden = false;
};
const icon = (L: typeof Leaflet, t: PinK) => L.divIcon({ className: 'lo-wrap', iconSize: [0, 0], html: `<span class="lo-pin lo-${t}">${pinSvg(t, 13)}</span>` });

let tm = 0, wired = false;
/** 지도 화면이 뜰 때마다(shell.ts) 부른다. 지도가 그대로면 층만 다시 얹고(화면이 내려갈 때 releaseMap이 층을 뗀다), 새 지도면 새로 건다 */
export function attachSwPins(ctx: Ctx, L: typeof Leaflet, map: Leaflet.Map) {
  ctxNow = ctx;
  if (!st || st.map !== map || !map.hasLayer(st.layer)) {
    if (st) { st.map.off('moveend', st.later); st.layer.remove(); }
    const pane = map.getPane('lifePane') ?? map.createPane('lifePane');
    pane.style.zIndex = '590'; // 값 핀(markerPane 600) 바로 아래
    const layer = L.layerGroup().addTo(map);
    const later = () => { clearTimeout(tm); tm = window.setTimeout(() => void draw(), 60); };
    st = { map, L, layer, cams: L.layerGroup().addTo(layer), dots: L.canvas({ pane: 'lifePane', padding: 0.2 }), pins: new Map(), later };
    map.on('moveend', later);
  }
  if (!wired) { wired = true;
    document.addEventListener('kk:sw', () => { hinted = ''; void draw(); });
    document.addEventListener('dnkk:swap', () => { clearTimeout(tm); tm = window.setTimeout(() => void draw(), 60); }); }
  void draw();
  void import('./sw-tabs.ts').then((m) => m.initSwTabs());
}
