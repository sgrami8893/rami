// 첫 화면 '동네 알아 가기 지도'(2026-12-02 사용자 D안). 가격 없이 동마다 좋은 점 한 줄(src/lib/explore.ts).
// 멀리 = 시·군·구 이름(이번 달 축제가 있으면 'N월 축제'), 누르면 그 시·군·구로 확대. 12~ = 동 이름 + 좋은 점 하나(축제·공원·볼거리), 누르면 그 동네 화면(동네 찾기 동 화면)으로.
// 모양은 '글자만'(2026-12-02 사용자 A안 시안): 상자 없이 흰 글자 테두리 + 작은 유칼립투스 점.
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
  // 2026-12-02 사용자 '디자인 구려' → A안 '글자만': 상자 없이 지도 글자처럼 이름 + 좋은 점 하나, 아래 작은 점이 자리.
  // 좋은 점이 있는 동네를 먼저 놓고, 겹치면 숨긴다(여유를 넉넉히 둬서 빽빽하지 않게).
  const label = (name: string, line: string | null, ll: [number, number], aria: string, onClick: () => void) => {
    const m = L.marker(ll, { keyboard: true, title: '', icon: L.divIcon({ className: 'mv-lbl-wrap ex-wrap', iconSize: [0, 0], html: `<span class="ex-lbl${line ? '' : ' is-plain'}"><b>${esc(name)}</b>${line ? `<s>${esc(line)}</s>` : ''}</span>` }) });
    m.on('click', onClick); m.addTo(lbl);
    const el = m.getElement(); el?.setAttribute('role', 'button'); el?.setAttribute('aria-label', aria);
    return el?.querySelector<HTMLElement>('.ex-lbl') ?? null;
  };
  let seq = 0;
  const draw = async () => {
    const my = ++seq;
    idx ??= await fetch(dv('/geo/explore.json')).then((r) => (r.ok ? r.json() : { sgg: [], dong: [] })).catch(() => { netFail(); return { sgg: [], dong: [] }; });
    if (my !== seq) return;
    lbl.clearLayers();
    const z = map.getZoom(), v = map.getBounds().pad(0.1), mid = map.getSize().divideBy(2);
    const gap = z < Z_DONG ? 10 : 8;
    const items: { el: HTMLElement; x: number; y: number; w: number; h: number }[] = [];
    // 이름표는 점 위 가운데(글자 아래 끝 = 점). placeLabels는 가운데 좌표·크기로 겹침을 본다
    const size = map.getSize();
    // 화면 가장자리에서 잘리는 이름표는 놓지 않는다(반쯤 잘린 글자가 지저분해 보여서)
    const push = (el: HTMLElement | null, ll: [number, number]) => { if (!el) return; const p = map.latLngToContainerPoint(ll); const w = el.offsetWidth, h = el.offsetHeight; if (p.x - w / 2 < 2 || p.x + w / 2 > size.x - 2 || p.y - h < 2) { (el.parentElement ?? el).style.visibility = 'hidden'; return; } items.push({ el: el.parentElement ?? el, x: p.x, y: p.y - h / 2, w: w + gap * 2, h: h + gap * 2 }); };
    const order = <T extends [number, number, string, string | null, ...unknown[]]>(list: T[]) => list
      .filter((d) => v.contains([d[0], d[1]]))
      .map((d) => ({ d, k: (d[3] ? 0 : 1e6) + map.latLngToContainerPoint([d[0], d[1]]).distanceTo(mid) }))
      .sort((a, b) => a.k - b.k).map((x) => x.d);
    if (z < Z_DONG) {
      for (const s of order(idx!.sgg)) {
        push(label(s[2], s[3], [s[0], s[1]], `${s[2]}${s[3] ? `, ${s[3]}` : ''}. 눌러서 동네 보기`, () => map.flyTo([s[0], s[1]], Z_DONG + 1, { animate: !reduced() })), [s[0], s[1]]);
      }
    } else {
      for (const d of order(idx!.dong)) {
        const href = d[4];
        push(label(d[2], d[3], [d[0], d[1]], `${d[2]}${d[3] ? `, ${d[3]}` : ''}${href ? '. 동네 화면 보기' : ''}`, () => { if (href) go(href); else map.flyTo([d[0], d[1]], Math.max(map.getZoom(), 14), { animate: !reduced() }); }), [d[0], d[1]]);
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
