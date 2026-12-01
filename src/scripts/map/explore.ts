// 첫 화면 '동네 둘러보기 지도'(2026-12-01 사용자 '전월세 정보는 전월세 눌렀을 때만, 메인은 지도로 컨텐츠 구성, 확대하면 전월세 가지 말고').
// 줌만으로 펼쳐진다: 멀리 = 시·군·구 카드(이름 + 이번 달 축제나 대표 시장·공원), 12~ = 동 카드(이름 + 소개 한 줄), 15~ = 시장·공원·볼거리·축제 핀.
// 카드를 누르면 그곳으로 확대만 하고(다른 화면으로 넘어가지 않음), 동 카드는 아래 카드에 [동네 소개 보기]·[전월세 보기].
// 위 칩(전체·축제·시장·공원·볼거리)으로 핀 종류를 고른다. 순위·판정 없이 모든 동네 같은 방식. 바깥 요청 없음(자료는 /geo/explore*.json).
import type Leaflet from 'leaflet';
import type { Ctx, Layer, Focus } from './shell.ts';
import { createMap, releaseMap, esc, placeLabels, meIcon, reduced } from './base.ts';
import { TOUR_IC, tourNow } from './tour.ts';
import { netFail } from '../ui/toast.ts';
import { dv } from '../dv.ts';

type Sg = [number, number, string, string | null, string];
type Dg = [number, number, string, string | null, string | null, string | null, string];
type Pn = [number, number, string, 'market' | 'park' | 'sight' | 'fest', string, string, string];
const Z_DONG = 12, Z_PIN = 15;
const KIND: Record<Pn[3], string> = { market: '시장', park: '공원', sight: '볼거리', fest: '축제' };
const md = (d: string) => (d ? `${Number(d.slice(5, 7))}.${Number(d.slice(8, 10))}` : '');

export async function mount(ctx: Ctx): Promise<Layer> {
  const { L, map } = await createMap(ctx.canvas);
  map.setView([37.5, 127.0], 10);
  const lbl = L.layerGroup().addTo(map), pins = L.layerGroup().addTo(map);
  let idx: { sgg: Sg[]; dong: Dg[] } | null = null, pts: Pn[] | null = null, ptsP: Promise<Pn[]> | null = null;
  let kind: string = 'all';
  // 지도 위 칩(전체·축제·시장·공원·볼거리): 동 단계 핀을 거르고, 멀리서도 고르면 그 종류 핀을 바로 보여 준다
  const chips = document.createElement('div');
  chips.className = 'ex-chips'; chips.setAttribute('role', 'group'); chips.setAttribute('aria-label', '보고 싶은 것');
  for (const [k, t] of [['all', '전체'], ['fest', '축제'], ['market', '시장'], ['park', '공원'], ['sight', '볼거리']]) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'v-chip'; b.dataset.k = k; b.textContent = t; b.setAttribute('aria-pressed', String(k === 'all'));
    b.addEventListener('click', () => { kind = k; chips.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); void draw(); });
    chips.append(b);
  }
  L.DomEvent.disableClickPropagation(chips);
  ctx.canvas.append(chips);

  const loadPins = () => (ptsP ??= fetch(dv('/geo/explore-pins.json')).then((r) => (r.ok ? r.json() : [])).catch(() => { netFail(); return []; }));
  const card = (html: string, ll: [number, number], label: string, onClick: () => void, cls = '') => {
    const m = L.marker(ll, { keyboard: true, title: '', icon: L.divIcon({ className: 'mv-lbl-wrap', iconSize: [0, 0], html: `<span class="kk-area kk-ex ${cls}">${html}</span>` }) });
    m.on('click', onClick); m.addTo(lbl);
    const el = m.getElement(); el?.setAttribute('role', 'button'); el?.setAttribute('aria-label', label);
    return el?.querySelector<HTMLElement>('.kk-area') ?? null;
  };
  const pickDong = (d: Dg) => {
    ctx.pick({ key: `dong:${d[6]}|${d[2]}`, title: d[2], sub: d[3] ?? undefined, href: d[4] ?? d[5] ?? undefined, linkLabel: d[4] ? '동네 소개 보기' : d[5] ? '전월세 보기' : undefined });
  };
  let seq = 0;
  let shownPins = new Set<string>();
  const draw = async () => {
    const my = ++seq;
    idx ??= await fetch(dv('/geo/explore.json')).then((r) => (r.ok ? r.json() : { sgg: [], dong: [] })).catch(() => { netFail(); return { sgg: [], dong: [] }; });
    const z = map.getZoom(), v = map.getBounds().pad(0.1);
    const wantPins = z >= Z_PIN || kind !== 'all';
    if (wantPins) pts ??= await loadPins();
    if (my !== seq) return;
    lbl.clearLayers(); pins.clearLayers();
    const was = shownPins; shownPins = new Set(); // 지난번에도 있던 핀은 다시 나타나는 움직임 없이(2026-12-01 사용자 '뒤늦게 제자리로 움직이는 게 보임')
    const items: { el: HTMLElement; x: number; y: number; w: number; h: number }[] = [];
    const push = (el: HTMLElement | null, ll: [number, number]) => { if (!el) return; const p = map.latLngToContainerPoint(ll); items.push({ el, x: p.x, y: p.y, w: el.offsetWidth, h: el.offsetHeight }); };
    if (wantPins && pts) {
      // 핀: 보이는 칸 안, 고른 종류만. 너무 많으면(멀리서 '공원' 등) 앞 300개만 — 확대하면 다 보인다
      const list = pts.filter((p) => (kind === 'all' || p[3] === kind) && v.contains([p[0], p[1]])).slice(0, 300);
      for (const p of list) {
        const t = p[3] === 'fest' ? [md(p[5]), p[6] && p[6] !== p[5] ? md(p[6]) : ''].filter(Boolean).join('~') : p[3] === 'market' ? p[4] : KIND[p[3]];
        const href = `https://map.kakao.com/link/map/${encodeURIComponent(p[2])},${p[0]},${p[1]}`;
        const html = `<a class="tp tp-${p[3]}" href="${esc(href)}" target="_blank" rel="noopener"><i aria-hidden="true"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${TOUR_IC[p[3]]}</svg></i><b>${esc(p[2])}</b><em>${esc(t)}</em><s class="tp-n" hidden></s><span class="sr-only">(${KIND[p[3]]}, 카카오맵 새 창)</span></a>`;
        const key = `${p[0]},${p[1]},${p[2]}`; shownPins.add(key);
        const m = L.marker([p[0], p[1]], { interactive: false, keyboard: false, icon: L.divIcon({ className: `tp-wrap${was.has(key) ? '' : ' tp-new'}`, iconSize: [0, 0], html }) }).addTo(pins);
        const el = m.getElement(); if (el) L.DomEvent.disableClickPropagation(el);
      }
    }
    if (z < Z_DONG && kind === 'all') {
      for (const s of idx!.sgg) {
        if (!v.contains([s[0], s[1]])) continue;
        const el = card(`<b>${esc(s[2])}</b>${s[3] ? `<s>${esc(s[3])}</s>` : ''}`, [s[0], s[1]], `${s[2]}${s[3] ? `, ${s[3]}` : ''}. 눌러서 확대`, () => map.flyTo([s[0], s[1]], Z_DONG + 1, { animate: !reduced() }));
        push(el, [s[0], s[1]]);
      }
    } else if (kind === 'all' && z < Z_PIN) {
      for (const d of idx!.dong) {
        if (!v.contains([d[0], d[1]])) continue;
        const near = z >= Z_PIN;
        const el = card(`<b>${esc(d[2])}</b>${d[3] && !near ? `<s>${esc(d[3])}</s>` : ''}`, [d[0], d[1]], `${d[2]}${d[3] ? `, ${d[3]}` : ''}`, () => { if (map.getZoom() < Z_PIN) map.flyTo([d[0], d[1]], Z_PIN, { animate: !reduced() }); pickDong(d); }, near ? 'is-muted' : '');
        push(el, [d[0], d[1]]);
      }
    }
    placeLabels(items);
    // 핀이 겹치면 앞(먼저 그린 것)만 남기고 남은 핀에 '+N'(tour.ts와 같은 방식)
    requestAnimationFrame(() => {
      const kept: { b: DOMRect; el: HTMLElement; n: number }[] = [];
      pins.eachLayer((l) => {
        const el = (l as Leaflet.Marker).getElement()?.firstElementChild as HTMLElement | null;
        if (!el) return;
        el.style.visibility = '';
        const b = el.getBoundingClientRect();
        const hit = kept.find((q) => b.left < q.b.right + 2 && b.right > q.b.left - 2 && b.top < q.b.bottom + 2 && b.bottom > q.b.top - 2);
        if (hit) { el.style.visibility = 'hidden'; hit.n++; } else kept.push({ b, el, n: 0 });
      });
      for (const k of kept) { const t = k.el.querySelector<HTMLElement>('.tp-n'); if (t) { t.hidden = !k.n; t.textContent = `+${k.n}`; } }
    });
    // 핀 단계(15~)에선 동 이름표가 숨겨지니(kk-detail) 가운데 동의 카드를 아래에 띄운다: [동네 소개 보기]
    if (z >= Z_PIN && kind === 'all') {
      const c = map.getCenter();
      let best: Dg | null = null, bd = Infinity;
      for (const d of idx!.dong) { const k = (d[0] - c.lat) ** 2 + ((d[1] - c.lng) * 0.8) ** 2; if (k < bd) { bd = k; best = d; } }
      if (best && best !== lastDong) { lastDong = best; pickDong(best); }
    } else if (lastDong) { lastDong = null; ctx.canvas.closest('.map-pane')?.querySelector<HTMLButtonElement>('.mv-card:not([hidden]) .mv-card-close')?.click(); } // 다시 멀어지면 그 동 카드는 닫는다
  };
  let lastDong: Dg | null = null;
  map.on('moveend', () => void draw()); // 확대가 끝나도 moveend가 오므로 한 번만 그린다(두 번 그리며 깜빡이던 것)
  // 첫 화면 '이번 달 축제'의 '축제 지도로 보기'(MonthFest → setTour): 축제 칩을 켜고 그 축제들이 다 보이게
  const onTour = () => {
    const t = tourNow(); if (!t) return;
    chips.querySelector<HTMLButtonElement>('[data-k="fest"]')?.click();
    map.fitBounds(L.latLngBounds(t.pts.map((p) => [p.lat, p.lng] as [number, number])), { padding: [60, 60], maxZoom: 15, animate: !reduced() });
  };
  document.addEventListener('map:tour', onTour);
  void draw();
  let me: Leaflet.Marker | null = null;
  return {
    focus(_f: Focus) {},
    hover() {},
    resize() { map.invalidateSize(); },
    me(pt) { me?.remove(); me = L.marker([pt.lat, pt.lng], { icon: meIcon(L), keyboard: false, interactive: false, zIndexOffset: 4000 }).addTo(map); map.flyTo([pt.lat, pt.lng], Z_PIN, { animate: !reduced() }); },
    destroy() { document.removeEventListener('map:tour', onTour); chips.remove(); releaseMap(map); },
  };
}
