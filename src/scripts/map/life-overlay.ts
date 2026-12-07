// 전월세 지도 오른쪽 생활 툴바(2026-12-02 사용자 '생활 지도 메뉴는 따로 있고 거긴 자세하게, 통합에서는 그냥 있다 정도에 조그만 핀으로 아이콘 예쁘게').
// - 오른쪽 위 세로 툴바 '생활 편의'(2026-12-02 사용자 '좋은 이름 지어서 하나씩 온오프, 다 켤 수도'): 맨 위 '생활 편의'를 누르면 모두 켜기/끄기, 아래 칸은 하나씩. 처음엔 꺼져 있다.
// - 켜면 그 시설의 작은 아이콘 핀만 가격 카드 아래 층(lifePane)에 그린다. 크게 확대(동 단계 SYNC_Z.dong)했을 때만, 보이는 칸 안 것만.
// - 핀을 누르면 짧은 카드 한 장(약국·화장실은 생활 지도와 같은 상세 카드, 주차장은 요금 한 줄 + 자세히 링크). 넘어가지 않는다.
// - 자료는 생활 지도와 같은 파일(/geo/{도구}.json)을 켤 때 처음 한 번만 받는다.
import type * as Leaflet from 'leaflet';
import { ICONS } from '../../lib/icons.ts';
import { dv } from '../dv.ts';
import { SYNC_Z } from './base.ts';
import { arm } from './motion.ts';
import { toast, josa } from '../ui/toast.ts';
import type { Ctx } from './shell.ts';

type Tool = 'pharmacy' | 'parking' | 'toilet' | 'cctv';
const TOOLS: { k: Tool; label: string; icon: keyof typeof ICONS }[] = [
  { k: 'pharmacy', label: '약국', icon: 'pill' },
  { k: 'parking', label: '주차장', icon: 'square-parking' },
  { k: 'toilet', label: '화장실', icon: 'toilet' },
  // 밤길 CCTV(2026-12-03): 생활방범·다목적 CCTV 자리만 작은 점으로(개수 세기·점수 없음). 누르는 카드 없음. 자료 /geo/cctv/{칸}.json
  { k: 'cctv', label: 'CCTV', icon: 'cctv' },
];
type Row = [number, number, string, string, string, string, ...unknown[]];
type Pt = { lat: number; lng: number; name: string; href: string; tag: string };
const MAX = 160; // 한 화면에 그리는 핀 수 상한(작은 표시라 이 정도면 충분)
const svg = (n: keyof typeof ICONS, s = 16) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n]}</svg>`;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export function mountLifeOverlay(ctx: Ctx, L: typeof Leaflet, map: Leaflet.Map, signal: AbortSignal) {
  const pane = map.getPane('lifePane') ?? map.createPane('lifePane');
  pane.style.zIndex = '590'; // 가격 카드(markerPane 600) 바로 아래
  const layer = L.layerGroup().addTo(map);
  const data = new Map<Tool, Promise<Pt[]>>();
  const on = new Set<Tool>();
  let hinted = false;
  // CCTV는 8만 곳이라 보이는 0.05도 칸만 받는다(칸마다 한 번)
  const cctvCells = new Map<string, Promise<[number, number, number][]>>();
  const cctvIn = (bb: Leaflet.LatLngBounds) => {
    const ks: string[] = [];
    for (let a = Math.floor(bb.getSouth() * 20); a <= Math.floor(bb.getNorth() * 20); a++) for (let o = Math.floor(bb.getWest() * 20); o <= Math.floor(bb.getEast() * 20); o++) ks.push(`${a}_${o}`);
    if (ks.length > 16) return Promise.resolve([] as [number, number, number][]);
    return Promise.all(ks.map((k) => { if (!cctvCells.has(k)) cctvCells.set(k, fetch(dv(`/geo/cctv/${k}.json`)).then((r) => (r.ok ? r.json() : [])).catch(() => { cctvCells.delete(k); return []; })); return cctvCells.get(k)!; })).then((xs) => xs.flat());
  };
  const dots = L.canvas({ pane: 'lifePane', padding: 0.2 });
  const load = (t: Tool) => {
    if (!data.has(t)) data.set(t, fetch(dv(`/geo/${t}.json`)).then((r) => (r.ok ? (r.json() as Promise<Row[]>) : [])).then((rows) => rows.map(([lat, lng, name, href, tag]) => ({ lat, lng, name, href, tag }))).catch(() => { data.delete(t); return []; }));
    return data.get(t)!;
  };

  // ---- 툴바(Leaflet 컨트롤: 오른쪽 위, 폰은 지도 위쪽 카드 아래로 자동) ----
  const bar = L.DomUtil.create('div', 'lo-bar');
  // 2026-12-04 전체 설계도(사용자 승인): 오른쪽 세로 칸 → 칩 줄 안 '생활 편의' 한 묶음, 한 번에 하나만(하나의 지도, 한 번에 한 층)
  bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', '생활 편의 시설 같이 보기'); bar.dataset.l = '생활 편의';
  for (const t of TOOLS) {
    const b = L.DomUtil.create('button', 'lo-btn', bar) as HTMLButtonElement;
    b.type = 'button'; b.dataset.lo = t.k; b.setAttribute('aria-pressed', 'false');
    b.innerHTML = `${svg(t.icon, 18)}<span>${t.label}</span>`;
  }
  L.DomEvent.disableClickPropagation(bar); L.DomEvent.disableScrollPropagation(bar);
  const Ctl = L.Control.extend({ onAdd: () => bar });
  const ctl = new Ctl({ position: 'topright' }).addTo(map);
  // 폰(2026-12-03 사용자 T1안 '이름 칸 + 떠 있는 칩 한 줄'): 약국·주차장·화장실을 지도 위 칩 줄(빌라·월세·필터 옆)로 옮겨 한 줄로 민다. PC는 오른쪽 위 그대로
  const home = bar.parentElement; const mq = matchMedia('(max-width: 1023px)');
  const seat = () => {
    // 집값 화면에서만(2026-12-04: 동네 찾기 ↔ 집값은 같은 지도를 써서, 동네 찾기에서 넘어오면 칸이 없었고 반대로 가면 남았다)
    const here = location.pathname.startsWith('/rent/');
    bar.hidden = !here;
    if (!here && on.size) { on.clear(); bar.querySelectorAll<HTMLButtonElement>('[data-lo]').forEach((x) => x.setAttribute('aria-pressed', 'false')); map.getContainer().classList.remove('kk-cctv'); void draw(); }
    // 2026-12-07 결정 6번: 칩 줄 [보기 ▾] 메뉴 안 '생활 편의' 칸으로(칩 줄 한 줄). 메뉴가 없으면 칩 줄 끝
    const grp = document.querySelector<HTMLElement>('#main .v-rentmode .rm-vgrp[data-g="lo"]');
    const row = grp ?? document.querySelector('#main .v-rentmode');
    if (grp) grp.hidden = !here;
    if (row) { if (bar.parentElement !== row) row.appendChild(bar); } else if (home && bar.parentElement !== home) home.appendChild(bar);
    document.dispatchEvent(new CustomEvent('rent:view'));
  };
  seat(); mq.addEventListener('change', seat, { signal });
  document.addEventListener('dnkk:swap', seat, { signal }); // 전월세끼리 옮겨 가면 본문(칩 줄)이 새로 바뀌어 다시 앉힌다

  const icon = (t: Tool) => L.divIcon({ className: 'lo-wrap', iconSize: [0, 0], html: `<span class="lo-pin lo-${t}">${svg(TOOLS.find((x) => x.k === t)!.icon, 13)}</span>` });
  let seq = 0, fresh = false; // fresh: 레이어를 막 켜고 껐음 → 이번에 붙는 핀만 톡
  // 핀은 자리마다 하나를 두고 다시 쓴다(끌 때마다 지우고 새로 만들지 않음 → 움직임이 반복되지 않음).
  // 레이어를 끄면 그 핀은 스르륵 사라지고, 켜면 새 핀이 톡(motion.ts, 2026-12-03)
  const cams = L.layerGroup().addTo(layer);
  const pins = new Map<string, Leaflet.Marker>();
  const drop = (ks: Iterable<string>) => { for (const k of [...ks]) { const m = pins.get(k); if (!m) continue; pins.delete(k);
    const el = m.getElement(); if (!el || matchMedia('(prefers-reduced-motion: reduce)').matches) { layer.removeLayer(m); continue; }
    el.classList.add('kk-out'); setTimeout(() => layer.removeLayer(m), 220); } };
  const draw = async () => {
    const my = ++seq;
    cams.clearLayers();
    const ts = TOOLS.filter((x) => on.has(x.k)).map((x) => x.k);
    // 여러 종류를 같이 켜고 멀리서 볼 땐 아이콘 대신 종류 색 점(빽빽함 줄이기, 2026-12-03 사용자 '모두 색이 같은 것도 불편')
    map.getContainer().classList.toggle('lo-far', ts.length > 1 && map.getZoom() < 17);
    if (!ts.length) { drop(pins.keys()); return; }
    if (map.getZoom() < SYNC_Z.dong) {
      drop(pins.keys());
      if (!hinted) { hinted = true; { const w = ts.length > 1 ? '생활 편의 시설' : TOOLS.find((x) => x.k === ts[0])!.label; toast(`조금 더 크게 확대하면 ${w}${josa(w, '이', '가')} 보여요`, { key: 'lo-zoom' }); } }
      return;
    }
    const b = map.getBounds().pad(0.1);
    const lists = await Promise.all(ts.map((t) => (t === 'cctv' ? Promise.resolve([] as Pt[]) : load(t))));
    const cctv = on.has('cctv') ? await cctvIn(b) : [];
    if (my !== seq) return;
    if (fresh) { fresh = false; arm(map); }
    // CCTV(2026-12-03 사용자 'CCTV도 아이콘 안 되나'): 가까이(17+)는 다른 생활 편의와 같은 잎 아이콘, 멀리선 산딸기색 점(수가 많아 빽빽하지 않게)
    { const near = map.getZoom() >= 17; let k = 0;
      for (const c of cctv) { if (!b.contains([c[0], c[1]])) continue;
        if (near && k++ < 400) L.marker([c[0], c[1]], { icon: icon('cctv'), interactive: false, keyboard: false, pane: 'markerPane' }).addTo(cams);
        else L.circleMarker([c[0], c[1]], { renderer: dots, pane: 'lifePane', radius: 3.5, weight: 1.5, color: '#fff', fillColor: '#8A4B5C', fillOpacity: 0.9, interactive: false }).addTo(cams); } }
    const want = new Set<string>();
    ts.forEach((t, i) => {
    if (t === 'cctv') return;
    let n = 0;
    for (const p of lists[i]) {
      if (!b.contains([p.lat, p.lng])) continue;
      if (++n > MAX) break;
      const k = `${t}|${p.href}|${p.lat},${p.lng}`;
      want.add(k);
      if (pins.has(k)) continue;
      const m = L.marker([p.lat, p.lng], { pane: 'lifePane', icon: icon(t), keyboard: true, alt: p.name, title: p.name }).addTo(layer);
      m.on('click', (e) => { L.DomEvent.stopPropagation(e); open(t, p, (e as Leaflet.LeafletMouseEvent).originalEvent instanceof KeyboardEvent); });
      pins.set(k, m);
    }
    });
    drop([...pins.keys()].filter((k) => !want.has(k)));
  };
  // 카드: 생활 지도의 자세한 화면은 링크로만, 여기선 짧게
  const open = (t: Tool, p: Pt, kb: boolean) => {
    ctx.pick({ key: `lo:${p.href}`, title: p.name, href: p.href, linkLabel: '생활 지도에서 자세히', detail: (body) => {
      if (t === 'parking') {
        body.innerHTML = `<p class="pd-st">${esc(p.tag || '요금 정보 없음')}</p><p class="lo-more"><a href="${esc(p.href)}">주차장 자세히 보기</a></p>`;
        return;
      }
      body.innerHTML = '<p class="pd-load">불러오고 있어요</p>';
      void import('./place-card.ts').then(async (pc) => {
        const r = await pc.placeCardHtml(t as 'pharmacy' | 'toilet', p);
        if (!body.isConnected || body.closest('.mv-card')?.hasAttribute('hidden')) return;
        body.innerHTML = r.html;
      });
    } }, kb);
  };
  bar.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLButtonElement>('[data-lo]');
    if (!b) return;
    const t = b.dataset.lo as Tool;
    // 한 번에 하나: 누른 것이 켜져 있으면 끄고, 아니면 그것만 켠다
    const was = on.has(t); on.clear(); if (!was) { on.add(t); if (t === 'cctv') toast('생활방범 CCTV가 달린 자리예요. 찍는 방향과 켜져 있는지는 자료에 없어요.', { key: 'lo-cctv' }); }
    bar.querySelectorAll<HTMLButtonElement>('[data-lo]').forEach((x) => x.setAttribute('aria-pressed', String(on.has(x.dataset.lo as Tool))));
    // CCTV를 켜면 건물 시세 핀을 흐리게(2026-12-03 사용자 '추천대로': 핀에 점이 가려서)
    map.getContainer().classList.toggle('kk-cctv', on.has('cctv'));
    hinted = false;
    fresh = true;
    document.dispatchEvent(new CustomEvent('rent:view')); // [보기 ▾] 칩 글자
    void draw();
  }, { signal });
  let tm = 0;
  const later = () => { clearTimeout(tm); tm = window.setTimeout(() => void draw(), 60); };
  map.on('moveend', later);
  return { destroy() { map.getContainer().classList.remove('kk-cctv'); clearTimeout(tm); map.off('moveend', later); layer.remove(); ctl.remove(); } };
}
