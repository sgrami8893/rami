// 새 지도 v2 바탕(2026-11-26 사용자 '지도도 예전 것 고려 없이 가장 편하게').
// - Leaflet(BSD-2)을 우리 번들에서 늦게 불러온다. 배경지도 타일은 브라우저가 브이월드에서 직접 받는다(우리 쪽 저장·캐시·프록시 없음, 약관 19조 6항. 방문자 브라우저 기본 캐시만).
// - PC 휠로 바로 확대(클릭·Ctrl 없이). 확대·축소 버튼은 오른쪽 아래 하나. 축척·단계 막대 없음.
// - 수도권 밖으로 멀리 끌려가지 않게 범위를 묶는다(타일 요청 수도 줄어듦).
import 'leaflet/dist/leaflet.css';
import type * as Leaflet from 'leaflet';
import { toast } from '../ui/toast.ts';
import glCss from 'maplibre-gl/dist/maplibre-gl.css?url'; // 예비 지도 쓸 때만 <link>로 붙인다
import { arm, mountMotion, popNow, stopPop } from './motion.ts';
import { holdFromMe, releaseByUser } from '../geo-hold.ts';

export type Cfg = { url: string; attribution: string; maxZoom: number };
// 동쪽을 넉넉히(129.6): 넓은 PC 화면에서 지도 범위 제한 때문에 수도권이 오른쪽으로 밀리던 문제(2026-11-27)
export const AREA: [[number, number], [number, number]] = [[36.6, 124.5], [38.5, 129.6]];
export type { Leaflet };

// 예비 배경지도: OpenFreeMap(https://openfreemap.org, 무료·상업 이용 가능·키·한도 없음, 자료는 OpenStreetMap ODbL). 출처 표기는 OpenFreeMap이 요구하는 글 그대로
const BACKUP = { style: 'https://tiles.openfreemap.org/styles/positron',
  attribution: '<a href="https://openfreemap.org" target="_blank" rel="noopener noreferrer">OpenFreeMap</a> <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener noreferrer">© OpenMapTiles</a> Data from <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>' };
// 한글은 지도 글꼴 파일에 없어 기기 글꼴로 그린다(MapLibre localIdeographFontFamily). 이름은 한국어 이름 먼저
const KO_FONT = "'Pretendard Variable', 'Pretendard', 'Apple SD Gothic Neo', 'Malgun Gothic', 'Noto Sans KR', sans-serif";
type GlStyle = { layers?: { type?: string; layout?: Record<string, unknown> }[] };
const koStyle = (st: GlStyle) => {
  for (const l of st.layers ?? []) if (l.type === 'symbol' && l.layout?.['text-field']) l.layout['text-field'] = ['coalesce', ['get', 'name:ko'], ['get', 'name'], ['get', 'name_en']];
  return st;
};

// 배경지도 빨리 채우기(2026-11-30 사용자 '타일 캐시 넣자'). 우리 서버에 저장하지 않는다: 브이월드에서 직접 받고, 다시 볼 때는
// 방문자 브라우저가 이미 받은 그림을 쓴다(주소를 늘 같게 두어 브라우저 기본 캐시가 깨지지 않게, 서비스워커·저장소 안 씀).
// - keepBuffer 8: 지나간 칸을 화면 8칸 거리까지 지우지 않고 들고 있어 되돌아오면 바로 보인다
// - 끄는 중에도 받기(updateWhenIdle false, 150ms 간격): 손가락을 떼기 전부터 가장자리가 채워진다
// - 화면 밖 가장자리 미리 받기는 시험해 보고 뺐다(2026-11-30 측정: 요청 1.5~2배인데 채워지는 속도 차이 없음, 브이월드 키 한도)
// 전월세·주차장 지도가 이 한 곳을 같이 쓴다(사이트 일관성)
const TILE_OPTS = (cfg: Cfg, area: Leaflet.LatLngBounds): Leaflet.TileLayerOptions => ({ attribution: cfg.attribution, maxZoom: cfg.maxZoom, minZoom: 8, bounds: area.pad(0.05),
  keepBuffer: 8, updateWhenZooming: false, updateWhenIdle: false, updateInterval: 150 });

// 메뉴를 바꿔도 지도는 하나(2026-12-01 사용자 '메뉴 전환할 때 무조건 깜빡여야 하나'): 지도 칸(.map-canvas)을 soft-nav가 새 화면으로 옮겨 오면
// 그 칸에 붙은 Leaflet 지도·배경 타일·확대 버튼을 그대로 다시 쓴다. 각 지도(전월세·핀·둘러보기)는 자기 층과 자기가 단 이벤트만 떼고(releaseMap) 새로 올린다.
type Kept = { L: typeof import('leaflet'); map: Leaflet.Map; tiles: Leaflet.Layer; track: [string, Leaflet.LeafletEventHandlerFn, unknown][] };
const keptOf = (el: HTMLElement) => (el as unknown as { __kk?: Kept }).__kk;
/** 지도 한 종류가 내려갈 때: 그 종류가 붙인 층·이벤트·표시만 떼고 지도와 배경 타일은 남긴다(다시 쓰지 않는 칸이면 지도를 없앤다) */
export function releaseMap(map: Leaflet.Map) {
  const c = map.getContainer(), k = keptOf(c);
  if (!k) { map.remove(); return; }
  map.stop();
  const again = holdPins(map, true); // 다음 종류의 핀이 다 그려질 때까지 옛 핀 그림을 남겨 둔다(지우기 전에 베껴 두고, 다 뗀 뒤 얹는다)
  for (const [t, fn, cx] of k.track.splice(0)) map.off(t, fn, cx as object);
  map.eachLayer((l) => { if (l !== k.tiles) map.removeLayer(l); });
  again?.();
  c.classList.remove('kk-keep', 'pk-far');
}
// 핀 붙들기(2026-12-07 사용자 '레이어들 깜빡거리는 현상', '핀 눌렀을 때도 엄청 깜빡거려'): 층·지역을 바꾸면 핀을 전부 지우고 자료를 받은 뒤 다시 그려
// 그 사이 0.3~0.8초 지도가 비었다. → 바꾸기 직전 보이던 핀을 그림으로 베껴 얹어 두고(누를 수 없는 그림), 새 핀이 다 그려지면 부드럽게 맞바꾼다.
// 확대·축소가 끼면(값 핀을 눌러 다음 단계로) 옛 핀 그림은 움직이는 동안 옅어지며 사라지고, 새 핀은 멈춘 뒤 옅게 떠오른다. 그림은 Leaflet 마커라 지도와 같이 움직인다.
type Hold = { end: () => void; more: () => void; cut: (ms: number) => void };
const holdOf = (c: HTMLElement) => (c as unknown as { __hold?: Hold | null });
/** later = true면 베끼기만 하고, 돌려준 함수를 부를 때 얹는다(releaseMap이 층을 다 뗀 뒤 얹으려고) */
export function holdPins(map: Leaflet.Map, later = false): (() => void) | null {
  const c = map.getContainer(), L = (window as unknown as { L?: typeof import('leaflet') }).L, pane = map.getPane('markerPane');
  if (!L || !pane || !c.isConnected) return null;
  const cur = holdOf(c).__hold;
  if (cur) { cur.more(); return null; } // 이미 붙들고 있으면 그대로 더 기다린다(연달아 바꿀 때 옛 그림 위에 또 베끼지 않는다)
  const cr = c.getBoundingClientRect();
  const shots: { ll: Leaflet.LatLng; el: HTMLElement; z: number }[] = [];
  for (const el of [...pane.children] as HTMLElement[]) {
    const r = (el.firstElementChild ?? el).getBoundingClientRect();
    if (!r.width || r.right < cr.left || r.left > cr.right || r.bottom < cr.top || r.top > cr.bottom) continue;
    const cs = getComputedStyle(el); if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity < 0.05) continue;
    const pos = L.DomUtil.getPosition(el); if (!pos) continue;
    const g = el.cloneNode(true) as HTMLElement;
    g.removeAttribute('tabindex'); g.removeAttribute('role'); g.removeAttribute('title'); g.removeAttribute('id');
    for (const k of g.querySelectorAll('[id],[tabindex]')) { k.removeAttribute('id'); k.removeAttribute('tabindex'); }
    g.classList.remove('leaflet-interactive');
    shots.push({ ll: map.layerPointToLatLng(pos), el: g, z: (+el.style.zIndex || 0) - Math.round(pos.y) });
    if (shots.length >= 600) break;
  }
  if (!shots.length) return null;
  const put = () => {
    if (!c.isConnected || holdOf(c).__hold) return;
    const gp = map.getPane('kkGhost') ?? map.createPane('kkGhost');
    gp.classList.add('kk-ghost'); gp.setAttribute('aria-hidden', 'true'); gp.style.zIndex = '600'; gp.style.transition = ''; gp.style.opacity = '';
    const Shot = L.Icon.extend({ createIcon(this: { options: { el: HTMLElement } }) { return this.options.el; }, createShadow() { return null; } }) as unknown as new (o: { el: HTMLElement }) => Leaflet.Icon;
    const grp = L.layerGroup(shots.map((s) => L.marker(s.ll, { icon: new Shot({ el: s.el }), interactive: false, keyboard: false, pane: 'kkGhost', zIndexOffset: s.z }))).addTo(map);
    const still = reduced();
    pane.style.transition = ''; pane.style.opacity = '0';
    const z0 = map.getZoom(), t0 = performance.now();
    let muts = 0, lastMut = t0, lastMove = t0, key = '', faded = false, done = false, wait = 1200, hardAt = 0;
    const mo = new MutationObserver(() => { muts++; lastMut = performance.now(); }); mo.observe(pane, { childList: true });
    const end = () => {
      if (done) return; done = true; clearInterval(iv); mo.disconnect(); holdOf(c).__hold = null;
      const off = () => { grp.remove(); gp.style.transition = ''; gp.style.opacity = ''; };
      pane.style.transition = ''; pane.style.opacity = '';
      if (still || !c.isConnected) { off(); return; }
      // 맞바꾸기: 자리·모양이 그대로인 핀은 가만히 두고(옛 그림만 바로 치움), 없어진 핀은 살짝 작아지며 사라지고, 새로 생긴 핀만 가운데부터 차례로 톡 나타난다
      const fresh = [...pane.children] as HTMLElement[];
      for (const el of fresh) stopPop(el);
      const keyOf = (el: HTMLElement) => { const k = (el.firstElementChild ?? el) as HTMLElement, r = k.getBoundingClientRect(); return `${Math.round(r.left / 3)},${Math.round(r.top / 3)}|${k.className}|${el.textContent}`; };
      const old = new Map<string, HTMLElement>();
      for (const s of shots) old.set(keyOf(s.el), s.el);
      const born: HTMLElement[] = [];
      for (const el of fresh) { const g = old.get(keyOf(el)); if (g) { old.delete(keyOf(el)); g.remove(); } else born.push(el); }
      // 확대·축소가 끼었으면 옛 핀과 새 핀 자리가 달라 겹쳐 보인다(2026-12-07 잼: 흐린 '관악구' 위에 '신림동'이 0.25초 두 겹) → 옛 그림은 바로(0.08초) 치운다
      if (faded) { gp.style.transition = 'opacity .08s linear'; gp.style.opacity = '0'; } else for (const g of old.values()) g.classList.add('kk-bye');
      popNow(map, born);
      (c as unknown as { __holdEnd?: number }).__holdEnd = performance.now();
      setTimeout(off, faded ? 100 : 240);
    };
    const iv = setInterval(() => {
      const now = performance.now();
      if (!c.isConnected) { end(); return; }
      const ce = map.getCenter(), z = map.getZoom(), k2 = `${z.toFixed(3)}:${ce.lat.toFixed(5)}:${ce.lng.toFixed(5)}`;
      if (key && k2 !== key) lastMove = now; key = k2;
      // 단계가 바뀔 만큼 확대·축소되면 옛 핀 그림은 움직이는 동안 사라진다
      if (!faded && Math.abs(z - z0) > 0.3) { faded = true; if (!still) gp.style.transition = 'opacity .3s ease-out'; gp.style.opacity = '.45'; }
      const calm = now - lastMove > 140 && now - lastMut > 110;
      // cut(ms): 다음 화면이 옛 핀을 쓰지 않으면(동네 찾기) 지도가 움직이는 중이어도 ms 뒤 치운다. 안 그러면 축소하는 1.7초 내내 옛 핀이 서울 위에 덩어리로 뭉쳐 있었다(2026-12-07 집 PC 점검, #453 탭)
      if (hardAt && now > hardAt) end();
      else if (calm && ((muts > 0 && pane.childElementCount > 0) || now - Math.max(t0, lastMove) > wait)) end();
      else if (now - t0 > 5000) end();
    }, 40);
    holdOf(c).__hold = { end, more: () => { lastMut = performance.now(); wait = 1200 + (performance.now() - t0); }, cut: (ms) => { wait = Math.min(wait, ms); hardAt = performance.now() + ms; faded = true; } };
  };
  if (later) return put;
  put(); return null;
}
/** 지금 핀을 붙들고 있거나 방금(ms 안에) 맞바꿨나: 같은 움직임에 두 번 붙들면 새 핀이 떴다가 다시 흐려졌다 뜬다(2026-12-07 잼: 동 이름표 → 건물 단계) */
export function holdRecent(map: Leaflet.Map, ms: number) { const c = map.getContainer() as unknown as { __hold?: Hold | null; __holdEnd?: number }; return !!c.__hold || performance.now() - (c.__holdEnd ?? -1e9) < ms; }
/** 다음 화면이 핀 없이 시작하는 지도(동네 찾기)면 옛 핀 그림을 오래 붙들지 않는다(2026-12-07 잼: 집값 → 동네 찾기에서 집값 이름표가 1.4초 남았음) */
export function holdCut(map: Leaflet.Map, ms: number) { holdOf(map.getContainer()).__hold?.cut(ms); }
export async function createMap(canvas: HTMLElement) {
  const had = keptOf(canvas);
  if (had) { had.map.invalidateSize(); arm(had.map); return { L: had.L, map: had.map }; }
  const cfg = JSON.parse(canvas.dataset.cfg || '{}') as Cfg;
  const { default: L } = await import('leaflet');
  (window as unknown as { L: typeof L }).L = L; // markercluster 1.x는 전역 L에 붙는다
  // 캔버스 층(동 칠·경계선·생활 점)을 떼는 순간 이미 걸어 둔 다시 그리기가 돌면 Leaflet이 '_ctx.save' 오류를 낸다(2026-12-07 급한 사람 검사: 메뉴 연타·뒤로 연타). 뗀 뒤엔 그리지 않는다
  const CP = L.Canvas.prototype as unknown as { _redraw: () => void; _ctx?: unknown; _map?: unknown; __kkSafe?: 1 };
  // 키보드로 화면 밖 핀에 닿으면 Leaflet이 지도를 옮기고(autoPanOnFocus), 옮긴 뒤 이름표를 다시 그려 초점이 body로 빠졌다 → 다시 첫 핀부터 돌아 지도 아래 단추에 못 닿음(2026-12-08 접근성 검사, 동 화면 PC)
  (L.Marker.prototype.options as { autoPanOnFocus?: boolean }).autoPanOnFocus = false;
  if (!CP.__kkSafe) { CP.__kkSafe = 1; const r0 = CP._redraw; CP._redraw = function (this: typeof CP) { if (!this._ctx || !this._map) return; r0.call(this); }; }
  const area = L.latLngBounds(AREA);
  const map = L.map(canvas, { zoomControl: false, attributionControl: false, scrollWheelZoom: true, maxBounds: area, maxBoundsViscosity: 1,
    minZoom: 8, zoomSnap: 0.25, zoomDelta: 0.5, wheelPxPerZoomLevel: 100,
    // 가장 큰 확대도 지도에 직접 적는다: 네이버 바탕일 땐 Leaflet 타일 층이 없어 주차장 핀 묶음(markercluster)이 'Map has no maxZoom'으로 멈추고
    // 바탕 지도까지 하얗게 남았다(2026-12-02 실사이트 생활 지도)
    maxZoom: cfg.maxZoom || 19 });
  // 넓은 화면에서 최대로 줄이면 수도권 범위(AREA)보다 화면이 커져 타일 없는 빈 칸·회색 판이 보였다(2026-11-27 사용자)
  // → 범위가 화면을 늘 꽉 채우는 단계까지만 줄어들게 한다
  const fitMin = () => { const s = map.getSize(); if (!s.x || !s.y) return; const st = canvas.classList.contains('kk-nv') ? 1 : 4; const mz = Math.max(8, Math.ceil(map.getBoundsZoom(area, true) * st) / st);
    // 지금 줌이 새 최소보다 작으면 움직임 없이 먼저 맞춘다: setMinZoom이 줌을 '움직이며' 올리는 사이에 새 화면이 자기 자리(예: 첫 화면 줌 13)를 잡으면,
    // 그 움직임이 끝나며 줌을 도로 9로 돌려 이름표 없는 빈 지도가 됐다(2026-12-07 폰 동네 찾기 → 동네)
    if (map.getZoom() < mz) map.setView(map.getCenter(), mz, { animate: false });
    map.setMinZoom(mz); };
  fitMin(); map.on('resize', fitMin);
  // 핀에 키보드로 닿아 Enter·Space를 누르면 누른 것과 같게(2026-12-08 접근성 검사: 핀 카드가 Enter로 안 열렸다. KWCAG 2.1.1).
  // keydown에서 막아 Leaflet의 keypress Enter → click이 한 번 더 돌지 않게 한다
  canvas.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const t = e.target as HTMLElement | null;
    if (!t?.classList?.contains('leaflet-marker-icon') && !t?.classList?.contains('leaflet-interactive')) return;
    if (t.matches('input, button, a, select, textarea')) return;
    e.preventDefault(); t.click();
  });
  // 출처(2026-12-02 사용자): 오른쪽 아래 맨 끝에 작은 회색 글씨 '© 브이월드(국토교통부)' 한 줄(저작권정책 공공누리 1유형 '출처를 구체적으로'). 브이월드 답변 '표기 방식은 정해진 규정이 없어 지도 화면 우측 하단에
  // 브이월드라는 글씨가 있어도 됨'(약관 13조 9항). 확대 버튼보다 먼저 붙여 그 아래(맨 끝)에 놓인다. 'Leaflet' 글자는 /about/#licenses에 적어 두어 지도 위에선 뺀다(BSD-2)
  // 바탕 지도(네이버)가 다는 이벤트는 지도 종류가 바뀔 때 떼면 안 된다: 아래에서 map.on을 '기록해서 떼는' 것으로 바꾸기 전 원래 on을 잡아 둔다
  // (2026-12-02 실사이트: 네이버가 늦게 깔리며 단 따라가기 이벤트가 기록돼, 첫 화면→동 화면에서 releaseMap이 떼어 바탕이 멈춰 있었다)
  const onRaw = map.on.bind(map);
  L.control.attribution({ position: 'bottomright', prefix: false }).addTo(map);
  // 기록: 지도 위를 누르면 맨 위에서 받은 요소와 확대 단계(좌표는 남기지 않음). 점검·자동 테스트용으로 지도 객체도 전역에 둔다
  (window as unknown as { kkMap: typeof map }).kkMap = map;
  const { kk, tagOf } = await import('./log.ts');
  canvas.addEventListener('click', (e) => { const t = e.target as Element; kk('지도 누름', { 받은요소: tagOf(t), 알약: tagOf(t.closest('.leaflet-marker-icon')), 이름: t.closest('[aria-label]')?.getAttribute('aria-label') ?? '', 확대: map.getZoom() }); }, true);
  map.on('zoomend', () => kk('확대 단계', { 확대: map.getZoom() }));
  // 지도 도구(2026-12-02 사용자 B안 + 1안 '옅은 칠'): 흰 판·같은 그림자·둥근 모서리 14px, 아이콘은 콕 라인(회색, 방점만 유칼립투스), 켜진 칸은 옅은 유칼립투스 바탕.
  // - 오른쪽 아래 판 하나: [항공(폰만)] · [내 위치] · [+ −]. '내 위치'는 화면의 '내 주변' 기능을 그대로 부른다(위치는 누를 때만, 좌표는 기기 안에서만).
  // - PC 오른쪽 위: '지도 | 항공' 전환(그 아래에 전월세 지도의 '생활 편의' 판, life-overlay.ts).
  // 항공사진(2026-12-02 사용자 '항공사진 정도면 충분'): 브이월드 Satellite 사진 + Hybrid 이름 글자. 방문자 브라우저가 브이월드에서 직접 받는다(저장 없음). 고른 것은 이 탭에서만 기억
  const SV = (d: string, s = 20) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  const IC = {
    sky: '<path d="M12 3.8 3.5 8.6 12 13.4l8.5-4.8Z"/><path d="m3.5 13 8.5 4.8 8.5-4.8"/><circle class="kd" cx="12" cy="8.6" r="1.5"/>',
    map: '<path d="M3.5 19V7.2l5-2.2 7 2.6 5-2.1v11.8l-5 2.2-7-2.6Z"/><path d="M8.5 5v11.9M15.5 7.6v11.9"/>',
    loc: '<circle cx="12" cy="12" r="7"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3"/><circle class="kd" cx="12" cy="12" r="2.4"/>',
    plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>',
  };
  const btn = (parent: HTMLElement, cls: string, html: string, label: string) => {
    const b = L.DomUtil.create('button', cls, parent) as HTMLButtonElement; b.type = 'button'; b.innerHTML = html; b.title = label; b.setAttribute('aria-label', label); return b;
  };
  // 네이버 지도 바탕(2026-12-02 사용자): 키가 있으면 브이월드 타일은 처음에 붙이지 않는다(네이버가 안 될 때만 붙임). ?base=vworld|osm 이면 네이버를 건너뛴다(점검용)
  const nvKey = canvas.dataset.nv && !/[?&]base=(vworld|osm)\b/.test(location.search) ? canvas.dataset.nv : '';
  const vw = L.tileLayer(cfg.url, TILE_OPTS(cfg, area));
  if (!nvKey) vw.addTo(map);
  let nvSky: ((on: boolean) => void) | null = null; // 네이버가 바탕일 때 항공사진 전환
  let tiles: Leaflet.Layer = vw; // 예비 지도로 바뀌면 이 자리가 바뀐다
  const canSky = /\/Base\//.test(cfg.url);
  const skyBtns: HTMLButtonElement[] = [], mapBtns: HTMLButtonElement[] = [];
  let setSky = (_on: boolean, _say?: boolean) => {};
  if (canSky) {
    const satUrl = cfg.url.replace('/Base/', '/Satellite/').replace(/\.png$/, '.jpeg');
    const hyb = L.tileLayer(cfg.url.replace('/Base/', '/Hybrid/'), { ...TILE_OPTS(cfg, area), attribution: '' });
    setSky = (on, say = false) => {
      if (on && canvas.dataset.base === 'backup') { toast('브이월드가 지금 응답하지 않아 항공사진도 볼 수 없어요.', { key: 'sky-down' }); return; }
      if (nvSky) nvSky(on);
      else if (map.hasLayer(vw)) { vw.setUrl(on ? satUrl : cfg.url); if (on) hyb.addTo(map); else hyb.remove(); } // 네이버 준비 중이면 고른 것만 기억
      canvas.classList.toggle('kk-sky', on);
      for (const b of skyBtns) b.setAttribute('aria-pressed', String(on));
      for (const b of mapBtns) b.setAttribute('aria-pressed', String(!on));
      try { sessionStorage.setItem('kk-sky', on ? '1' : '0'); } catch { /* 기억 못 해도 그대로 */ }
      if (say) kk('항공사진', { 켬: on });
    };
    // PC 오른쪽 위 '지도 | 항공'
    const Seg = L.Control.extend({ onAdd() {
      const box = L.DomUtil.create('div', 'mv-seg'); box.setAttribute('role', 'group'); box.setAttribute('aria-label', '배경 지도');
      const m = btn(box, '', `${SV(IC.map, 18)}<span>지도</span>`, '일반 지도로 보기'), k = btn(box, '', `${SV(IC.sky, 18)}<span>항공</span>`, '항공사진으로 보기');
      mapBtns.push(m); skyBtns.push(k);
      m.addEventListener('click', () => setSky(false, true)); k.addEventListener('click', () => setSky(true, true));
      L.DomEvent.disableClickPropagation(box);
      return box;
    } });
    new Seg({ position: 'topright' }).addTo(map);
  }
  const Tools = L.Control.extend({ onAdd() {
    const box = L.DomUtil.create('div', 'mv-tools leaflet-control-zoom'); // leaflet-control-zoom: 직접 움직임 감지(watchTouch)·폰 카드 때 숨김 규칙을 그대로 쓴다
    if (canSky) {
      const k = btn(box, 'mv-t mv-t-sky', `${SV(IC.sky)}<span>항공</span>`, '항공사진으로 보기');
      skyBtns.push(k); k.addEventListener('click', () => setSky(k.getAttribute('aria-pressed') !== 'true', true));
      L.DomUtil.create('hr', 'mv-t-sky', box);
    }
    const loc = btn(box, 'mv-t mv-t-loc', `${SV(IC.loc)}<span>내 위치</span>`, '내 주변 보기');
    L.DomUtil.create('hr', '', box);
    // 내 위치(2026-12-02 사용자 '내 위치 보기 툴은 어디 갔어'): 그 화면에 '내 주변' 기능이 있으면 그것을 부르고(전월세·생활 지도),
    // 없으면(첫 화면·동네 찾기) 지도만 내 자리로 옮기고 점 하나. 위치는 누를 때만 묻고, 좌표는 이 브라우저 안에서만 쓰고 어디에도 보내거나 저장하지 않는다
    let meMk: Leaflet.CircleMarker | null = null;
    const goMe = () => {
      if (!navigator.geolocation) { toast('이 브라우저에서는 위치를 쓸 수 없어요.'); return; }
      loc.classList.add('is-busy');
      navigator.geolocation.getCurrentPosition((p) => {
        loc.classList.remove('is-busy');
        const ll = L.latLng(p.coords.latitude, p.coords.longitude);
        if (!area.contains(ll)) { toast('지금 계신 곳이 수도권 밖이라 지도를 옮기지 않았어요.'); return; }
        holdFromMe(); // 이 자리는 내 위치: 손으로 움직이기 전까지 동 화면 따라가기·지도 자리 저장 안 함(geo-hold.ts)
        meMk?.remove();
        meMk = L.circleMarker(ll, { radius: 8, weight: 3, color: '#fff', fillColor: KK, fillOpacity: 1, interactive: false }).addTo(map);
        map.setView(ll, Math.max(map.getZoom(), 15));
        // 첫 화면은 이 자리에서 가까운 동네 바로 가기 한 줄을 띄운다(map/explore.ts, 2026-12-03). 좌표는 이 브라우저 안에서만
        map.getContainer().dispatchEvent(new CustomEvent('kk:me', { detail: { lat: ll.lat, lng: ll.lng } }));
      }, () => { loc.classList.remove('is-busy'); toast('위치를 가져오지 못했어요. 브라우저에서 위치 허용을 확인해 주세요.'); }, { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 });
    };
    loc.addEventListener('click', () => { const t = document.querySelector<HTMLButtonElement>('#main [data-near-btn]'); if (!t) { goMe(); return; } if (t.disabled) { toast('내 위치를 찾고 있어요. 잠시만 기다려 주세요.', { key: 'near-busy' }); return; } loc.classList.add('is-busy'); t.click(); setTimeout(() => loc.classList.remove('is-busy'), 1500); });
    const sync = () => { const near = !!document.querySelector('#main [data-near-root]'); loc.title = near ? '내 주변 보기' : '내 위치로 지도 옮기기'; loc.setAttribute('aria-label', loc.title); };
    sync(); document.addEventListener('dnkk:swap', sync);
    btn(box, 'mv-t mv-z', SV(IC.plus), '지도 확대').addEventListener('click', () => map.zoomIn());
    btn(box, 'mv-t mv-z', SV(IC.minus), '지도 축소').addEventListener('click', () => map.zoomOut());
    L.DomEvent.disableClickPropagation(box); L.DomEvent.disableScrollPropagation(box);
    return box;
  } });
  new Tools({ position: 'bottomright' }).addTo(map);
  if (canSky) { let on = false; try { on = sessionStorage.getItem('kk-sky') === '1'; } catch { /* 없음 */ } setSky(on); }
  // 배경지도가 안 나올 때 알림(2026-12-02 사용자 '배경지도 안 나오는 메시지가 없다, 브이월드 너무 자주 죽고 점검한다').
  // 예전엔 타일 오류가 12번 쌓여야 한 번 알렸는데, 점검 중엔 오류 없이 응답이 멈추거나 오류가 적어 알림이 안 떴다 →
  // ① 아직 한 장도 못 받았는데 오류 4번 ② 오류가 받은 것보다 많고 12번 넘음 ③ 받기 시작한 뒤 9초 동안 한 장도 안 옴 → 공통 토스트(1분에 한 번)
  // 예비 배경지도(2026-12-02): 인터넷은 되는데 브이월드만 안 될 때 OpenFreeMap(OpenStreetMap 자료, 무료·상업 이용 가능·키 없음)으로 바꾼다.
  // 벡터 지도라 MapLibre를 그때만 늦게 불러온다(평소엔 한 바이트도 안 받음). 출처 글씨도 같이 바뀐다. 이 화면을 새로 열면 다시 브이월드부터.
  let ok = 0, bad = 0, slowT = 0, warned = 0, swapped = false;
  const keepOf = () => canvas.dataset.kind === 'rent' ? '가격 카드와 목록은' : canvas.dataset.kind === 'explore' ? '동네 이름과 목록은' : '핀과 목록은'; // 전월세 지도는 칸 색칠 없이 가격 카드(2026-12-01)
  const warn = (why: string) => {
    if (swapped || Date.now() - warned < 60000) return;
    warned = Date.now();
    kk('배경지도 알림', { 이유: why, 받음: ok, 실패: bad });
    if (navigator.onLine === false) { toast(`인터넷 연결이 끊겨 배경지도를 못 받고 있어요. ${keepOf()} 그대로 볼 수 있어요.`, { key: 'tiles', gap: 60000 }); return; }
    swapped = true;
    void useBackup().catch((e) => {
      swapped = false; kk('예비 지도 실패', { 이유: String(e) });
      toast(`배경지도(브이월드)가 지금 응답하지 않아요. 점검 중일 수 있어요. ${keepOf()} 그대로 볼 수 있어요.`, { key: 'tiles', gap: 60000 });
    });
  };
  const useBackup = async (forced = false) => {
    const [{ default: ml }, , res] = await Promise.all([import('maplibre-gl'), new Promise((ok, no) => { const l = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: glCss, onload: ok, onerror: no }); document.head.append(l); }), fetch(BACKUP.style)]);
    (window as unknown as { maplibregl: typeof ml }).maplibregl = ml;
    await import('@maplibre/maplibre-gl-leaflet');
    if (!res.ok) throw new Error(`style ${res.status}`);
    const style = koStyle(await res.json());
    const gl = (L as unknown as { maplibreGL: (o: object) => Leaflet.Layer }).maplibreGL({ style, attributionControl: { customAttribution: BACKUP.attribution }, interactive: false, localIdeographFontFamily: KO_FONT });
    gl.addTo(map);
    map.removeLayer(tiles);
    tiles = gl; kept.tiles = gl;
    canvas.dataset.base = 'backup';
    kk('예비 지도로 바꿈', {});
    if (!forced) toast(`배경지도(브이월드)가 지금 응답하지 않아 예비 지도(OpenStreetMap)로 바꿨어요. ${keepOf()} 그대로예요.`, { key: 'tiles', gap: 60000 });
  };
  // 비교용: 주소 끝에 ?base=osm 을 붙이면 처음부터 예비 지도로 본다(점검·시안 확인용)
  if (new URLSearchParams(location.search).get('base') === 'osm') { swapped = true; void useBackup(true); }
  // ── 네이버 지도 바탕 ──────────────────────────────────────────────────────────────
  // 네이버 지도는 공식 JS SDK로만 그릴 수 있어(타일 직접 호출 금지) Leaflet 지도 칸 맨 아래에 네이버 지도를 한 장 깔고,
  // Leaflet(우리 이름표·카드·건물 외곽선)의 가운데·확대를 그대로 따라가게 한다. 손 조작은 모두 Leaflet이 받는다.
  // - 확대는 한 칸씩(zoomSnap 1): 쉬는 상태에선 두 지도가 같은 단계라 그림이 흐려지지 않는다.
  //   확대 움직임·두 손가락 확대·날아가기 중에는 네이버 지도 판을 CSS로 늘였다 줄여 맞추고, 멈추면 네이버 단계를 바꾼다.
  // - 네이버 로고·'© NAVER Corp.'는 왼쪽 아래(가리면 안 됨): 그 자리에 겹치는 우리 이름표는 잠깐 숨긴다.
  // - 인증 실패(키·주소 등록·한도 초과)·SDK를 못 받음·8초 안에 안 뜸 → 브이월드로 바꾸고, 브이월드도 안 되면 위의 예비 지도로.
  const useVworld = (why: string) => {
    if (canvas.dataset.base !== 'naver' && canvas.dataset.base !== 'naver-wait') return;
    kk('네이버 지도 안 됨 → 브이월드', { 이유: why });
    nvSky = null;
    canvas.querySelector('.kk-naver')?.remove();
    canvas.classList.remove('kk-nv');
    map.options.zoomSnap = 0.25; map.options.zoomDelta = 0.5;
    delete canvas.dataset.base;
    if (!map.hasLayer(vw)) vw.addTo(map);
    try { if (sessionStorage.getItem('kk-sky') === '1') setSky(true); } catch { /* 없음 */ }
  };
  const naverBase = async () => {
    canvas.dataset.base = 'naver-wait';
    // 어디서 멈추든(SDK·첫 화면 맞추기) 12초 안에 네이버가 안 깔리면 브이월드로: 하얀 지도로 남지 않게
    window.setTimeout(() => { if (canvas.dataset.base === 'naver-wait') useVworld('12초 안에 준비 안 됨'); }, 12000);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    type NV = any;
    const w = window as unknown as { naver?: { maps: NV }; navermap_authFailure?: () => void; __kkNvFail?: number };
    w.navermap_authFailure = () => useVworld('인증 실패');
    if (w.__kkNvFail) { useVworld('인증 실패(먼저)'); return; }
    // HTML 머리에서 미리 받기 시작한 SDK(BaseLayout #kk-nv-sdk)가 있으면 그걸 기다린다
    const early = document.getElementById('kk-nv-sdk') as HTMLScriptElement | null;
    if (!w.naver?.maps && early && !early.dataset.err) {
      await new Promise((ok, no) => {
        if (early.dataset.ok) { ok(null); return; }
        early.addEventListener('load', ok, { once: true }); early.addEventListener('error', () => no(new Error('SDK')), { once: true });
      });
    }
    if (!w.naver?.maps) {
      await new Promise((ok, no) => {
        const sc = Object.assign(document.createElement('script'), { src: `https://oapi.map.naver.com/openapi/v3/maps.js?ncpKeyId=${encodeURIComponent(nvKey)}`, async: true, onload: ok, onerror: () => no(new Error('SDK')) });
        document.head.append(sc);
      });
    }
    if (canvas.dataset.base !== 'naver-wait') return; // 그사이 인증 실패로 넘어감
    const N = w.naver!.maps;
    // SDK가 이미 받아져 있으면(다른 화면에서 옴) 이 화면이 지도 가운데를 정하기 전일 수 있다 → 정해질 때까지 기다림
    if (!(map as unknown as { _loaded?: boolean })._loaded) await new Promise<void>((ok) => map.whenReady(() => ok()));
    if (canvas.dataset.base !== 'naver-wait') return;
    map.options.zoomSnap = 1; map.options.zoomDelta = 1;
    // 쉬는 단계가 소수면(화면이 setView로 직접 정함) 정수로: 소수면 네이버 판을 늘려야 해서 흐리고 로고가 칸 밖으로 밀린다
    const toInt = () => { const z = map.getZoom(); if (Math.abs(z - Math.round(z)) < 1e-6) return false;
      map.setZoom(Math.max(map.getMinZoom(), Math.round(z)), { animate: false }); return Math.abs(map.getZoom() - z) > 1e-6; };
    const under = document.createElement('div');
    under.className = 'kk-naver';
    under.setAttribute('aria-hidden', 'true');
    canvas.prepend(under);
    canvas.classList.add('kk-nv');
    // 가장 작은 확대도 정수로: 9.25처럼 사이 단계면 네이버 판이 1.19배로 늘어나 흐려지고, 왼쪽 아래 NAVER 로고가 화면 밖으로 밀려났다(2026-12-02 실사이트 /kok/)
    fitMin();
    if (map.getZoom() % 1) map.setZoom(Math.max(map.getMinZoom(), Math.round(map.getZoom())), { animate: false });
    const c0 = map.getCenter();
    const nm = new N.Map(under, { center: new N.LatLng(c0.lat, c0.lng), zoom: map.getZoom(), minZoom: 6, maxZoom: 21,
      zoomControl: false, mapTypeControl: false, scaleControl: false, logoControl: true, mapDataControl: true,
      logoControlOptions: { position: N.Position.BOTTOM_LEFT }, mapDataControlOptions: { position: N.Position.BOTTOM_LEFT },
      draggable: false, pinchZoom: false, scrollWheel: false, keyboardShortcuts: false, disableDoubleClickZoom: true, disableDoubleTapZoom: true, disableTwoFingerTapZoom: true, disableKineticPan: true });
    let ready = false;
    const late = window.setTimeout(() => { if (!ready) useVworld('8초 안에 안 뜸'); }, 8000);
    N.Event.once(nm, 'init', () => { ready = true; clearTimeout(late); });
    // 네이버 지도가 지금 그리고 있는 가운데·단계
    let nc = c0, nz = map.getZoom(), anim = false;
    const px = (ll: Leaflet.LatLng, z: number) => map.project(ll, z);
    // Leaflet 화면(c, z)에 네이버 판을 맞추는 CSS: p = S·q + S·(P(nc) − P(c)) (P는 nz 단계 화면 좌표, S = 2^(z−nz), 판 가운데 기준)
    const fitEl = (el: HTMLElement, c: Leaflet.LatLng, z: number, bz: number, bc: Leaflet.LatLng) => {
      const S = 2 ** (z - bz), d = px(bc, bz).subtract(px(c, bz));
      el.style.transform = Math.abs(S - 1) < 1e-6 && Math.abs(d.x) < 0.01 && Math.abs(d.y) < 0.01 ? '' : `translate(${d.x * S}px, ${d.y * S}px) scale(${S})`;
    };
    const fit = (c: Leaflet.LatLng, z: number) => fitEl(under, c, z, nz, nc);
    // 확대·축소 깜빡임 없애기(2026-12-03 사용자 '줌인 줌아웃할 때마다 깜빡거리는 거'): 전엔 확대가 끝나는 순간 네이버 단계를 바꿔
    // 옛 그림이 지워지고 새 그림이 오기 전 한 프레임 지도 전체가 하얬고, 축소 중엔 판이 0.5배로 줄어 둘레가 하얬다.
    // 이제 움직임이 시작될 때 지금 그림을 복사본(ghost)으로 위에 띄워 같이 움직이고, 아래 네이버 판은 바로 새 단계로 바꿔 그림을 받는다.
    // 새 그림이 다 오면(tilesloaded) 복사본을 옅게 치운다. 끌기·다음 확대가 시작되면 바로 치운다
    let ghost: HTMLElement | null = null, ghostT = 0;
    const dropGhost = (soft = false) => {
      const g = ghost; if (!g) return; ghost = null; clearTimeout(ghostT);
      if (!soft || reduced()) { g.remove(); return; }
      g.style.transition = 'opacity .12s linear'; g.style.opacity = '0'; window.setTimeout(() => g.remove(), 140);
    };
    // 날아가기·바로 옮기기에서도 하얗게 비지 않게(2026-12-07 사용자 '핀이랑 지도도 아직 깜빡이는 곳들'): 값 핀을 눌러 날아가거나 다른 단계로 바로 옮기면
    // 네이버 단계를 바꾸는 순간 옛 그림이 지워지고 새 그림이 올 때까지 지도 전체가 하얬다(정수 단계를 지날 때마다 한 번씩, 미리보기에서 20~50ms·느린 망에선 더 길게).
    // → 단계를 바꾸기 직전 그림을 복사해 위에 얹어 Leaflet 화면을 따라 움직이고, 새 그림이 다 오면(tilesloaded) 옅게 치운다. 날아가는 동안엔 단계마다 새 복사본으로 갈아 끼운다
    let hold: { el: HTMLElement; bz: number; bc: Leaflet.LatLng; t: number; ice?: boolean } | null = null;
    const dropHold = (soft = false) => {
      const h = hold; if (!h) return; hold = null; clearTimeout(h.t);
      if (!soft || h.ice || reduced()) { h.el.remove(); return; } // 얼린 그림은 크기가 달라 옅게 겹치면 지명·강이 두 겹으로 보인다 → 바로 바꾼다
      h.el.style.transition = 'opacity .12s linear'; h.el.style.opacity = '0'; window.setTimeout(() => h.el.remove(), 140);
    };
    const cloneBase = () => {
      const g = under.cloneNode(true) as HTMLElement;
      g.classList.add('kk-naver-ghost'); g.style.transition = 'none';
      // 복사본 안 NAVER 로고·저작권 글씨는 뺀다(축소 때 줄어드는 복사본을 따라 두 번째 로고가 지도 가운데 떠 보였음, 2026-12-03). 진짜 로고는 아래 판에 그대로
      for (const el of [...g.querySelectorAll<HTMLElement>('a, div, span')]) if (el.tagName === 'A' || (el.childElementCount <= 2 && /NAVER|©/.test(el.textContent ?? '') && (el.textContent ?? '').length < 80)) el.remove();
      return g;
    };
    /** 네이버 단계를 바꾸기 직전에 부른다: 지금 그림을 붙들어 둔다 */
    const snap = (ice = false) => {
      if (ghost) return; // 확대 버튼·휠 움직임은 따로 복사본을 쓴다
      const c = map.getCenter(), z = map.getZoom();
      // 이미 붙든 그림이 있으면: 아래 판이 그사이 다 그려졌을 때만 새 그림으로 갈아 끼운다(덜 그려진 판을 베끼면 빈 칸을 베낀다)
      if (hold) { if (!holdFresh) return; dropHold(); }
      const el = cloneBase(); under.after(el);
      // 얼리기(ice): 한 번에 축소해 옮길 땐 옛 그림을 새 화면에 맞추면 가운데 조각만 남고 둘레가 하얗다(2026-12-07 잼: 동네 찾기 → 담은 곳, 줌 13→11에서 1~2프레임).
      // → 옛 그림을 보이던 그대로 두었다가 새 그림이 오면 바꾼다(길어도 0.6초)
      const h = { el, bz: nz, bc: nc, ice, t: window.setTimeout(() => { if (hold === h) dropHold(true); }, ice ? 600 : 2500) };
      hold = h; holdFresh = false; if (!ice) fitEl(el, c, z, h.bz, h.bc);
    };
    let holdFresh = true, moving = false;
    N.Event.addListener(nm, 'tilesloaded', () => { holdFresh = true; if (hold && !moving) dropHold(true); });
    // 날아가며 크게 확대하면(찾기 '강남역' 등) 처음 붙든 그림이 단계마다 두 배씩 늘어나 6배를 넘기면 뭉개진 덩어리만 남는다
    // (2026-12-07 집 PC 재측정: 바탕 흐림 2.56초) → 그쯤이면 붙든 그림을 치우고 아래 판(지금 단계, 1~2배)을 보인다
    const fitHold = (c: Leaflet.LatLng, z: number) => { if (!hold || hold.ice) return; if (z - hold.bz >= 2.5) { dropHold(true); return; } fitEl(hold.el, c, z, hold.bz, hold.bc); };
    // 멈췄을 때: 네이버를 Leaflet과 같은 단계·가운데로 두고 CSS는 뺀다
    const settle = () => {
      if (canvas.dataset.base !== 'naver') return;
      anim = false;
      if (toInt()) return; // 소수 단계로 멈췄으면(화면이 setView로 직접 정함) 정수로 맞추고 그 뒤 zoomend에서 다시
      const c = map.getCenter(), z = Math.round(map.getZoom());
      under.style.transition = '';
      if (z !== nz) snap(!moving && z < nz);
      nz = z; nc = c;
      nm.setZoom(z, false); nm.setCenter(new N.LatLng(c.lat, c.lng));
      fit(c, map.getZoom()); fitHold(c, map.getZoom());
      moving = false; if (hold && holdFresh) dropHold(true);
    };
    const follow = (e?: Leaflet.LeafletEvent) => {
      if (anim || canvas.dataset.base !== 'naver') return;
      const d = e as unknown as { flyTo?: boolean; pinch?: boolean } | undefined, jump = !d?.flyTo && !d?.pinch; // 날아가기·두 손가락이 아니면 한 번에 옮긴 것
      const c = map.getCenter(), z = map.getZoom();
      if (Math.abs(z - nz) < 1e-6) { nc = c; nm.setCenter(new N.LatLng(c.lat, c.lng)); under.style.transform = ''; } // 끌기: 그대로 따라감
      else { // 두 손가락 확대·날아가기 중: 네이버 단계를 아래 정수로 따라가 판은 1~2배만 늘인다(흐림·빈 칸 방지)
        const fz = Math.floor(z + 1e-6);
        if (fz !== nz) { moving = true; snap(jump && fz < nz); nz = fz; nc = c; nm.setZoom(fz, false); nm.setCenter(new N.LatLng(c.lat, c.lng)); }
        fit(c, z);
      }
      fitHold(c, z);
    };
    onRaw('move zoom', follow);
    // 확대 움직임(버튼·휠·두 번 누르기): Leaflet과 같은 시간·곡선으로 판을 늘인다
    const EASE = 'transform .25s cubic-bezier(0,0,.25,1)';
    onRaw('zoomanim', (e: Leaflet.ZoomAnimEvent) => {
      if (canvas.dataset.base !== 'naver') return;
      anim = true;
      const tz = Math.round(e.zoom);
      if (tz === nz || Math.abs(e.zoom - tz) > 1e-6) { dropGhost(); dropHold(); under.style.transition = EASE; fit(e.center, e.zoom); return; }
      // 1) 지금 그림 복사본을 위에 띄워 Leaflet과 같이 움직인다
      dropGhost(); dropHold();
      const g = cloneBase();
      under.after(g); ghost = g;
      const oz = nz, oc = nc, c0 = map.getCenter(), z0 = map.getZoom();
      fitEl(g, c0, z0, oz, oc);
      // 2) 아래 판은 바로 목표 단계로 바꿔 그림을 받기 시작하고, 지금 화면에 맞춘 크기에서 같은 시간에 제자리로
      nz = tz; nc = e.center;
      nm.setZoom(tz, false); nm.setCenter(new N.LatLng(nc.lat, nc.lng));
      under.style.transition = 'none'; fit(c0, z0);
      void g.offsetWidth; // 시작 자리를 먼저 그리게
      g.style.transition = EASE; fitEl(g, e.center, e.zoom, oz, oc);
      under.style.transition = EASE; fit(e.center, e.zoom);
      // 3) 새 그림이 다 오면 복사본을 치운다(움직임 0.25초가 끝난 뒤). 안 와도 1.5초 뒤엔
      const t0 = performance.now();
      const done = () => { if (ghost !== g) return; const left = 260 - (performance.now() - t0); if (left > 0) window.setTimeout(() => { if (ghost === g) dropGhost(true); }, left); else dropGhost(true); };
      N.Event.once(nm, 'tilesloaded', done);
      ghostT = window.setTimeout(() => { if (ghost === g) dropGhost(true); }, 1500);
    });
    onRaw('dragstart', () => dropGhost());
    onRaw('zoomend moveend', settle);
    onRaw('resize', () => { const s = map.getSize(); nm.setSize(new N.Size(s.x, s.y)); settle(); });
    // 항공사진: 네이버 위성+이름
    nvSky = (on) => nm.setMapTypeId(on ? N.MapTypeId.HYBRID : N.MapTypeId.NORMAL);
    // 네이버 로고·저작권 글씨 자리에 겹치는 우리 이름표·핀은 숨긴다(지도 화면이 바뀔 때마다 다시 봄)
    const guard = () => {
      if (canvas.dataset.base !== 'naver') return;
      const box = canvas.getBoundingClientRect();
      // 네이버 로고·저작권 글씨의 실제 자리(왼쪽 아래 'NAVER'·'©' 글씨나 그림). 못 찾으면 왼쪽 아래 260×40
      let keep = { l: box.left, r: box.left + 260, t: box.bottom - 40, b: box.bottom }, found = false;
      for (const el of under.querySelectorAll<HTMLElement>('a, img, span, div')) {
        if (el.children.length > 2 || !(el.tagName === 'IMG' || /NAVER|©/.test(el.textContent ?? ''))) continue;
        const r = el.getBoundingClientRect();
        if (!r.width || r.width > 400 || r.height > 60 || r.bottom < box.bottom - 90 || r.left > box.left + 420) continue;
        keep = found ? { l: Math.min(keep.l, r.left), r: Math.max(keep.r, r.right), t: Math.min(keep.t, r.top), b: Math.max(keep.b, r.bottom) } : { l: r.left, r: r.right, t: r.top, b: r.bottom };
        found = true;
      }
      keep = { l: keep.l - 4, r: keep.r + 6, t: keep.t - 4, b: keep.b + 2 };
      const over = (r: DOMRect) => r.width > 0 && r.left < keep.r && r.right > keep.l && r.top < keep.b && r.bottom > keep.t;
      for (const el of canvas.querySelectorAll<HTMLElement>('.leaflet-marker-icon, .leaflet-tooltip')) {
        // 이름표 바깥 칸은 0×0이고 보이는 건 안쪽 글자 상자라 안쪽까지 본다(2026-12-02 실사이트: '대림동'이 © NAVER Corp.를 덮음)
        const hit = over(el.getBoundingClientRect()) || [...el.children].some((c) => over(c.getBoundingClientRect()));
        el.classList.toggle('kk-nv-hide', hit);
      }
    };
    let gT = 0;
    const guardSoon = () => { cancelAnimationFrame(gT); gT = requestAnimationFrame(guard); };
    onRaw('move moveend zoomend layeradd', guardSoon);
    new MutationObserver(guardSoon).observe(canvas.querySelector('.leaflet-map-pane') ?? canvas, { childList: true, subtree: true });
    canvas.dataset.base = 'naver';
    settle(); guardSoon();
    try { if (sessionStorage.getItem('kk-sky') === '1') setSky(true); } catch { /* 없음 */ }
    kk('네이버 지도 바탕', {});
  };
  if (nvKey) void naverBase().catch((e) => useVworld(String(e)));
  vw.on('tileload', () => { ok++; });
  vw.on('tileerror', () => { bad++; if ((ok === 0 && bad >= 4) || (bad >= 12 && bad > ok)) warn('오류'); });
  vw.on('loading', () => { clearTimeout(slowT); const at = ok; slowT = window.setTimeout(() => { if (ok === at) warn('응답 없음'); }, 9000); });
  vw.on('load', () => clearTimeout(slowT));
  const ro = new ResizeObserver(() => map.invalidateSize());
  ro.observe(canvas);
  map.on('unload', () => ro.disconnect());
  // 색칠·선 칸: 도형(아래) < 강조선 < 라벨·핀(위)
  map.createPane('v2-fill').style.zIndex = '410';
  map.createPane('v2-line').style.zIndex = '420';
  // 건물·주차장 낱개가 보이는 단계(15+)에선 행정구역 경계·칸 색·동 이름표를 숨긴다(2026-11-30 사용자 '이 정도 뎁스면 경계 안 보여도'). 두 지도 같은 기준
  const Z_DETAIL = 15;
  const detail = () => map.getContainer().classList.toggle('kk-detail', map.getZoom() >= Z_DETAIL);
  map.on('zoomend', detail); detail();
  // 주소·건물 검색의 '지도에서 보기'(2026-12-01, #at=위도,경도,이름): 첫 화면 맞추기가 끝난 뒤 그 자리로 옮기고 '찾은 곳' 표시 하나.
  // 좌표는 주소창 해시에만 있고 어디에도 보내거나 저장하지 않는다. 같은 화면에서 다시 찾으면 hashchange로 다시 옮긴다
  let atMk: Leaflet.Marker | null = null, settle = 0;
  const goAt = () => {
    const m = location.hash.match(/^#at=(-?[\d.]+),(-?[\d.]+)(?:,(.*))?$/);
    if (!m) return;
    const ll: [number, number] = [Number(m[1]), Number(m[2])];
    if (!area.contains(ll)) return;
    const nm = decodeURIComponent(m[3] ?? '');
    atMk?.remove();
    atMk = L.marker(ll, { keyboard: false, interactive: false, zIndexOffset: 2500, icon: L.divIcon({ className: 'rp-wrap', iconSize: [0, 0], html: repPin('find', nm || '찾은 곳') }) /* 대표 핀(도장 핀) */ }).addTo(map);
    // 날아가기로(2026-12-07): 한 번에 줌 12→17로 옮기면 붙든 바탕이 32배로 늘어나 흐렸다(찾기 '강남역' 흐림과 같은 까닭).
    // 날아가는 동안 단계마다 바탕을 받고 건물 자료도 미리 받는다. 움직임 줄이기 설정이면 그대로 한 번에
    const z = Math.max(map.getZoom(), 17);
    if (reduced() || map.getZoom() >= 16) map.setView(ll, z, { animate: false });
    else map.flyTo(ll, z, { duration: 0.9, easeLinearity: 0.2 });
    kk('찾은 곳으로 이동', { 이름: nm });
  };
  if (/^#at=/.test(location.hash)) { const later = () => { clearTimeout(settle); settle = window.setTimeout(() => { map.off('moveend', later); goAt(); }, 450); }; map.on('moveend', later); later(); }
  addEventListener('hashchange', goAt);
  map.on('unload', () => removeEventListener('hashchange', goAt));
  mountMotion(L, map); // 핀 움직임(처음 나타날 때·누를 때)
  // 여기부터 붙는 이벤트는 지도 종류(전월세·핀·둘러보기)의 것: releaseMap이 뗄 수 있게 적어 둔다
  const kept: Kept = { L, map, tiles, track: [] };
  (canvas as unknown as { __kk?: Kept }).__kk = kept;
  const on0 = map.on.bind(map), once0 = map.once.bind(map);
  const rec = (t: unknown, fn: unknown, cx: unknown) => { if (typeof t === 'string' && typeof fn === 'function') kept.track.push([t, fn as Leaflet.LeafletEventHandlerFn, cx]); };
  (map as unknown as { on: unknown }).on = (t: string, fn?: Leaflet.LeafletEventHandlerFn, cx?: unknown) => { rec(t, fn, cx); return on0(t as never, fn as never, cx as never); };
  (map as unknown as { once: unknown }).once = (t: string, fn?: Leaflet.LeafletEventHandlerFn, cx?: unknown) => { rec(t, fn, cx); return once0(t as never, fn as never, cx as never); };
  return { L, map };
}

export const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// ── 모든 지도 공통 값(2026-12-01 사용자 '지도 공통들은 다 통일해 모든 지도에서') ──
// 전월세·콕보기·생활 지도(주차장·발급기·약국·화장실)가 경계선·고른 지역·카드 눌러 확대를 이 한 곳에서 가져다 쓴다.
export const KK = '#3B7366';
/** 행정구역 경계: 평소엔 선도 칠도 없음(2026-12-01 사용자 '전체 경계 그냥 지우자, 선택할 때 포커스용으로만').
 *  고른 지역·마우스 올린 지역·비교로 고른 동만 lineStyle·picked로 선이 생긴다. 칸 자체는 남아 있어 옅은 칠(예산 안·고른 동)에 쓴다 */
export const edgeStyle = (): Leaflet.PathOptions => ({ color: KK, weight: LG.matches ? 1 : 0.8, stroke: false, opacity: 0, fillColor: KK, fillOpacity: 0, className: 'rm-edge' });
/** 고른 지역을 품은 바깥 지역(동을 고르면 그 시·군·구) 테두리 */
export const parentStyle = (): Leaflet.PathOptions => ({ ...edgeStyle(), weight: LG.matches ? 2 : 1.4, opacity: 0.5 });
/** 고른 지역 테두리(sel)·마우스 올린 지역 테두리 */
export const lineStyle = (sel: boolean): Leaflet.PathOptions => ({ color: KK, weight: sel ? 2.5 : 2, opacity: sel ? 0.75 : 0.4, fill: false, className: sel ? 'rm-sel' : 'rm-hov' });
/** 고른 지역을 보여 주는 테두리. 사용자가 지도를 움직이기(끌기·휠·확대 버튼·터치·키) 전까지 그대로 두고,
 *  움직이면 1초 뒤 0.9초에 걸쳐 흐려져 사라진다(2026-12-01 사용자 '내가 지도 움직이면 1초 뒤에 사라지게'. 그전엔 혼자 2초 뒤 사라짐).
 *  같은 그룹에 새로 번쩍이면 앞의 것은 바로 지운다. 프로그램이 옮기는 것(날아가기)은 움직임으로 치지 않는다 */
let flashOff: (() => void) | null = null;
export function flashArea(L: typeof import('leaflet'), group: Leaflet.LayerGroup, g: GeoJSON.Geometry, pane?: string) {
  flashOff?.(); flashOff = null;
  group.clearLayers();
  const lyr = L.geoJSON(g as GeoJSON.GeoJsonObject, { ...(pane ? { pane } : {}), interactive: false,
    style: { ...lineStyle(true), className: 'rm-sel rm-flash', fill: true, fillColor: KK, fillOpacity: 0.1 } }).addTo(group);
  const map = (group as unknown as { _map?: Leaflet.Map })._map;
  if (!map) { window.setTimeout(() => group.removeLayer(lyr), 2300); return; }
  const ac = new AbortController();
  let t = 0;
  const off = () => { ac.abort(); map.off('dragstart', go); clearTimeout(t); };
  // 동네 찾기 동 화면(data-kokd)에선 그 동 경계를 계속 둔다(2026-12-02 사용자 '이 화면일 때는 경계 계속 있는 게 나을 듯'). 다른 화면으로 가면 그때 사라짐
  const kokd = () => document.documentElement.dataset.kokd === '1';
  const leave = () => { if (!kokd()) { document.removeEventListener('dnkk:swap', leave); go(); } };
  const go = () => {
    off();
    if (kokd()) { document.addEventListener('dnkk:swap', leave); flashOff = () => { document.removeEventListener('dnkk:swap', leave); group.removeLayer(lyr); }; return; }
    t = window.setTimeout(() => {
      lyr.eachLayer((x) => (x as Leaflet.Path).getElement?.()?.classList.add('rm-out'));
      window.setTimeout(() => group.removeLayer(lyr), reduced() ? 0 : 900);
    }, 1000);
    flashOff = null;
  };
  // 날아가는 중(flyTo)엔 아직 듣지 않는다: 끝난 뒤부터 사용자 손길
  window.setTimeout(() => { if (ac.signal.aborted) return; watchTouch(map, go, ac.signal); }, 1200);
  flashOff = () => { off(); group.removeLayer(lyr); };
}
/** 고른 지역 안쪽 옅은 칠: 건물·핀이 낱개로 보이는 동 단계부터는 더 옅게 */
export const selTint = (z: number) => (z >= SYNC_Z.dong ? 0.05 : 0.12);
/** 지역 카드를 누르면: 그 지역 가운데로, 다음 단계(minZ) 이상이면서 지역 전체가 들어오게 확대 */
// at: 그 지역 이름표 자리(지역 안쪽 점). 네모 범위 가운데는 섬·바다가 낀 지역(안산 대부도 등)에선 바다라서
// 그쪽으로 가면 이름표도 없고 가운데 따라가기도 엉뚱한 화면으로 갔다(2026-12-02 전체 점검) → 있으면 이름표 자리로 간다
export function flyNext(map: Leaflet.Map, L: typeof import('leaflet'), bb: Leaflet.LatLngBounds, minZ: number, at?: [number, number]) {
  const z = Math.min(map.getMaxZoom(), Math.max(minZ, map.getBoundsZoom(bb, false, L.point(48, 48))));
  map.flyTo(at ? L.latLng(at[0], at[1]) : bb.getCenter(), z, { animate: !reduced(), duration: 0.5 });
}
export const LG = matchMedia('(min-width: 1024px)');
export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** 대표 핀 = 도장 핀(2026-12-07 사용자 "대분류 핀들은 좀 다르게" → 시안 'B 도장형' + '흰 이름표' 고름, 설계도 3-5).
 *  내가 정했거나 기준이 되는 곳(출퇴근지 · 함께 사는 사람 곳 · 찾은 곳 · 하루 카드 시작점 · 담은 동네 · 담은 집)만 쓴다. 동네 자료를 보여 주는 잎 핀과 모양이 달라 한눈에 갈린다.
 *  짙은 물방울 안에 아이콘 하나 + 옆에 작은 흰 알약 이름표. 꼬리 끝이 좌표. 종류는 아이콘으로만 가르지 않게 읽어 주는 말(sr-only)을 같이 둔다 */
export type RepKind = 'work' | 'with' | 'find' | 'home' | 'star' | 'bld';
const REP_IC: Record<RepKind, string> = {
  work: '<rect x="3.5" y="7.5" width="17" height="12" rx="2.5"/><path d="M9 7.5V6a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v1.5M3.5 13h17"/>',
  with: '<circle cx="9" cy="8.5" r="3"/><path d="M3.5 19c.5-3 2.7-4.5 5.5-4.5s5 1.5 5.5 4.5M15.5 5.8a3 3 0 0 1 0 5.4M17.5 14.8c1.6.6 2.7 2 3 4.2"/>',
  find: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  home: '<path d="M4 11.5 12 4.5l8 7"/><path d="M6.5 10v9.5h11V10"/>',
  star: '<path d="m12 3.8 2.5 5.2 5.7.8-4.1 4 1 5.7-5.1-2.7-5.1 2.7 1-5.7-4.1-4 5.7-.8Z"/>',
  bld: '<rect x="5.5" y="3.5" width="13" height="17" rx="2"/><path d="M9.5 8h.01M14.5 8h.01M9.5 12h.01M14.5 12h.01M10 20.5v-4h4v4"/>',
};
const REP_WORD: Record<RepKind, string> = { work: '출퇴근하는 곳', with: '함께 사는 사람이 오가는 곳', find: '찾은 곳', home: '시작하는 곳', star: '담은 동네', bld: '담은 집' };
export const repPin = (kind: RepKind, name: string) => `<span class="rp rp-${kind}"><i aria-hidden="true"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${REP_IC[kind]}</svg></i><span class="sr-only">${REP_WORD[kind]}: </span>${name ? `<b>${esc(name)}</b>` : ''}</span>`;

/** 라벨 겹침 피하기: 중요한 것부터 놓고, 이미 놓인 상자와 겹치면 숨긴다 */
export function placeLabels(items: { el: HTMLElement; x: number; y: number; w: number; h: number }[]) {
  const placed: { l: number; t: number; r: number; b: number }[] = [];
  for (const it of items) {
    const box = { l: it.x - it.w / 2 - 3, t: it.y - it.h / 2 - 3, r: it.x + it.w / 2 + 3, b: it.y + it.h / 2 + 3 };
    const hit = placed.some((p) => box.l < p.r && box.r > p.l && box.t < p.b && box.b > p.t);
    it.el.style.visibility = hit ? 'hidden' : '';
    if (!hit) placed.push(box);
  }
}

/** 내 위치 표시 = 로고 '콕 핀'(2026-11-27 브랜드 B). 처음 찍힐 때 한 번만 퍼지는 고리(600ms, 움직임 줄이기면 없음). 꼬리 끝이 좌표 */
export const ME_HTML = '<span class="me-pin" aria-hidden="true"><i class="kok-rip"></i><svg viewBox="0 0 24 24" width="34" height="34"><path d="M12 23.2 8.7 19.4H6.4A4.4 4.4 0 0 1 2 15V6.4A4.4 4.4 0 0 1 6.4 2h11.2A4.4 4.4 0 0 1 22 6.4V15a4.4 4.4 0 0 1-4.4 4.4h-2.3Z" fill="#3B7366" stroke="#fff" stroke-width="1.4"/><circle cx="12" cy="10.7" r="4" fill="#fff"/><circle cx="12" cy="10.7" r="1.7" fill="#3B7366"/></svg><span class="sr-only">내 위치</span></span>';
export const meIcon = (L: typeof import('leaflet')) => L.divIcon({ className: 'me-wrap', html: ME_HTML, iconSize: [34, 34], iconAnchor: [17, 33] });

// 지도 가운데 ↔ 위쪽 지역 고르기 줄(2026-11-30 사용자 '지도 행정구역도 내가 보는 위치에 따라 자동 세팅'):
// 사용자가 지도를 움직여 멈추면 가운데 지역 화면으로 주소·고르기 줄·시트가 따라간다(뒤로 가기 기록은 안 쌓음).
// 전월세·주차장이 같은 확대 단계 값을 쓴다(사이트 일관성): 10 미만 수도권, 10~12 시·도, 12~15 시·군·구, 15 이상 동.
// 15는 전월세 건물 알약이 보이는 단계이자 동 화면을 열 때 맞추는 최소 확대. GPS가 아니라 화면 가운데 좌표만 쓰고, 좌표는 어디에도 남기지 않는다.
export const SYNC_Z = { sido: 10, sgg: 12, dong: 15 } as const;
/** 전월세·동네 찾기 지도에서 동 카드가 나오는 확대(2026-12-01 사용자 '동 나오는 지도 레벨이 너무 빠름' → 12에서 13, 시안 B). 그보다 멀면 시·군·구 카드 */
export const DONG_CARD_Z = 13;
export const syncLevel = (z: number) => (z >= SYNC_Z.dong ? 'dong' : z >= SYNC_Z.sgg ? 'sgg' : z >= SYNC_Z.sido ? 'sido' : 'home');
/** 사용자가 지도를 직접 움직였는지(끌기·휠·두 번 누르기·핀치·키보드·확대 버튼). 처음 맞춘 화면에서는 따라가지 않는다 */
export function watchTouch(map: Leaflet.Map, on0: () => void, signal?: AbortSignal) {
  const on = () => { releaseByUser(); on0(); }; // 사람이 직접 움직이면 '내 위치에서 온 자리'가 풀린다(geo-hold.ts)
  map.on('dragstart', on);
  const el = map.getContainer();
  for (const ev of ['wheel', 'touchstart', 'keydown', 'dblclick']) el.addEventListener(ev, on, { passive: true, signal });
  // 확대·축소 버튼: Leaflet이 버튼에서 클릭 전파를 막으므로 잡는 단계(capture)에서 듣는다
  el.addEventListener('click', (e) => { if ((e.target as Element).closest?.('.leaflet-control-zoom')) on(); }, { capture: true, signal });
}
/** 점이 도형(Polygon·MultiPolygon, 구멍 제외) 안인가. pt = [경도, 위도] */
export function inPoly(pt: [number, number], g: GeoJSON.Geometry) {
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
  const inRing = (r: number[][]) => { let o = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) o = !o; } return o; };
  return polys.some((p) => inRing(p[0] as number[][]) && !p.slice(1).some((h) => inRing(h as number[][])));
}
