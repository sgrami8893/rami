// 첫 화면 '동네 알아 가기 지도'(2026-12-02 사용자 D안). 가격 없이 동마다 좋은 점 한 줄(src/lib/explore.ts).
// 멀리 = 시·군·구 이름표(이번 달 축제나 넓은 공원), 누르면 그 시·군·구로 확대. 12~ = 동 이름표(이번 달 축제·공원·볼거리), 누르면 그 동네 화면(동네 찾기 동 화면)으로.
// 모든 동네 같은 방식, 순위·판정 없음. 바깥 요청 없음(자료는 /geo/explore.json).
import type Leaflet from 'leaflet';
import type { Ctx, Layer, Focus } from './shell.ts';
import { createMap, releaseMap, esc, placeLabels, meIcon, reduced } from './base.ts';
import { netFail } from '../ui/toast.ts';
import { dv } from '../dv.ts';

type Sg = [number, number, string, string | null];
type Dg = [number, number, string, string | null, string | null];
const Z_DONG = 12;

export async function mount(ctx: Ctx): Promise<Layer> {
  const { L, map } = await createMap(ctx.canvas);
  map.setView([37.53, 126.98], 11, { animate: false });
  const lbl = L.layerGroup().addTo(map);
  let idx: { sgg: Sg[]; dong: Dg[] } | null = null;
  const go = (href: string) => void import('../soft-nav.ts').then((m) => m.navigate(new URL(href, location.href)));
  const card = (html: string, ll: [number, number], label: string, onClick: () => void) => {
    const m = L.marker(ll, { keyboard: true, title: '', icon: L.divIcon({ className: 'mv-lbl-wrap', iconSize: [0, 0], html: `<span class="kk-area kk-tl kk-ex">${html}</span>` }) });
    m.on('click', onClick); m.addTo(lbl);
    const el = m.getElement(); el?.setAttribute('role', 'button'); el?.setAttribute('aria-label', label);
    return el?.querySelector<HTMLElement>('.kk-area') ?? null;
  };
  let seq = 0;
  const draw = async () => {
    const my = ++seq;
    idx ??= await fetch(dv('/geo/explore.json')).then((r) => (r.ok ? r.json() : { sgg: [], dong: [] })).catch(() => { netFail(); return { sgg: [], dong: [] }; });
    if (my !== seq) return;
    lbl.clearLayers();
    const z = map.getZoom(), v = map.getBounds().pad(0.1);
    const items: { el: HTMLElement; x: number; y: number; w: number; h: number }[] = [];
    // 사이트 공통 '모서리 콕' 카드: 왼쪽 아래 각진 모서리가 동 가운데, 몸통은 오른쪽 위(rent.ts layoutLabels와 같은 셈)
    const push = (el: HTMLElement | null, ll: [number, number]) => { if (!el) return; const p = map.latLngToContainerPoint(ll); const w = el.offsetWidth, h = el.offsetHeight; items.push({ el: el.parentElement ?? el, x: p.x + w / 2, y: p.y - h / 2, w, h }); };
    if (z < Z_DONG) {
      for (const s of idx!.sgg) {
        if (!v.contains([s[0], s[1]])) continue;
        push(card(`<b>${esc(s[2])}</b>${s[3] ? `<s>${esc(s[3])}</s>` : ''}`, [s[0], s[1]], `${s[2]}${s[3] ? `, ${s[3]}` : ''}. 눌러서 동네 보기`, () => map.flyTo([s[0], s[1]], Z_DONG + 1, { animate: !reduced() })), [s[0], s[1]]);
      }
    } else {
      for (const d of idx!.dong) {
        if (!v.contains([d[0], d[1]])) continue;
        const href = d[4];
        push(card(`<b>${esc(d[2])}</b>${d[3] ? `<s>${esc(d[3])}</s>` : ''}`, [d[0], d[1]], `${d[2]}${d[3] ? `, ${d[3]}` : ''}${href ? '. 동네 화면 보기' : ''}`, () => { if (href) go(href); else map.flyTo([d[0], d[1]], Math.max(map.getZoom(), 14), { animate: !reduced() }); }), [d[0], d[1]]);
      }
    }
    placeLabels(items);
  };
  map.on('zoomend moveend', () => void draw());
  void draw();
  let me: Leaflet.Marker | null = null;
  return {
    focus(_f: Focus) {},
    hover() {},
    resize() { map.invalidateSize(); },
    me(pt) { me?.remove(); me = L.marker([pt.lat, pt.lng], { icon: meIcon(L), keyboard: false, interactive: false, zIndexOffset: 4000 }).addTo(map); map.flyTo([pt.lat, pt.lng], 14, { animate: !reduced() }); },
    destroy() { releaseMap(map); },
  };
}
