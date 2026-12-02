// 전월세 지도 오른쪽 생활 툴바(2026-12-02 사용자 '생활 지도 메뉴는 따로 있고 거긴 자세하게, 통합에서는 그냥 있다 정도에 조그만 핀으로 아이콘 예쁘게').
// - 오른쪽 위 세로 툴바(아이콘 + 짧은 글자). 한 번에 하나만 켜진다. 처음엔 꺼져 있다.
// - 켜면 그 시설의 작은 아이콘 핀만 가격 카드 아래 층(lifePane)에 그린다. 크게 확대(동 단계 SYNC_Z.dong)했을 때만, 보이는 칸 안 것만.
// - 핀을 누르면 짧은 카드 한 장(약국·화장실은 생활 지도와 같은 상세 카드, 주차장은 요금 한 줄 + 자세히 링크). 넘어가지 않는다.
// - 자료는 생활 지도와 같은 파일(/geo/{도구}.json)을 켤 때 처음 한 번만 받는다.
import type * as Leaflet from 'leaflet';
import { ICONS } from '../../lib/icons.ts';
import { dv } from '../dv.ts';
import { SYNC_Z } from './base.ts';
import { toast, josa } from '../ui/toast.ts';
import type { Ctx } from './shell.ts';

type Tool = 'pharmacy' | 'parking' | 'toilet';
const TOOLS: { k: Tool; label: string; icon: keyof typeof ICONS }[] = [
  { k: 'pharmacy', label: '약국', icon: 'pill' },
  { k: 'parking', label: '주차장', icon: 'square-parking' },
  { k: 'toilet', label: '화장실', icon: 'toilet' },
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
  let on: Tool | null = null;
  let hinted = false;
  const load = (t: Tool) => {
    if (!data.has(t)) data.set(t, fetch(dv(`/geo/${t}.json`)).then((r) => (r.ok ? (r.json() as Promise<Row[]>) : [])).then((rows) => rows.map(([lat, lng, name, href, tag]) => ({ lat, lng, name, href, tag }))).catch(() => { data.delete(t); return []; }));
    return data.get(t)!;
  };

  // ---- 툴바(Leaflet 컨트롤: 오른쪽 위, 폰은 지도 위쪽 카드 아래로 자동) ----
  const bar = L.DomUtil.create('div', 'lo-bar');
  bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', '지도에 생활 시설 같이 보기');
  for (const t of TOOLS) {
    const b = L.DomUtil.create('button', 'lo-btn', bar) as HTMLButtonElement;
    b.type = 'button'; b.dataset.lo = t.k; b.setAttribute('aria-pressed', 'false');
    b.innerHTML = `${svg(t.icon, 18)}<span>${t.label}</span>`;
  }
  L.DomEvent.disableClickPropagation(bar); L.DomEvent.disableScrollPropagation(bar);
  const Ctl = L.Control.extend({ onAdd: () => bar });
  const ctl = new Ctl({ position: 'topright' }).addTo(map);

  const icon = (t: Tool) => L.divIcon({ className: 'lo-wrap', iconSize: [0, 0], html: `<span class="lo-pin lo-${t}">${svg(TOOLS.find((x) => x.k === t)!.icon, 13)}</span>` });
  const draw = async () => {
    layer.clearLayers();
    const t = on;
    if (!t) return;
    if (map.getZoom() < SYNC_Z.dong) {
      if (!hinted) { hinted = true; { const w = TOOLS.find((x) => x.k === t)!.label; toast(`조금 더 크게 확대하면 ${w}${josa(w, '이', '가')} 보여요`, { key: 'lo-zoom' }); } }
      return;
    }
    const pts = await load(t);
    if (on !== t) return;
    const b = map.getBounds().pad(0.1);
    let n = 0;
    for (const p of pts) {
      if (!b.contains([p.lat, p.lng])) continue;
      if (++n > MAX) break;
      const m = L.marker([p.lat, p.lng], { pane: 'lifePane', icon: icon(t), keyboard: true, alt: p.name, title: p.name }).addTo(layer);
      m.on('click', (e) => { L.DomEvent.stopPropagation(e); open(t, p, (e as Leaflet.LeafletMouseEvent).originalEvent instanceof KeyboardEvent); });
    }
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
        const r = await pc.placeCardHtml(t, p);
        if (!body.isConnected || body.closest('.mv-card')?.hasAttribute('hidden')) return;
        body.innerHTML = r.html;
      });
    } }, kb);
  };
  bar.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLButtonElement>('[data-lo]');
    if (!b) return;
    const t = b.dataset.lo as Tool;
    on = on === t ? null : t;
    bar.querySelectorAll<HTMLButtonElement>('[data-lo]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.lo === on)));
    hinted = false;
    void draw();
  }, { signal });
  let tm = 0;
  const later = () => { clearTimeout(tm); tm = window.setTimeout(() => void draw(), 60); };
  map.on('moveend', later);
  return { destroy() { clearTimeout(tm); map.off('moveend', later); layer.remove(); ctl.remove(); } };
}
