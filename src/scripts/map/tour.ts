// 지도 위 '둘러보기 핀'(2026-12-01 사용자 '지도로 보여 줄 수 있으면 지도로, 읽는 것보다 눈이 빠르니').
// 동 페이지 '걸어서 둘러보기'(시장·공원·볼거리·축제 + 걸어서 약 N분)와 첫 화면 '이번 달 축제'가 같이 쓴다.
// 켜면 html[data-tour="1"]: 가격 카드는 숨기고(CSS), 지도를 움직여도 다른 동 화면으로 따라가지 않는다(rent.ts sync).
// 핀은 버튼이라 키보드·화면 읽기로도 누를 수 있고, 누르면 카드(이름·종류·N분)가 뜬다. 길찾기·홈페이지는 카드 안 작은 링크(2026-12-03). 바깥 요청 없음(자료는 페이지에 실려 옴).
import { dv } from '../dv.ts';
import type Leaflet from 'leaflet';
import { esc, LG, reduced, repPin } from './base.ts';
import * as pin from './pin-card.ts';
import { FEST_IC } from '../../../scripts/lib/tour.ts';
import { SHOP_IC } from '../../../scripts/lib/shops.ts';
export { FEST_IC };

/** ic: 아이콘 이름(없으면 k). 축제는 종류별(FEST_IC) */
/** kind: 종류 이름(카드 둘째 줄, 없으면 k로) · d: 카드에 더 쓸 한 줄(닫는 시각 등) · noName: 종류만 알면 되는 핀(이름 숨김, 화면 읽기엔 남김) */
export type TourPt = { n: string; k: 'market' | 'park' | 'sight' | 'fest' | 'water' | 'shop'; lat: number; lng: number; t: string; href: string; ext?: boolean; ic?: string; kind?: string; d?: string; noName?: boolean;
  /** any: 자리가 없는 구 단위 소식('○○구 어디서나') → 점선 이름표(가짜 핀이 아님을 모양으로, 설계도 0-2) */
  any?: boolean };
const KIND: Record<TourPt['k'], string> = { market: '시장', park: '공원', sight: '볼거리', fest: '축제', water: '물길', shop: '가게' };
/** lines: 함께 그릴 천 물길(동 가까운 부분만) */
/** circle: 걸어서 10분 원(2026-12-03) · dots: 지금 닫힌 곳(이름 없이 회색 점) · polys: 공원 경계(옅은 초록) · home: 원 가운데 '여기' 핀 글자 */
export type TourView = { pts: TourPt[]; center?: [number, number]; label: string; lines?: [number, number][][]; maxZoom?: number;
  circle?: { c: [number, number]; r: number; t: string }; dots?: [number, number][]; polys?: [number, number][][]; home?: string; fit?: 'circle';
  /** homeAt: 원 없이 '여기' 글자를 놓을 자리 · dash: 선을 점선으로(길이 아니라 방향만, 하루 카드 2026-12-04) */
  homeAt?: [number, number]; dash?: boolean;
  /** area: 점선으로 두를 시·군·구 경계(`sido__slug`, /geo/area/sgg.json). 구 단위 소식이 '이 구 어디서나'임을 보여 준다 */
  area?: string };
let sggP: Promise<{ features: { properties: { f?: string } }[] } | null> | null = null;

let cur: TourView | null = null;
// 걸어서 10분 원의 약국·병원 아이콘(2026-12-03)
const EXTRA_IC: Record<string, string> = {
  pill: '<path d="m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7Z"/><path d="m8.5 8.5 7 7"/>',
  clinic: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M12 8v8M8 12h8"/>',
  // 하루 카드 지도(2026-12-04): 출퇴근 곳·막차 역·응급실
  work: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><path d="M3 13h18"/>',
  train: '<rect x="5" y="3" width="14" height="14" rx="3"/><path d="M5 11h14"/><circle cx="9" cy="14" r=".8"/><circle cx="15" cy="14" r=".8"/><path d="m8 21 2-4M16 21l-2-4"/>',
  er: '<path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9"/>',
  // 아이 층(2026-12-07 합친 동네 지도 5단계): 학교·유치원(지붕 있는 집 + 문), 어린이집(유모차)
  school: '<path d="M3 10 12 4l9 6"/><path d="M5 9v11h14V9"/><path d="M10 20v-5h4v5"/>',
  baby: '<path d="M4 6h2l2 9h9l2-6H9"/><circle cx="9.5" cy="19" r="1.5"/><circle cx="16.5" cy="19" r="1.5"/>',
  // 소식 층(6단계): 새 계약·구 단위 소식
  news: '<path d="M6 3h9l4 4v14H6Z"/><path d="M14 3v5h5"/><path d="M9 13h7M9 17h5"/>',
};
export const tourNow = () => cur;
/** 둘러보기 핀 켜기(null이면 끄기). 지도가 아직 없으면 붙을 때 그린다 */
export function setTour(v: TourView | null) {
  cur = v && (v.pts.length || v.circle || v.lines?.length) ? v : null;
  const h = document.documentElement;
  if (cur) h.dataset.tour = '1'; else delete h.dataset.tour;
  document.dispatchEvent(new CustomEvent('map:tour'));
}
// 다른 화면으로 가면 끈다(그 화면이 원하면 onPage에서 다시 켠다. 이 듣기는 먼저 붙어서 먼저 돈다)
document.addEventListener('dnkk:swap', () => { if (cur) setTour(null); });

export const TOUR_IC: Record<string, string> = {
  market: '<path d="M4 10v9a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-9"/><path d="M3 10l2-6h14l2 6Z"/><path d="M10 20v-5h4v5"/>',
  park: '<path d="M12 21v-6"/><path d="M8 15h8a4 4 0 0 0 1.3-7.8A5 5 0 0 0 7.6 6 4.6 4.6 0 0 0 8 15Z"/>',
  sight: '<path d="M3 20h18M5 20V11M19 20V11M9 20v-6h6v6"/><path d="M3 11l9-6 9 6Z"/>',
  fest: FEST_IC.fest,
  water: '<path d="M3 9c2 0 2-2 4.5-2S10 9 12 9s2.5-2 4.5-2S19 9 21 9"/><path d="M3 15c2 0 2-2 4.5-2s2.5 2 4.5 2 2.5-2 4.5-2 2.5 2 4.5 2"/><path d="M6 20h12"/>',
};

/** rent.ts가 부른다: 지도·L을 받아 둘러보기 핀 층을 붙이고, 지우는 함수를 돌려준다 */
export function mountTour(L: typeof import('leaflet'), map: Leaflet.Map, signal: AbortSignal) {
  const group = L.layerGroup().addTo(map);
  let shown: TourView | null = null;
  const place = () => {
    // 겹치면 앞(가까운 것·이른 날짜)부터 남기고, 가려진 수는 남은 핀에 '+N'(확대하면 나뉜다)
    const kept: { b: DOMRect; el: HTMLElement; n: number }[] = [];
    const box = map.getContainer().getBoundingClientRect();
    group.eachLayer((l) => {
      const el = (l as Leaflet.Marker).getElement?.()?.firstElementChild as HTMLElement | null; // 구 경계(geoJSON 묶음)는 getElement가 없다
      if (!el || !el.classList.contains('tp')) return; // 원 이름표·'가운데' 글자는 겹침 셈에서 뺀다(핀을 가리던 문제, 폰)
      el.style.visibility = '';
      // 오른쪽 끝에 걸리면 이름표를 핀 왼쪽으로 뒤집는다(잘리지 않게)
      el.classList.remove('tp-l');
      if (el.getBoundingClientRect().right > box.right - 8) el.classList.add('tp-l');
      const b = el.getBoundingClientRect();
      const hit = kept.find((p) => b.left < p.b.right + 2 && b.right > p.b.left - 2 && b.top < p.b.bottom + 2 && b.bottom > p.b.top - 2);
      if (hit) { el.style.visibility = 'hidden'; hit.n++; } else kept.push({ b, el, n: 0 });
    });
    for (const k of kept) { const s = k.el.querySelector<HTMLElement>('.tp-n'); if (s) { s.hidden = !k.n; s.textContent = `+${k.n}`; } }
  };
  const draw = () => {
    const v = tourNow();
    if (v === shown) return;
    shown = v;
    group.clearLayers();
    map.closePopup();
    if (!v) return;
    // 천 물길: 핀 아래 부드러운 띠(유칼립투스 옅게). 누를 수 없음
    if (v.area) { // 구 경계 점선(칠하지 않음, 누를 수 없음). 받는 동안 다른 층으로 바뀌었으면 그리지 않는다
      sggP ??= fetch(dv('/geo/area/sgg.json')).then((r) => (r.ok ? r.json() : null)).catch(() => null);
      void sggP.then((g) => { const f = g?.features.find((x) => x.properties.f === v.area); if (f && tourNow() === v) L.geoJSON(f as never, { interactive: false, style: { className: 'tp-area', color: '#3B7366', weight: 2, opacity: 0.9, dashArray: '2 7', lineCap: 'round', fill: false } }).addTo(group).bringToBack(); });
    }
    for (const pg of v.polys ?? []) L.polygon(pg, { className: 'tp-park', interactive: false, color: '#7FA36B', weight: 1.5, opacity: 0.8, fillColor: '#9BC28A', fillOpacity: 0.22 }).addTo(group);
    if (v.circle) {
      L.circle(v.circle.c, { radius: v.circle.r, className: 'tp-ring', interactive: false, color: '#3B7366', weight: 2, dashArray: '6 6', fillColor: '#3B7366', fillOpacity: 0.06 }).addTo(group);
      L.marker([v.circle.c[0] + v.circle.r / 111_320, v.circle.c[1]], { interactive: false, keyboard: false, zIndexOffset: 1000, icon: L.divIcon({ className: 'tp-wrap', iconSize: [0, 0], html: `<span class="tp-rt">${esc(v.circle.t)}</span>` }) }).addTo(group);
    }
    for (const d of v.dots ?? []) L.circleMarker(d, { radius: 4.5, interactive: false, stroke: false, fillColor: '#9AA3AD', fillOpacity: 0.9 }).addTo(group);
    const hAt = v.circle?.c ?? v.homeAt;
    if (v.home && hAt) L.marker(hAt, { interactive: false, keyboard: false, zIndexOffset: 1000, icon: L.divIcon({ className: 'rp-wrap', iconSize: [0, 0], html: repPin('home', v.home) }) /* 대표 핀(도장 핀) */ }).addTo(group);
    for (const ln of v.lines ?? []) L.polyline(ln, v.dash ? { className: 'tp-line tp-dash', interactive: false, color: '#3B7366', weight: 3, opacity: 0.9, dashArray: '1 8', lineCap: 'round' } : { className: 'tp-line', interactive: false, color: '#5E9C8F', weight: 6, opacity: 0.55, lineCap: 'round', lineJoin: 'round' }).addTo(group);
    v.pts.forEach((p, i) => {
      // 핀을 누르면 바로 바깥(카카오맵)으로 나가지 않고 우리 카드부터(2026-12-03 사용자). 길찾기는 카드 안 작은 링크
      const kind = p.kind ?? KIND[p.k];
      const html = `<button type="button" class="tp tp-${p.k}${p.noName ? ' tp-nn' : ''}${p.any ? ' tp-any' : ''}" aria-haspopup="dialog" aria-label="${esc(`${p.n}, ${kind}, ${p.t}`)}"><i aria-hidden="true"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${(p.k === 'shop' ? (SHOP_IC as Record<string, string>)[p.ic ?? ''] ?? EXTRA_IC[p.ic ?? ''] : FEST_IC[p.ic ?? '']) ?? TOUR_IC[p.k]}</svg></i><span class="tp-x"><b>${esc(p.n)}</b><em>${esc(p.t)}</em></span><s class="tp-n" hidden></s></button>`;
      const m = L.marker([p.lat, p.lng], { interactive: false, keyboard: false, zIndexOffset: 3000 - i, icon: L.divIcon({ className: 'tp-wrap tp-new', iconSize: [0, 0], html }) }).addTo(group);
      const el = m.getElement();
      if (el) { L.DomEvent.disableClickPropagation(el); el.querySelector('button')?.addEventListener('click', () => card(p, kind, el.querySelector('button')!)); }
    });
    const ll = v.fit === 'circle' && v.circle ? [] : v.pts.map((p) => L.latLng(p.lat, p.lng));
    if (v.center) ll.push(L.latLng(v.center[0], v.center[1]));
    if (v.circle) { const dy = v.circle.r / 111_320, dx = dy / Math.cos((v.circle.c[0] * Math.PI) / 180); ll.push(L.latLng(v.circle.c[0] - dy, v.circle.c[1] - dx), L.latLng(v.circle.c[0] + dy, v.circle.c[1] + dx)); }
    for (const ln of v.fit || v.pts.length ? [] : v.lines ?? []) for (const q of ln) ll.push(L.latLng(q[0], q[1]));
    if (!ll.length) { requestAnimationFrame(place); return; }
    // 지도 칸은 시트 위까지라 시트 높이는 빼지 않는다. 폰 위는 검색칸 자리, 오른쪽은 이름표가 뻗는 자리
    map.invalidateSize();
    map.fitBounds(L.latLngBounds(ll), { paddingTopLeft: [v.home ? 56 : 24, LG.matches ? 84 : 132] /* '○○동 가운데' 도장 핀이 화면 왼쪽 끝에 걸려 잘렸다(2026-12-07 사용자 폰 캡처) */, paddingBottomRight: [Math.min(210, map.getSize().x * 0.45), 24], maxZoom: v.maxZoom ?? 16, animate: !reduced() });
    requestAnimationFrame(place);
  };
  // 핀 카드: 약국·주차장 카드와 같은 틀(2026-12-04 핀·카드 통일): 큰 이름 · 종류·걸어서 N분 · 더 쓸 한 줄 + 버튼 줄(.pd-act)
  const card = (p: TourPt, kind: string, from: HTMLElement) => {
    const act = p.k === 'fest' ? { label: '홈페이지', icon: 'external-link' } : p.ext ? { label: '길찾기', icon: 'direction-sign' } : { label: '자세히 보기', icon: 'chevron-right' };
    const html = `<div class="tpc" role="dialog" aria-label="${esc(p.n)}"><b class="tpc-n">${esc(p.n)}</b><span class="tpc-k">${esc([kind, p.t].filter(Boolean).join(' · '))}</span>${p.d ? `<span class="tpc-d">${esc(p.d)}</span>` : ''}`
      + pin.acts([{ ...act, href: p.href, ext: !!p.ext, pri: true } as pin.Act]) + '</div>';
    const pop = L.popup({ className: 'tp-pop', offset: [14, -54], maxWidth: 260, minWidth: 150, autoPanPaddingTopLeft: [16, LG.matches ? 96 : 140], autoPanPaddingBottomRight: [16, 16] }).setLatLng([p.lat, p.lng]).setContent(html).openOn(map);
    const pe = pop.getElement();
    pe?.querySelector<HTMLElement>('.pd-act a')?.focus({ preventScroll: true });
    pe?.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); map.closePopup(pop); from.focus({ preventScroll: true }); } });
    pop.once('remove', () => { if (document.activeElement === document.body || !document.activeElement) from.focus({ preventScroll: true }); });
  };
  map.on('zoomend moveend', () => requestAnimationFrame(place));
  // 동 화면 목록(생활 가게·둘러보기·밤 진료)도 바로 카카오맵으로 나가지 않고 지도에서 그 자리 + 같은 핀 카드(2026-12-03 사용자 '누르면 바로 카카오맵으로 가는데').
  // data-pc 줄만. 2026-12-07 전체 점검: 줄은 버튼(data-href = 카드 안 바깥 링크)이라 화면 읽기 안내와 실제가 같다. 옛 링크 꼴(a[data-pc])이면 Ctrl·⌘·Shift 누르기는 브라우저 그대로
  const KIND: Record<string, string> = { pill: '약국', clinic: '병원', market: '시장', park: '공원', sight: '볼거리', fest: '축제', water: '천' };
  document.addEventListener('click', (e) => {
    const r = (e.target as Element).closest<HTMLElement>('[data-pc]');
    if (!r) return;
    if (r.tagName === 'A' && (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey)) return;
    let c: { n: string; t: string; lat: number; lng: number; k?: TourPt['k']; ic?: string };
    try { c = JSON.parse(r.dataset.pc!); } catch { return; }
    if (!Number.isFinite(c.lat) || !Number.isFinite(c.lng)) return;
    e.preventDefault();
    const [kind, rest] = c.t.includes(' · ') ? [c.t.slice(0, c.t.indexOf(' · ')), c.t.slice(c.t.indexOf(' · ') + 3)] : [KIND[c.ic ?? ''] ?? KIND[c.k ?? ''] ?? '', c.t];
    document.dispatchEvent(new CustomEvent('sheet:to', { detail: 'peek' }));
    map.setView([c.lat, c.lng], Math.max(map.getZoom(), 16), { animate: false });
    const href = r.dataset.href ?? r.getAttribute('href') ?? '';
    card({ n: c.n, t: rest, lat: c.lat, lng: c.lng, k: c.k ?? 'shop', href, ext: /^https?:/.test(href) } as TourPt, kind || '장소', r);
  }, { signal });
  // 걸어서 10분 원 자리 옮기기(2026-12-03): html[data-spot="1"]일 때 지도를 누른 자리를 알린다(dong-near.ts). 좌표는 이 기기 밖으로 나가지 않는다
  map.on('click', (e: Leaflet.LeafletMouseEvent) => { if (document.documentElement.dataset.spot === '1') document.dispatchEvent(new CustomEvent('map:spot', { detail: [e.latlng.lat, e.latlng.lng] })); });
  document.addEventListener('map:tour', draw, { signal });
  draw();
  return () => group.remove();
}
