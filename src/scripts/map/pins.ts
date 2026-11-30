// 장소 핀 지도 v2(주차장 등). 핀 = 핵심 사실 한 가지를 적은 작은 알약(무료·300원/5분·24시간), 가까운 핀은 개수 묶음.
// 지도에서 핀을 누르는 것 = 목록 줄을 누르는 것(PC는 상세로 이동, 모바일은 카드). 목록 필터(list:filtered)와 같은 핀만 보인다.
// 상세 화면(data-focus-id)은 그 핀을 크게 표시하고 그 자리로 맞춘다.
import 'leaflet.markercluster/dist/MarkerCluster.css';
import type * as Leaflet from 'leaflet';
import { createMap, esc, LG, meIcon } from './base.ts';
import type { Ctx, Layer } from './shell.ts';

// 핀을 눌러 다른 주차장 상세로 넘어갈 때 지도 확대·위치를 이어 간다(2026-11-27 사용자 '누를 때마다 줌인이 반복'):
// 페이지마다 지도를 새로 그리면서 16단계로 돌아가 묶음이 다시 생기고, 또 확대되던 문제.
let lastView: { lat: number; lng: number; z: number; t: number } | null = null;

type Pt = { id: string; name: string; lat: number; lng: number; href: string; meta?: string; badge?: string; addr?: string; tag?: string; tone?: string };

export async function mount(ctx: Ctx): Promise<Layer> {
  const { canvas } = ctx;
  let points = JSON.parse(canvas.dataset.points || '[]') as Pt[];
  const { L, map } = await createMap(canvas);
  await import('leaflet.markercluster');
  // 핀 v3: 요금 구분 색(무료 초록 · 유료 잉크 · 혼합 청록 · 확인 필요 회색) + 핵심 글자. 고른 핀은 이름이 위에 붙는다
  // 콕콕 마커 v5(2026-11-30): 요금 구분 색 면 + 흰 'P' 배지 + 줄기 끝 살구 점이 자리를 콕. 고른 곳은 이름(작게)·요금(크게) 두 줄
  const pinOf = (p: Pt) => { const t = p.tone ?? 'info'; const bdg = t !== 'info' ? '<i class="kk-bdg" aria-hidden="true">P</i>' : '';
    return L.divIcon({ className: 'map-hit map-hit-tag', iconSize: [0, 0], iconAnchor: [0, 0],
      html: `<span class="kk-pin kk-p kk-${esc(t)}">${bdg}<span class="kk-t"><s class="nm">${esc(p.name)}</s><b>${esc(p.tag ?? '●').replace(/^([\d,]+)(원.*)$/, '$1<small>$2</small>')}</b></span><i class="kk-d"></i></span>` }); };
  const cluster = (L as unknown as { markerClusterGroup: (o: object) => Leaflet.FeatureGroup & { addLayers(l: Leaflet.Layer[]): void; clearLayers(): void; getVisibleParent(m: Leaflet.Marker): Leaflet.Marker | null; zoomToShowLayer(m: Leaflet.Marker, cb: () => void): void } }).markerClusterGroup({
    showCoverageOnHover: false, maxClusterRadius: 90, spiderfyDistanceMultiplier: 1.6, chunkedLoading: true,
    // 묶음 v3(2026-11-26 '지도 더 편하게'): 'N곳' + 그 안 무료 개수(초록 점). 무료를 찾는 사람이 확대 전에 어디로 갈지 알 수 있게
    iconCreateFunction: (c: { getChildCount(): number; getAllChildMarkers(): Leaflet.Marker[] }) => {
      const n = c.getChildCount(); const sz = n < 10 ? 's' : n < 100 ? 'm' : 'l'; const hit = sz === 'l' ? 52 : 44;
      const kids = c.getAllChildMarkers().map((m) => m.options as { tone?: string; tag?: string });
      const free = kids.filter((o) => o.tone === 'free').length;
      // 묶음도 낱개와 같은 형식: 위 'N곳', 아래 요금 범위(5분 기준으로 맞춤). 누르기 전에 안을 짐작할 수 있게(2026-11-30 사용자)
      const fees = kids.flatMap((o) => { const m = /^([\d,]+)원\/(\d+)분/.exec(o.tag ?? ''); return m ? [Math.round(Number(m[1].replace(/,/g, '')) / Number(m[2]) * 5 / 10) * 10] : []; });
      const lo = fees.length ? Math.min(...fees) : 0, hi = fees.length ? Math.max(...fees) : 0;
      const rng = fees.length ? `${free ? '무료' : lo.toLocaleString('ko-KR')}${free || lo !== hi ? `~${hi.toLocaleString('ko-KR')}` : ''}<small>원</small>` : free ? '무료' : '';
      const say = fees.length ? `5분 ${free ? '무료' : `${lo}원`}${free || lo !== hi ? `~${hi}원` : ''}` : '';
      return L.divIcon({ className: 'map-hit', html: `<span class="kk-grp kk-grp-${sz}" aria-hidden="true">${rng ? `<s>${n.toLocaleString('ko-KR')}곳${fees.length ? ' · 5분' : ''}</s>` : ''}${rng ? `<b>${rng}</b>` : `<b>${n.toLocaleString('ko-KR')}<small>곳</small></b>`}${free && fees.length ? `<em>무료 ${free}</em>` : ''}</span><span class="sr-only">${n}곳 묶음${say ? `, ${say}` : ''}${free ? `, 무료 ${free}곳` : ''}, 눌러서 확대</span>`, iconSize: [hit, hit] }); },
  });
  let byId = new Map(points.map((p) => [p.id, p]));
  const markers = new Map<string, Leaflet.Marker>();
  let shown = new Set(points.map((p) => p.id));
  let active: string | null = canvas.dataset.focusId ?? null;
  let hoverEl: HTMLElement | null = null;
  const paint = (id: string) => { const m = markers.get(id); m?.getElement()?.classList.toggle('is-active', id === active); m?.setZIndexOffset(id === active ? 5000 : 0); }; // 고른 핀(이름 붙은 큰 알약)은 이웃 핀 위로

  const build = () => { for (const p of points) {
    const m = L.marker([p.lat, p.lng], { icon: pinOf(p), title: p.name, keyboard: true, alt: p.name, tone: p.tone, tag: p.tag } as Leaflet.MarkerOptions);
    m.on('add', () => { m.getElement()?.setAttribute('aria-label', p.name); paint(p.id); });
    m.on('mouseover', () => { if (LG.matches) ctx.hovered(p.id); });
    m.on('mouseout', () => ctx.hovered(null));
    m.on('click', (e) => {
      L.DomEvent.stopPropagation(e);
      const prev = active; active = p.id; if (prev) paint(prev); paint(p.id);
      const c = map.getCenter(); lastView = { lat: c.lat, lng: c.lng, z: map.getZoom(), t: Date.now() };
      ctx.pick({ key: p.id, title: p.name, sub: p.addr, value: p.meta, note: p.badge, href: p.href }, (e as Leaflet.LeafletMouseEvent).originalEvent instanceof KeyboardEvent);
      // 모바일: 아래 요약 카드에 가리거나 화면 끝에 잘리지 않게 고른 핀을 보이는 곳으로 살짝 옮긴다
      if (!LG.matches) requestAnimationFrame(() => {
        const c = document.querySelector<HTMLElement>('.mv-card:not([hidden])');
        map.panInside(m.getLatLng(), { paddingTopLeft: [70, 110], paddingBottomRight: [70, (c?.offsetHeight ?? 0) + 110] });
      });
    });
    markers.set(p.id, m);
  } };
  build();
  cluster.addLayers([...markers.values()]);
  map.addLayer(cluster);
  const clearHover = () => { hoverEl?.classList.remove('is-hover'); hoverEl = null; };
  map.on('zoomstart movestart', clearHover);

  // 지역 틀(2026-11-27 사용자 '지역 고르면 경계 보이면 낫지 않아?'): 고른 시·도/시·군·구/동 경계를 흰 선 + 자두빛 번짐으로,
  // 바깥은 아주 옅게 어둡게. 핀 아래 칸(overlayPane)에 그려 핀 가독성은 그대로, 누를 수 없는 선(interactive false).
  type Area = { sido: string; slug?: string; dong?: string | null };
  let area = JSON.parse(canvas.dataset.area || 'null') as Area | null;
  const areaLayer = L.layerGroup().addTo(map);
  const drawArea = async (refit = true) => {
    areaLayer.clearLayers();
    const a = area;
    if (!a) return;
    const want = JSON.stringify(a);
    type FC = { features: { properties: Record<string, string>; geometry: GeoJSON.Geometry }[] };
    const get = (u: string) => fetch(u).then((r) => (r.ok ? (r.json() as Promise<FC>) : null)).catch(() => null);
    let target: GeoJSON.Geometry | null = null, parent: GeoJSON.Geometry | null = null;
    if (a.slug) {
      const sgg = await get('/geo/area/sgg.json');
      const sg = sgg?.features.find((f) => f.properties.f === `${a.sido}__${a.slug}`)?.geometry ?? null;
      if (a.dong) {
        const emd = await get(`/geo/area/emd/${a.sido}__${a.slug}.json`);
        target = emd?.features.find((f) => f.properties.k === a.dong)?.geometry ?? null;
        parent = sg;
        if (!target) { target = sg; parent = null; } // 동 경계가 없으면 시·군·구로
      } else target = sg;
    } else {
      const sd = await get('/geo/area/sido.json');
      target = sd?.features.find((f) => f.properties.sido === a.sido)?.geometry ?? null;
    }
    if (!target || want !== JSON.stringify(area)) return;
    // 바깥 옅게: 수도권을 넉넉히 덮는 사각형에 고른 지역을 구멍으로
    const rings = (g: GeoJSON.Geometry) => (g.type === 'Polygon' ? [g.coordinates[0]] : g.type === 'MultiPolygon' ? g.coordinates.map((p) => p[0]) : []);
    const world = [[118, 30], [136, 30], [136, 44], [118, 44], [118, 30]]; // 지도 범위보다 넉넉히(가장자리가 회색 판으로 보이지 않게)
    L.geoJSON({ type: 'Polygon', coordinates: [world, ...rings(target)] } as GeoJSON.Polygon, { interactive: false, style: { stroke: false, fillColor: '#FFFFFF', fillOpacity: 0.3 } }).addTo(areaLayer); // 바깥은 옅은 흰 막(2026-11-27 사용자 '회색이라 어두움')
    if (parent) L.geoJSON(parent as GeoJSON.GeoJsonObject, { interactive: false, style: { color: '#6B1F57', weight: 1.5, opacity: 0.45, fill: false, className: 'rm-edge' } }).addTo(areaLayer);
    const sel = L.geoJSON(target as GeoJSON.GeoJsonObject, { interactive: false, style: { color: '#6B1F57', weight: 2.5, opacity: 1, fillColor: '#6B1F57', fillOpacity: 0.05, className: 'rm-sel' } }).addTo(areaLayer);
    // 목록 화면은 고른 지역 전체(경계 + 핀)가 보이게 맞춘다. 상세 화면(active)은 그 핀 자리 그대로
    if (!active && refit) {
      const b = sel.getBounds();
      for (const p of points) b.extend([p.lat, p.lng]);
      map.fitBounds(land(b), { paddingTopLeft: [32, 72], paddingBottomRight: [56, 32], maxZoom: 16 });
    }
  };
  // 첫 화면 범위: 서해 먼 섬(옹진군, 동경 126.35도 서쪽)까지 넣으면 육지가 작게 보여서 잘라 낸다(2026-11-27 사용자)
  const land = (b: Leaflet.LatLngBounds) => (b.getWest() < 126.35 && b.getEast() > 126.6 ? L.latLngBounds([b.getSouth(), 126.35], [b.getNorth(), b.getEast()]) : b);
  let kept = false;
  const fit = () => {
    const f = active ? byId.get(active) : null;
    if (f) {
      // 방금 지도에서 핀을 눌러 왔으면 그 확대·위치 그대로(고른 핀이 화면 안일 때)
      const v = lastView && Date.now() - lastView.t < 15000 ? lastView : null;
      lastView = null;
      if (v) { map.setView([v.lat, v.lng], v.z, { animate: false }); if (map.getBounds().contains([f.lat, f.lng])) { kept = true; return; } }
      map.setView([f.lat, f.lng], 17); return;
    }
    if (!points.length) return;
    const b = L.latLngBounds(points.map((p) => [p.lat, p.lng] as [number, number]));
    if (points.length === 1) { map.setView(b.getCenter(), 16); return; }
    // 수도권 전체(지역을 고르지 않은 첫 화면)는 범위 한가운데를 화면 가운데로(전월세 지도와 같은 방식)
    if (!area) { map.setView(land(b).getCenter(), Math.min(16, map.getBoundsZoom(land(b), false, L.point(88, 104)))); return; }
    map.fitBounds(land(b), { paddingTopLeft: [32, 72], paddingBottomRight: [56, 32], maxZoom: 16 });
  };
  fit();
  void drawArea();
  if (active) { const m = markers.get(active); if (m) { if (kept && cluster.getVisibleParent(m) === m) paint(active); else cluster.zoomToShowLayer(m, () => paint(active!)); } }

  let meMarker: Leaflet.Marker | null = null;
  return {
    focus() { /* 핀 화면은 repin으로 */ },
    // 주차장 화면끼리 이동(2026-11-27 사용자 '주차장 고를 때 꼭 화면이 깜빡여야 해?'): 지도를 새로 만들지 않고
    // 핀·지역 틀·고른 핀만 바꾼다. 확대·위치는 그대로, 고른 핀이 화면 밖이거나 묶음 속이면 그 핀만 보이게.
    repin() {
      const nextPts = JSON.parse(canvas.dataset.points || '[]') as Pt[];
      const nextArea = JSON.parse(canvas.dataset.area || 'null') as Area | null;
      const prev = active; active = canvas.dataset.focusId ?? null;
      const samePts = nextPts.length === points.length && nextPts.every((p) => byId.has(p.id));
      if (!samePts) {
        cluster.clearLayers(); markers.clear(); meMarker?.remove(); meMarker = null;
        points = nextPts; byId = new Map(points.map((p) => [p.id, p])); shown = new Set(points.map((p) => p.id));
        build(); cluster.addLayers([...markers.values()]);
      } else { if (prev) paint(prev); }
      const areaChanged = JSON.stringify(nextArea) !== JSON.stringify(area);
      area = nextArea;
      if (areaChanged) void drawArea(false);
      if (active) {
        const m = markers.get(active), f = byId.get(active);
        if (m && f) {
          if (!map.getBounds().contains([f.lat, f.lng])) map.setView([f.lat, f.lng], Math.max(map.getZoom(), 16), { animate: false });
          if (cluster.getVisibleParent(m) === m) paint(active); else cluster.zoomToShowLayer(m, () => paint(active!));
        }
      } else if (!samePts || areaChanged) fit();
    },
    hover(id) {
      clearHover();
      const m = id ? markers.get(id) : null;
      if (!m || !shown.has(id!)) return;
      const vis = cluster.getVisibleParent(m);
      hoverEl = (vis?.getElement() as HTMLElement | undefined) ?? null;
      hoverEl?.classList.add('is-hover');
    },
    filter(ids) {
      const next = ids ?? new Set(points.map((p) => p.id));
      clearHover();
      shown = new Set([...next].filter((x) => markers.has(x)));
      cluster.clearLayers();
      cluster.addLayers([...shown].map((x) => markers.get(x)!));
    },
    me(pt, near) {
      meMarker?.remove();
      // 이 화면 지역 밖의 가까운 주차장도 핀으로 더한다(내 주변은 지역 경계를 모름)
      const add: Leaflet.Marker[] = [];
      for (const l of near ?? []) {
        const id = `near:${l.href}`;
        if ([...byId.values()].some((p) => p.href === l.href) || markers.has(id)) continue;
        const p: Pt = { id, name: l.name, lat: l.lat, lng: l.lng, href: l.href, tag: l.tag, tone: l.tone };
        byId.set(id, p);
        const m = L.marker([p.lat, p.lng], { icon: pinOf(p), title: p.name, keyboard: true, alt: p.name, tone: p.tone, tag: p.tag } as Leaflet.MarkerOptions);
        m.on('click', (e) => { L.DomEvent.stopPropagation(e); ctx.pick({ key: id, title: p.name, value: p.tag, href: p.href }, (e as Leaflet.LeafletMouseEvent).originalEvent instanceof KeyboardEvent); });
        markers.set(id, m); shown.add(id); add.push(m);
      }
      if (add.length) { cluster.addLayers(add); canvas.parentElement?.querySelector('.mv-nopins')?.remove(); }
      meMarker = L.marker([pt.lat, pt.lng], { icon: meIcon(L), interactive: false, keyboard: false, zIndexOffset: 2000 }).addTo(map);
      const pts: [number, number][] = [[pt.lat, pt.lng], ...(near ?? []).slice(0, 5).map((l) => [l.lat, l.lng] as [number, number])];
      if (pts.length > 1) map.fitBounds(L.latLngBounds(pts), { padding: [48, 48], maxZoom: 16 }); else map.setView([pt.lat, pt.lng], 15);
    },
    resize() { map.invalidateSize(); },
    reveal() {
      const p = active ? byId.get(active) : null;
      if (p && !map.getBounds().pad(-0.12).contains([p.lat, p.lng])) map.panTo([p.lat, p.lng]);
    },
    destroy() { map.remove(); },
  };
}
