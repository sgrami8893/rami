// '임대·청약' 지도(/apply/, 2026-12-07 사용자 "임대와 청약용 지도 핀도 만들어"). 지금 접수 중·곧 접수 공고가 걸린 곳만 올린다.
// - 핀은 표준 잎 핀(.kk-lf) 하나. 임대 = 유칼립투스(.pr-lf), 청약 = 밀색(.ap-lf). 띠 첫 글자(임대·청약)로도 구별, 값 하나, 꼬리표는 접수 날짜.
// - 겹치면 마감이 먼 것부터 작은 잎 점(.is-dot)으로 줄인다(설계도 3-5). 누르면 카드(넓이별 금액·접수 날짜·작은 공고 ↗). 판정·추천 말 없음.
// - 칩 줄 [모두 · 임대 · 청약](지도 왼쪽 위, 주소 ?k=r|a). 목록(#apply)은 쪽에 이미 있고 같은 칩으로 걸러진다. 목록 '지도' ↔ 핀이 서로 따라간다.
// - 청약 자리가 '동 가운데'(approx)면 카드에 그렇게 적는다(청약홈엔 좌표가 없고 새로 짓는 땅이라 건물 좌표가 없는 곳).
import type Leaflet from 'leaflet';
import type { Ctx, Layer, Focus } from './shell.ts';
import { createMap, releaseMap, esc, LG, reduced, meIcon } from './base.ts';
import { dv } from '../dv.ts';
import { stateOf, tagOf, type ApItem, type ApPin } from '../../lib/apply-fmt.ts';
import { openStack, closeStack, shortNames } from './stack-pick.ts';

type K = '' | 'r' | 'a';
type P = { it: ApItem; p: ApPin; m: Leaflet.Marker; more: P[] };
const WORD = { r: '임대', a: '청약' } as const;

export async function mount(ctx: Ctx): Promise<Layer> {
  const { L, map } = await createMap(ctx.canvas);
  if (ctx.signal?.aborted) return { focus: () => {}, hover: () => {}, resize: () => {}, destroy: () => {} }; // 지도를 받는 사이 이미 떠났으면 그리지 않는다(shell.ts ctx.signal)
  const ac = new AbortController(), signal = ac.signal;
  const root = document.documentElement;
  const marks = L.layerGroup().addTo(map);
  const pins = new Map<string, P>();
  let sel = '';
  let k: K = ((new URLSearchParams(location.search).get('k') ?? '') as K);
  if (k !== 'r' && k !== 'a') k = '';

  // ---- 칩 줄 ----
  const box = document.createElement('div');
  // 합친 한 장 지도(설계도 0-3): 줄 맨 앞은 스위치 줄(임대·청약이 켜진 칩), 뒤에 고르는 알약 [모두·임대·청약]
  box.className = 'leaflet-control mv-seg kd-mseg ap-row'; box.setAttribute('role', 'group'); box.setAttribute('aria-label', '지도에서 볼 것');
  box.innerHTML = '<span class="kk-sw" data-sw-host></span><span class="kd-pk ap-seg" role="group" aria-label="임대·청약 가운데 볼 것"></span>';
  const seg = box.querySelector<HTMLElement>('.ap-seg')!;
  const paintChips = () => { seg.innerHTML = (([['', '모두'], ['r', '임대'], ['a', '청약']] as const).map(([v, t]) => `<button type="button" data-apk="${v}" aria-pressed="${v === k}">${t}</button>`).join('')); };
  paintChips(); void import('./switches.ts').then((m) => m.paintSwitches());
  L.DomEvent.disableClickPropagation(box); L.DomEvent.disableScrollPropagation(box);
  const Ctl = L.Control.extend({ onAdd: () => box });
  const ctl = new Ctl({ position: 'topleft' }).addTo(map);
  // 다 뜨기 전에 떠나면(메뉴 연타) 칩 줄·핀을 바로 치운다: 이 화면 destroy는 다 뜬 뒤에만 불려서 '모두·임대·청약' 줄이 첫 화면에 남았다(2026-12-07 급한 사람 검사)
  let ready = false; // 다 뜬 뒤 떠날 땐 destroy가 옛 핀 그림을 남기고 치운다: 여기서 먼저 지우면 첫 화면으로 갈 때 지도가 0.4초 비었다(2026-12-08 급한 사람 검사)
  ctx.signal?.addEventListener('abort', () => { if (signal.aborted || ready) return; ac.abort(); ctl.remove(); marks.remove(); }, { once: true });

  let items: ApItem[] = [];
  try { const r = await fetch(dv('/geo/apply.json'), { signal }); if (r.ok) items = ((await r.json()) as { items: ApItem[] }).items; } catch { /* 목록은 쪽에 있으니 지도만 빈 채로 */ }
  if (signal.aborted) return { focus() {}, hover() {}, resize() {}, destroy() {} };

  const pinHtml = (it: ApItem, p: ApPin, on: boolean) => `<span class="kk-lf ${it.k === 'r' ? 'pr-lf' : 'ap-lf'}${on ? ' is-on' : ''}"><span class="kk-lfi"><span class="kk-h"><span class="kk-h1">${WORD[it.k]} · ${esc(p.nm)}</span></span><b class="kk-v">${esc(p.v)}</b></span><em class="pr-tag">${esc(tagOf(it.b, it.e))}</em></span>`;
  const card = (it: ApItem, p: ApPin, kb: boolean) => {
    sel = p.id; const me = pins.get(p.id); if (me && !marks.hasLayer(me.m)) draw(); restyle(); // 펼쳐서 고른 핀이 그 자리 대표가 된다
    document.querySelectorAll<HTMLElement>('#apply [data-map-id]').forEach((li) => li.classList.toggle('is-sel', li.dataset.mapId === it.id));
    ctx.pick({ key: p.id, title: p.nm, detail: (body) => {
      body.innerHTML = `<p class="pr-k">${WORD[it.k]}${p.note ? ` · ${esc(p.note)}` : ''}</p>
        ${p.rows.length ? `<table class="pr-t"><thead><tr><th scope="col">넓이</th><th scope="col">${it.k === 'r' ? '보증금 · 월세' : '분양가'}</th></tr></thead><tbody>${p.rows.map(([a, v]) => `<tr><td>${esc(a)}</td><td>${esc(v)}</td></tr>`).join('')}</tbody></table><p class="pr-tn">${it.k === 'r' ? '기본형 금액이에요. 보증금을 더 내면 월세가 줄어드는 전환도 돼요.' : '공고에 적힌 형별 가장 높은 분양가예요. 층·옵션에 따라 달라요.'}</p>` : '<p class="pr-tn">금액 자료가 아직 없어요. 공고에서 확인해 주세요.</p>'}
        <p class="pr-nt"><b>${esc(stateOf(it.b, it.e))} 접수</b>${it.nm !== p.nm ? ` · ${esc(it.nm)}` : ''}</p>
        ${p.approx ? '<p class="pr-tn">지도 자리는 그 동 가운데쯤이에요. 정확한 자리는 공고에 있어요.</p>' : ''}
        <p class="pr-ft"><span>자료: ${it.k === 'r' ? '마이홈포털(국토교통부)' : '청약홈(한국부동산원)'}</span>${it.url ? `<a href="${esc(it.url)}" target="_blank" rel="noopener">공고 보기 ↗<span class="sr-only">(새 창)</span></a>` : ''}</p>`;
    } }, kb);
  };

  // 같은 자리(같은 동 가운데·같은 단지)에 둘 이상이면 한 핀 '외 N곳'으로 묶고, 누르면 그 자리에서 펼쳐 고른다(2026-12-07 사용자 '같은자리 … 지도에서도 선택하게', stack-pick.ts).
  // 예전엔 옆으로 조금씩(약 130m) 벌려 실제와 다른 자리에 찍혔다
  const kb = (e: Leaflet.LeafletEvent) => (e as Leaflet.LeafletMouseEvent).originalEvent instanceof KeyboardEvent;
  const ariaOf = (x: P) => `${WORD[x.it.k]} ${x.p.nm}, ${x.p.v}, ${stateOf(x.it.b, x.it.e)} 접수`;
  const spread = (x: P, e: Leaflet.LeafletEvent) => {
    const all = [x, ...x.more], nms = shortNames(all.map((q) => q.p.nm));
    openStack(L, map, x.m.getLatLng(), all.map((q, i) => ({ head: `${WORD[q.it.k]} · ${nms[i]}`, value: esc(q.p.v), sub: esc(q.p.s), cls: q.it.k === 'r' ? 'pr-lf' : 'ap-lf', aria: ariaOf(q) })),
      (i) => card(all[i].it, all[i].p, kb(e)), { title: `같은 자리 공고 ${all.length}곳`, from: x.m.getElement() });
  };
  for (const it of items) for (const p of it.pins) {
    const m = L.marker(p.ll, { keyboard: true, title: '', riseOnHover: true, icon: L.divIcon({ className: 'ap-wrap', iconSize: [0, 0], html: pinHtml(it, p, false) }) });
    const x: P = { it, p, m, more: [] };
    m.on('click', (e) => { L.DomEvent.stopPropagation(e); if (x.more.length) spread(x, e); else card(it, p, kb(e)); });
    m.on('mouseover', () => ctx.hovered(it.id)); m.on('mouseout', () => ctx.hovered(null));
    m.on('add', () => paintMore(x));
    pins.set(p.id, x);
  }
  // 묶음 대표 핀 띠에 '외 N곳', 읽어 주는 말도 같이
  const paintMore = (x: P) => {
    const el = x.m.getElement(); if (!el) return;
    el.setAttribute('role', 'button');
    el.setAttribute('aria-label', x.more.length ? `${ariaOf(x)} 외 ${x.more.length}곳, 같은 자리, 눌러서 고르기` : ariaOf(x));
    const h = el.querySelector('.kk-h'); if (!h) return;
    let t = h.querySelector<HTMLElement>('.pr-more');
    if (!x.more.length) { t?.remove(); return; }
    if (!t) { t = document.createElement('span'); t.className = 'pr-more'; h.append(t); }
    t.textContent = `외 ${x.more.length}곳`;
  };
  const shown = () => [...pins.values()].filter((x) => !k || x.it.k === k);
  const restyle = () => { for (const x of pins.values()) { const lf = x.m.getElement()?.querySelector('.kk-lf'); lf?.classList.toggle('is-on', x.p.id === sel); x.m.setZIndexOffset(x.p.id === sel ? 2000 : 0); } tidy(); };
  // 겹침: 목록 순서(마감 빠른 순)대로 자리를 주고, 겹치는 핀은 작은 잎 점으로. 고른 핀은 늘 펼친다
  const tidy = () => {
    const boxes: DOMRect[] = [], cr = map.getContainer().getBoundingClientRect();
    const hit = (r: DOMRect) => boxes.some((b) => r.left < b.right + 4 && r.right > b.left - 4 && r.top < b.bottom + 4 && r.bottom > b.top - 4);
    const order = shown().sort((a, b) => Number(b.p.id === sel) - Number(a.p.id === sel));
    for (const x of order) x.m.getElement()?.querySelector('.kk-lf')?.classList.remove('is-dot');
    for (const x of order) {
      const lf = x.m.getElement()?.querySelector<HTMLElement>('.kk-lf'); if (!lf) continue;
      const r = lf.getBoundingClientRect(); if (!r.width) continue;
      // 화면 옆으로 잘리는 핀도 점으로(폰에서 수도권 전체를 볼 때: 가장 멀리 본 지도에서도 핀 글자가 다 들어가지 않는다)
      if (x.p.id !== sel && (hit(r) || r.right > cr.right - 4 || r.left < cr.left + 4)) { lf.classList.add('is-dot'); boxes.push(lf.getBoundingClientRect()); } else boxes.push(r);
    }
  };
  // 칩을 바꿀 땐 바뀌는 핀만 넣고 뺀다(모두 → 임대면 청약 핀만 빠지고 임대 핀은 그대로). 전부 지웠다 다시 올리면 남는 핀까지 번쩍였다(2026-12-07 공통 작업 '핀 깜빡임')
  const draw = () => {
    // 같은 자리끼리 묶어 대표 핀만 올린다(고른 핀이 있으면 그 핀이 대표). 목록 순서(마감 빠른 순)가 먼저
    const spots = new Map<string, P[]>();
    for (const x of shown().sort((a, b) => Number(b.p.id === sel) - Number(a.p.id === sel))) { const key = x.p.ll.join(','); spots.set(key, [...(spots.get(key) ?? []), x]); }
    const want = new Set<Leaflet.Marker>();
    for (const x of pins.values()) x.more = [];
    for (const g of spots.values()) { g[0].more = g.slice(1); want.add(g[0].m); }
    for (const x of pins.values()) { if (want.has(x.m)) { if (!marks.hasLayer(x.m)) x.m.addTo(marks); else paintMore(x); } else if (marks.hasLayer(x.m)) marks.removeLayer(x.m); }
    root.dataset.apk = k;
    requestAnimationFrame(tidy);
  };
  const fit = () => {
    const pts = shown().map((x) => x.m.getLatLng());
    if (!pts.length) { map.setView([37.53, 126.98], 10, { animate: false }); return; }
    if (pts.length === 1) { map.setView(pts[0], 13, { animate: false }); return; }
    map.fitBounds(L.latLngBounds(pts), LG.matches ? { paddingTopLeft: [60, 110], paddingBottomRight: [200, 60], maxZoom: 13, animate: false } : { paddingTopLeft: [24, 150], paddingBottomRight: [60, 120], maxZoom: 13, animate: false });
  };
  let touched = false;
  for (const ev of ['pointerdown', 'wheel', 'keydown']) map.getContainer().addEventListener(ev, () => { touched = true; }, { signal, passive: true });
  draw(); fit();
  map.on('zoomend moveend resize', tidy);

  const setK = (v: K) => {
    if (v === k) return;
    k = v; paintChips();
    if (sel && !shown().some((x) => x.p.id === sel)) { sel = ''; ctx.unpick?.(''); }
    const u = new URL(location.href); if (k) u.searchParams.set('k', k); else u.searchParams.delete('k');
    history.replaceState(history.state, '', u);
    draw(); fit();
    box.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus({ preventScroll: true });
  };
  box.addEventListener('click', (e) => { const b = (e.target as Element).closest<HTMLElement>('[data-apk]'); if (b) setK(b.dataset.apk as K); }, { signal });
  let me: Leaflet.Marker | null = null;
  ready = true;
  return {
    focus(_f: Focus) {},
    hover(key) { for (const x of pins.values()) x.m.getElement()?.querySelector('.kk-lf')?.classList.toggle('is-hov', !!key && x.it.id === key); },
    resize() { map.invalidateSize(); if (!touched) fit(); tidy(); }, // 손대기 전에는 지도 크기가 바뀔 때마다 모두 보이게 다시 맞춘다(폰 목록 → 지도)
    reveal() { fit(); tidy(); },
    // 목록 '지도'(줄 data-map-id = 공고 id) → 그 공고의 첫 핀으로 가서 카드
    select(key) {
      const x = [...pins.values()].find((q) => q.it.id === key); if (!x) return;
      if (k && x.it.k !== k) setK('');
      map.setView(x.m.getLatLng(), Math.max(map.getZoom(), 13), { animate: false });
      card(x.it, x.p, false);
    },
    me(pt) { me?.remove(); me = L.marker([pt.lat, pt.lng], { icon: meIcon(L), keyboard: false, interactive: false, zIndexOffset: 4000 }).addTo(map); map.flyTo([pt.lat, pt.lng], 12, { animate: !reduced() }); },
    destroy() { closeStack(); ac.abort(); map.off('zoomend moveend resize', tidy); ctl.remove(); releaseMap(map); /* 핀을 지우기 전에 releaseMap이 옛 핀 그림을 베낀다: 먼저 지우면 첫 화면으로 갈 때 지도가 비었다(2026-12-08 급한 사람 검사 PC → / 0.4~0.48초) */ marks.clearLayers(); delete root.dataset.apk; },
  };
}
