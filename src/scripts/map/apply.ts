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

type K = '' | 'r' | 'a';
type P = { it: ApItem; p: ApPin; m: Leaflet.Marker };
const WORD = { r: '임대', a: '청약' } as const;

export async function mount(ctx: Ctx): Promise<Layer> {
  const { L, map } = await createMap(ctx.canvas);
  const ac = new AbortController(), signal = ac.signal;
  const root = document.documentElement;
  const marks = L.layerGroup().addTo(map);
  const pins = new Map<string, P>();
  let sel = '';
  let k: K = ((new URLSearchParams(location.search).get('k') ?? '') as K);
  if (k !== 'r' && k !== 'a') k = '';

  // ---- 칩 줄 ----
  const box = document.createElement('div');
  box.className = 'leaflet-control mv-seg kd-mseg ap-seg'; box.setAttribute('role', 'group'); box.setAttribute('aria-label', '지도와 목록에서 볼 것');
  const paintChips = () => { box.innerHTML = ([['', '모두'], ['r', '임대'], ['a', '청약']] as const).map(([v, t]) => `<button type="button" data-apk="${v}" aria-pressed="${v === k}">${t}</button>`).join(''); };
  paintChips();
  L.DomEvent.disableClickPropagation(box); L.DomEvent.disableScrollPropagation(box);
  const Ctl = L.Control.extend({ onAdd: () => box });
  const ctl = new Ctl({ position: 'topleft' }).addTo(map);

  let items: ApItem[] = [];
  try { const r = await fetch(dv('/geo/apply.json'), { signal }); if (r.ok) items = ((await r.json()) as { items: ApItem[] }).items; } catch { /* 목록은 쪽에 있으니 지도만 빈 채로 */ }
  if (signal.aborted) return { focus() {}, hover() {}, resize() {}, destroy() {} };

  const pinHtml = (it: ApItem, p: ApPin, on: boolean) => `<span class="kk-lf ${it.k === 'r' ? 'pr-lf' : 'ap-lf'}${on ? ' is-on' : ''}"><span class="kk-lfi"><span class="kk-h"><span class="kk-h1">${WORD[it.k]} · ${esc(p.nm)}</span></span><b class="kk-v">${esc(p.v)}</b><small class="kk-s">${esc(p.s)}</small></span><em class="pr-tag">${esc(tagOf(it.b, it.e))}</em></span>`;
  const card = (it: ApItem, p: ApPin, kb: boolean) => {
    sel = p.id; restyle();
    document.querySelectorAll<HTMLElement>('#apply [data-map-id]').forEach((li) => li.classList.toggle('is-sel', li.dataset.mapId === it.id));
    ctx.pick({ key: p.id, title: p.nm, detail: (body) => {
      body.innerHTML = `<p class="pr-k">${WORD[it.k]}${p.note ? ` · ${esc(p.note)}` : ''}</p>
        ${p.rows.length ? `<table class="pr-t"><thead><tr><th scope="col">넓이</th><th scope="col">${it.k === 'r' ? '보증금 · 월세' : '분양가'}</th></tr></thead><tbody>${p.rows.map(([a, v]) => `<tr><td>${esc(a)}</td><td>${esc(v)}</td></tr>`).join('')}</tbody></table><p class="pr-tn">${it.k === 'r' ? '기본형 금액이에요. 보증금을 더 내면 월세가 줄어드는 전환도 돼요.' : '공고에 적힌 형별 가장 높은 분양가예요. 층·옵션에 따라 달라요.'}</p>` : '<p class="pr-tn">금액 자료가 아직 없어요. 공고에서 확인해 주세요.</p>'}
        <p class="pr-nt"><b>${esc(stateOf(it.b, it.e))} 접수</b>${it.nm !== p.nm ? ` · ${esc(it.nm)}` : ''}</p>
        ${p.approx ? '<p class="pr-tn">지도 자리는 그 동 가운데쯤이에요. 정확한 자리는 공고에 있어요.</p>' : ''}
        <p class="pr-ft"><span>자료: ${it.k === 'r' ? '마이홈포털(국토교통부)' : '청약홈(한국부동산원)'}</span>${it.url ? `<a href="${esc(it.url)}" target="_blank" rel="noopener">공고 보기 ↗<span class="sr-only">(새 창)</span></a>` : ''}</p>`;
    } }, kb);
  };

  // 같은 자리(같은 동 가운데)에 둘 이상이면 옆으로 조금씩 벌린다
  const seen = new Map<string, number>();
  for (const it of items) for (const p of it.pins) {
    const key = p.ll.join(','), n = seen.get(key) ?? 0; seen.set(key, n + 1);
    const ll: [number, number] = n ? [p.ll[0] - 0.0012 * n, p.ll[1] + 0.003 * n] : p.ll;
    const m = L.marker(ll, { keyboard: true, title: '', riseOnHover: true, icon: L.divIcon({ className: 'ap-wrap', iconSize: [0, 0], html: pinHtml(it, p, false) }) });
    m.on('click', (e) => { L.DomEvent.stopPropagation(e); card(it, p, (e as Leaflet.LeafletMouseEvent).originalEvent instanceof KeyboardEvent); });
    m.on('mouseover', () => ctx.hovered(it.id)); m.on('mouseout', () => ctx.hovered(null));
    m.on('add', () => { const el = m.getElement(); el?.setAttribute('role', 'button'); el?.setAttribute('aria-label', `${WORD[it.k]} ${p.nm}, ${p.v}, ${stateOf(it.b, it.e)} 접수`); });
    pins.set(p.id, { it, p, m });
  }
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
    const want = new Set(shown().map((x) => x.m));
    for (const x of pins.values()) { if (want.has(x.m)) { if (!marks.hasLayer(x.m)) x.m.addTo(marks); } else if (marks.hasLayer(x.m)) marks.removeLayer(x.m); }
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
    destroy() { ac.abort(); map.off('zoomend moveend resize', tidy); ctl.remove(); marks.clearLayers(); delete root.dataset.apk; releaseMap(map); },
  };
}
