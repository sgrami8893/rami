// 담은 곳 지도(2026-12-02 사용자 C안 '지도에서 제대로 활용'). 이 브라우저에 담은 것만 지도에 올린다.
// - 담은 동네(dnkk:kok:cand:v1, 동 코드): 동 경계를 옅게 칠하고 '콕 핀' + 이름 + 좋은 점 한 줄(첫 화면과 같은 한 줄, /geo/my.json)
// - 담은 집(dnkk:home:cand:v1): 건물 자리(전월세 건물 자료의 좌표)에 흰 네모 + 집 아이콘 + 이름
// - 누르면: PC는 그 동네 화면·건물 이력으로, 폰은 카드 한 장(shell.ts pick). 목록 줄에 마우스를 올리면 지도 표시가 같이 커진다([data-map-id])
// - 가격은 띄우지 않는다(상시 원칙: 전월세 값은 전월세 메뉴에서만). 좌표·목록은 서버로 보내지 않는다(받는 것은 공개 정적 자료뿐)
import type Leaflet from 'leaflet';
import type { Ctx, Layer, Focus } from './shell.ts';
import { createMap, releaseMap, esc, reduced, meIcon, KK, LG, repPin } from './base.ts';
import { dv } from '../dv.ts';
import * as pin from './pin-card.ts';
import { readHomes } from '../home-cand.ts';
import { loadMyIndex, readCand } from '../my-data.ts';


export async function mount(ctx: Ctx): Promise<Layer> {
  const { L, map } = await createMap(ctx.canvas);
  if (ctx.signal?.aborted) return { focus: () => {}, hover: () => {}, resize: () => {}, destroy: () => {} }; // 지도를 받는 사이 이미 떠났으면 그리지 않는다(shell.ts ctx.signal)
  const ac = new AbortController();
  const area = L.layerGroup().addTo(map);
  const marks = L.layerGroup().addTo(map);
  // 다 뜨기 전에 떠나면(메뉴 연타) 그린 것을 바로 치운다: 이 화면 destroy는 다 뜬 뒤에만 불려서 늦게 온 핀이 다음 화면에 남았다(2026-12-07)
  let ready = false; // 다 뜬 뒤엔 destroy가 옛 핀 그림을 남기고 치운다(apply.ts와 같음)
  ctx.signal?.addEventListener('abort', () => { if (ready) return; ac.abort(); area.remove(); marks.remove(); }, { once: true });
  const byKey = new Map<string, Leaflet.Marker>(); // 요소는 그때그때 getElement()로(층을 다시 붙이면 새 요소가 생긴다)
  const elOf = (k: string) => byKey.get(k)?.getElement() ?? null;
  const pts: [number, number][] = [];

  const add = (key: string, ll: [number, number], html: string, aria: string, cls: string, anchor: [number, number], pick: Parameters<Ctx['pick']>[0]) => {
    const m = L.marker(ll, { keyboard: true, title: '', riseOnHover: true, zIndexOffset: key.startsWith('d:') ? 1000 : 0, icon: L.divIcon({ className: `rp-wrap my-wrap ${cls}`, html, iconSize: [0, 0], iconAnchor: anchor }) /* 표준 잎 핀(2026-12-04 옛 콕 핀·흰 네모 정리) */ });
    // 바로 넘기지 않고 카드 먼저(2026-12-03 사용자 '핀 누를 때 바로 이동은 불친절'): 카드 안 '동네 화면 보기'·'건물 이력 보기'(+ 집은 길찾기)
    const card: Parameters<Ctx['pick']>[0] = pick.href && !pick.detail ? { ...pick, detail: (body) => {
      body.innerHTML = pin.acts([{ label: pick.linkLabel ?? '자세히 보기', icon: 'chevron-right', pri: true, href: pick.href! }, ...(key.startsWith('h:') ? [pin.wayAct(pick.title, ll[0], ll[1])] : [])]);
    } } : pick;
    m.on('click', () => ctx.pick(card));
    m.on('mouseover', () => ctx.hovered(key)); m.on('mouseout', () => ctx.hovered(null));
    const label = () => { const el = m.getElement(); el?.setAttribute('role', 'button'); el?.setAttribute('aria-label', aria); };
    m.on('add', label);
    m.addTo(marks); label();
    byKey.set(key, m);
    pts.push(ll);
  };

  const cand = readCand(), homes = readHomes();
  const idx = cand.length ? await loadMyIndex() : {};
  // 담은 동네: 경계(옅게) + 콕 핀 + 이름표
  const files = new Map<string, Promise<GeoJSON.FeatureCollection | null>>();
  const fc = (f: string) => { if (!files.has(f)) files.set(f, fetch(dv(`/geo/area/emd/${encodeURIComponent(f)}.json`)).then((r) => (r.ok ? r.json() : null)).catch(() => null)); return files.get(f)!; };
  await Promise.all(cand.map(async (c) => {
    const d = idx[c]; if (!d) return;
    const [lat, lng, name, line, href, sg, file] = d;
    const g = await fc(file);
    const feat = g?.features.find((f) => (f.properties as { k?: string } | null)?.k === name);
    if (feat) L.geoJSON(feat, { interactive: false, style: { color: KK, weight: 2, opacity: 0.7, fillColor: KK, fillOpacity: 0.1 } }).addTo(area);
    add(`d:${c}`, [lat, lng], repPin('star', name),
      `담은 동네 ${name}${line ? `, ${line}` : ''}${href ? '. 동네 화면 보기' : ''}`, '', [0, 0],
      { key: `d:${c}`, title: name, sub: `${sg}${line ? ` · ${line}` : ''}`, href, linkLabel: '동네 화면 보기' });
  }));
  // 담은 집: 건물 자리(자료에 좌표가 없으면 지도엔 안 올리고 목록에만)
  if (homes.length) {
    const { loadBld } = await import('../rent-bld.ts');
    await Promise.all(homes.map(async (h) => {
      const f = await loadBld(h.src || '/geo/rent-b/', h.file).catch(() => null);
      const b = f?.list.find((x) => x.id === h.id);
      if (!b?.lat || !b.lng) return;
      const nm = h.name || '이름 없는 건물';
      add(`h:${h.id}`, [b.lat, b.lng], repPin('bld', nm),
        `담은 집 ${nm}, ${h.dong}. 건물 이력 보기`, 'is-home', [0, 0],
        { key: `h:${h.id}`, title: nm, sub: h.dong, href: `${h.path}#bld=${encodeURIComponent(h.id)}`, linkLabel: '건물 이력 보기' });
    }));
  }
  if (ac.signal.aborted) return { focus() {}, hover() {}, resize() {}, destroy() {} };

  // 담은 것이 모두 보이게. 하나뿐이면 동네가 보이는 단계로, 없으면 수도권 가운데
  const fit = () => {
    if (!pts.length) { map.setView([37.53, 126.98], 11, { animate: false }); return; }
    if (pts.length === 1) { map.setView(pts[0], 14, { animate: false }); return; }
    // 폰은 위 검색 칸·아래 버튼과 이름표(오른쪽으로 펼쳐짐) 자리를 비운다
    map.fitBounds(L.latLngBounds(pts), LG.matches ? { paddingTopLeft: [80, 90], paddingBottomRight: [200, 90], maxZoom: 14, animate: false } : { paddingTopLeft: [30, 110], paddingBottomRight: [130, 150], maxZoom: 14, animate: false });
  };
  fit();

  // 이름표 겹침: 담은 동네 이름표 먼저, 담은 집 이름표는 그다음. 겹치는 이름표는 글자만 숨기고 표시(핀·네모)는 남긴다.
  // 멀리서(13 미만)는 담은 집 이름을 빼고 네모만 작게
  const tidy = () => {
    const c = map.getContainer();
    const cr = c.getBoundingClientRect();
    const boxes: { l: number; t: number; r: number; b: number }[] = [];
    const hit = (r: DOMRect) => boxes.some((p) => r.left < p.r && r.right > p.l && r.top < p.b && r.bottom > p.t);
    const far = map.getZoom() < 13;
    // 담은 동네 먼저('d:' < 'h:'). 겹치는 핀은 숨기고(목록에는 그대로), 멀리서(13 미만)는 담은 집을 뺀다
    for (const [k, el] of [...byKey.keys()].sort().map((k) => [k, elOf(k)] as const)) {
      const lb = el?.querySelector<HTMLElement>('.rp'); if (!lb) continue;
      lb.style.visibility = '';
      if (far && k.startsWith('h:')) { lb.style.visibility = 'hidden'; continue; }
      const r = lb.getBoundingClientRect();
      if (!r.width) continue;
      if (hit(r) || r.right > cr.right - 4 || r.left < cr.left + 4) { lb.style.visibility = 'hidden'; continue; }
      boxes.push({ l: r.left - 4, t: r.top - 2, r: r.right + 4, b: r.bottom + 2 });
    }
  };
  map.on('zoomend moveend resize', tidy);
  requestAnimationFrame(tidy);

  let me: Leaflet.Marker | null = null;
  ready = true;
  return {
    focus(_f: Focus) {},
    hover(key) { byKey.forEach((_, k) => elOf(k)?.querySelector('.rp')?.classList.toggle('is-sel', k === key)); },
    resize() { map.invalidateSize(); tidy(); },
    reveal() { fit(); tidy(); },
    me(pt) { me?.remove(); me = L.marker([pt.lat, pt.lng], { icon: meIcon(L), keyboard: false, interactive: false, zIndexOffset: 4000 }).addTo(map); map.flyTo([pt.lat, pt.lng], 14, { animate: !reduced() }); },
    destroy() { ac.abort(); map.off('zoomend moveend resize', tidy); releaseMap(map); /* 지우기 전에 옛 핀 그림부터(apply.ts와 같음) */ area.clearLayers(); marks.clearLayers(); },
  };
}
