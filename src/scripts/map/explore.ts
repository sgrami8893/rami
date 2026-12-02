// 첫 화면 지도(2026-12-02 사용자 '여기 지도가 맘에 안 들어, 설계를 다시' → 와이어프레임 A '출퇴근 지도부터').
// - 처음: 지도 가운데 질문 칸 하나 '회사·학교가 어디예요?'. 뒤의 이름표는 옅게(시·군·구 이름만) 배경으로만.
// - 고르면: 동마다 지하철 출퇴근 어림 분을 글자로('18분'). 30분 안은 진하게, 31~60분은 옅게, 그보다 멀면 안 띄운다.
//   이름표를 누르면 그 동네 화면. 왼쪽 판(index.astro)은 'ex:result' 이벤트로 시간 순 목록을 그린다(순위·추천 아님, 사실 순서).
// - 출퇴근 곳은 이 브라우저 안에서만 계산한다(동네 찾기와 같은 kok-commute.ts). 주소에는 동네 찾기와 같은 모양의 id만(?to=).
// - 전월세 값은 띄우지 않는다(상시 원칙: 전월세 값은 전월세 메뉴에서만). 모양은 '글자만' 이름표(2026-12-02 시안 A).
import type Leaflet from 'leaflet';
import type { Ctx, Layer, Focus } from './shell.ts';
import { createMap, releaseMap, esc, placeLabels, meIcon, reduced } from './base.ts';
import { netFail, toast } from '../ui/toast.ts';
import { dv } from '../dv.ts';
import { loadSubway, fromPlace, km, type Subway } from '../kok-commute.ts';
import { jusoFind, geocode, roadShort, OURS, type Juso } from '../addr-search.ts';

type Sg = [number, number, string, string | null];
type Dg = [number, number, string, string | null, string | null, string];
type Place = { n: string; sub: string; ll: [number, number]; id: string };
export type ExRow = { n: string; sg: string; min: number; walk: boolean; href: string | null; ll: [number, number] };
export type ExResult = { name: string; id: string; rows: ExRow[] } | null;
const Z_DONG = 12;
const NEAR = 30, FAR = 60;
/** 글자 없이 한 번에 고르는 업무 지역 역(동네 찾기 QUICK과 같은 목록: 특정 동네를 꼽는 게 아니라 '회사 있는 곳' 바로 고르기) */
export const QUICK = ['강남역', '여의도역', '시청역', '광화문역', '판교역', '가산디지털단지역'];

export async function mount(ctx: Ctx): Promise<Layer> {
  const { L, map } = await createMap(ctx.canvas);
  const ac = new AbortController();
  const { signal } = ac;
  map.setView([37.53, 126.98], 11, { animate: false });
  const lbl = L.layerGroup().addTo(map);
  let idx: { sgg: Sg[]; dong: Dg[] } | null = null;
  let sub: Subway | null = null;
  let places: Place[] = [];
  let cur: { place: Place; mins: (number | null)[]; walk: boolean[] } | null = null;
  let dest: Leaflet.Marker | null = null;
  const go = (href: string) => void import('../soft-nav.ts').then((m) => m.navigate(new URL(href, location.href)));

  // ── 질문 칸(지도 가운데, 고른 뒤엔 위쪽 작은 줄로) ──
  const box = L.DomUtil.create('div', 'ex-ask', map.getContainer());
  L.DomEvent.disableClickPropagation(box); L.DomEvent.disableScrollPropagation(box);
  box.innerHTML = `<form class="ex-q" role="search"><h2 class="ex-h">회사·학교가 어디예요?</h2>
    <p class="ex-s">역이나 건물 이름으로 찾으면 동네마다 지하철 출퇴근 시간이 지도에 나와요.</p>
    <label class="ex-in"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><span class="sr-only">회사나 학교 건물 이름, 주소, 역이나 동 이름</span><input type="search" autocomplete="off" placeholder="건물 이름·주소·역 (예: 강남역)" /></label>
    <div class="ex-hits" role="group" aria-label="찾은 곳" hidden></div>
    <div class="ex-quick" role="group" aria-label="바로 고르기">${QUICK.map((n) => `<button type="button" data-quick="${esc(n)}">${esc(n)}</button>`).join('')}</div>
    <p class="ex-note">넣은 곳은 이 화면 주소에만 남고, 어디에도 저장·전송하지 않아요.</p><a class="ex-first" href="/guide/first/">처음 집 구한다면 · 계약 전에 볼 것 10걸음<span aria-hidden="true">›</span></a></form>
    <div class="ex-cur" hidden><span></span><button type="button" data-ex-reset>다른 곳</button></div>`;
  const q = box.querySelector<HTMLInputElement>('input')!, hits = box.querySelector<HTMLElement>('.ex-hits')!;
  box.querySelector('form')!.addEventListener('submit', (e) => { e.preventDefault(); hits.querySelector<HTMLButtonElement>('button')?.click(); });

  // ── 찾기: 역·동은 바로, 건물·주소는 행안부 주소 검색(동네 찾기와 같은 방식) ──
  let addrs: Juso[] = [], aTimer = 0, aSeq = 0;
  const find = () => {
    const raw = q.value.trim(), s = raw.replace(/\s+/g, '').replace(/역$/, '');
    clearTimeout(aTimer); const my = ++aSeq;
    if (!s) { hits.hidden = true; hits.innerHTML = ''; addrs = []; return; }
    const f = places.filter((p) => p.n.replace(/\s/g, '').includes(s) || `${p.sub}${p.n}`.replace(/\s/g, '').includes(s))
      .sort((a, b) => Number(!a.n.startsWith(s)) - Number(!b.n.startsWith(s)) || Number(a.id[0] !== 's') - Number(b.id[0] !== 's')).slice(0, /\d/.test(raw) ? 3 : 5);
    const local = f.map((p) => `<button type="button" data-id="${esc(p.id)}"><b>${esc(p.n)}</b><span>${esc(p.sub)}</span></button>`).join('');
    const paint = (more: string, msg = '') => { hits.hidden = false; hits.innerHTML = local + more || `<p>${msg || '찾는 곳이 없어요. 가까운 역이나 도로명 주소(예: 테헤란로 152)로 찾아 주세요.'}</p>`; };
    paint('', places.length ? '찾는 중이에요.' : '찾을 곳을 불러오는 중이에요.');
    if (raw.length < 2 || !document.getElementById('v-sheet')?.dataset.juso) { if (!local) paint(''); return; }
    aTimer = window.setTimeout(async () => {
      const got = await jusoFind(raw.replace(/[%=><[\]]/g, ''));
      if (my !== aSeq) return;
      addrs = got.list.filter((a) => OURS.test(a.siNm)).slice(0, 5);
      paint(addrs.map((a, i) => `<button type="button" data-addr="${i}"><b>${esc(a.bdNm && !/^\d/.test(a.bdNm) ? a.bdNm : roadShort(a))}</b><span>${esc(`${a.sggNm} ${roadShort(a)}`)}</span></button>`).join(''), got.err === 'net' ? '주소 검색 서버에 연결하지 못했어요. 역이나 동 이름으로 찾아 주세요.' : '');
    }, 350);
  };
  q.addEventListener('input', find, { signal });
  hits.addEventListener('click', async (e) => {
    const t = e.target as Element;
    const bi = t.closest<HTMLButtonElement>('button[data-id]');
    if (bi) { const p = places.find((x) => x.id === bi.dataset.id); if (p) choose(p); return; }
    const ba = t.closest<HTMLButtonElement>('button[data-addr]'), a = ba && addrs[Number(ba.dataset.addr)];
    if (!a || !ba) return;
    const name = a.bdNm && !/^\d/.test(a.bdNm) ? a.bdNm : roadShort(a);
    ba.querySelector('span')!.textContent = '위치 찾는 중…';
    const ll = await geocode(a.jibunAddr);
    if (!ll) { toast('이 주소의 위치를 찾지 못했어요. 가까운 역이나 동 이름으로 찾아 주세요.'); find(); return; }
    const r: [number, number] = [Math.round(ll[0] * 1000) / 1000, Math.round(ll[1] * 1000) / 1000];
    choose({ n: name, sub: `${a.sggNm} ${roadShort(a)}`, ll: r, id: `a${r[0].toFixed(3)},${r[1].toFixed(3)},${name}` });
  }, { signal });
  box.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLButtonElement>('[data-quick]');
    if (b) { const p = places.find((x) => x.n === b.dataset.quick); if (p) choose(p); else toast('역 자료를 불러오는 중이에요. 잠시 뒤 다시 눌러 주세요.'); return; }
    if ((e.target as Element).closest('[data-ex-reset]')) reset();
  }, { signal });

  // ── 출퇴근 계산(브라우저 안) ──
  const setUrl = (id: string) => { const u = new URL(location.href); if (id) u.searchParams.set('to', id); else u.searchParams.delete('to'); history.replaceState(history.state, '', u); };
  const emit = () => {
    let detail: ExResult = null;
    if (cur && idx) {
      const rows: ExRow[] = [];
      idx.dong.forEach((d, i) => { const m = cur!.mins[i]; if (m != null && m <= FAR) rows.push({ n: d[2], sg: d[5], min: m, walk: cur!.walk[i], href: d[4], ll: [d[0], d[1]] }); });
      rows.sort((a, b) => a.min - b.min || a.n.localeCompare(b.n, 'ko'));
      detail = { name: cur.place.n, id: cur.place.id, rows };
    }
    document.dispatchEvent(new CustomEvent<ExResult>('ex:result', { detail }));
  };
  const choose = (p: Place) => {
    if (!sub || !idx) { toast('지하철 자료를 불러오는 중이에요. 잠시 뒤 다시 골라 주세요.'); return; }
    const f = fromPlace(sub, p.ll);
    const mins: (number | null)[] = [], walk: boolean[] = [];
    for (const d of idx.dong) { const r = f([d[0], d[1]]); mins.push(r.min); walk.push('walk' in r && r.walk); }
    cur = { place: p, mins, walk };
    q.value = ''; find(); setUrl(p.id);
    box.classList.add('is-done');
    box.querySelector<HTMLElement>('.ex-cur')!.hidden = false;
    box.querySelector<HTMLElement>('.ex-cur span')!.innerHTML = `<b>${esc(p.n)}</b>까지 지하철 어림`;
    dest?.remove();
    dest = L.marker(p.ll, { keyboard: false, interactive: false, zIndexOffset: 3000, icon: L.divIcon({ className: 'ex-dest-wrap', iconSize: [0, 0], html: `<span class="ex-dest"><i></i><b>${esc(p.n)}</b></span>` }) }).addTo(map);
    map.flyTo(p.ll, Z_DONG, { animate: !reduced() });
    emit(); void draw();
  };
  const reset = () => {
    cur = null; dest?.remove(); dest = null; setUrl('');
    box.classList.remove('is-done'); box.querySelector<HTMLElement>('.ex-cur')!.hidden = true;
    emit(); void draw(); q.focus();
  };
  document.addEventListener('ex:reset', reset, { signal });

  // ── 이름표 ──
  const label = (name: string, line: string | null, ll: [number, number], cls: string, aria: string, onClick: () => void) => {
    const m = L.marker(ll, { keyboard: true, title: '', icon: L.divIcon({ className: 'mv-lbl-wrap ex-wrap', iconSize: [0, 0], html: `<span class="ex-lbl ${cls}"><b>${esc(name)}</b>${line ? `<s>${esc(line)}</s>` : ''}</span>` }) });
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
    const z = map.getZoom(), v = map.getBounds().pad(0.1), size = map.getSize();
    // 폰은 지도 위쪽에 검색 칸이 떠 있어 그 밑에 깔리는 이름표는 놓지 않는다
    const top = matchMedia('(max-width: 1023px)').matches ? 72 : 2;
    const gap = cur ? 6 : z < Z_DONG ? 10 : 8;
    const items: { el: HTMLElement; x: number; y: number; w: number; h: number }[] = [];
    // 가운데 질문 칸 자리는 비워 둔다(이름표가 칸 밑에 깔려 어수선하지 않게)
    const bx = box.getBoundingClientRect(), cr = map.getContainer().getBoundingClientRect();
    if (bx.width) items.push({ el: document.createElement('i'), x: bx.left - cr.left + bx.width / 2, y: bx.top - cr.top + bx.height / 2, w: bx.width + 8, h: bx.height + 8 });
    // 출퇴근 곳 핀 자리도 비워 둔다(이름표가 핀을 덮지 않게)
    const de = dest?.getElement()?.querySelector('.ex-dest')?.getBoundingClientRect();
    if (de?.width) items.push({ el: document.createElement('i'), x: de.left - cr.left + de.width / 2, y: de.top - cr.top + de.height / 2, w: de.width + 12, h: de.height + 12 });
    const push = (el: HTMLElement | null, ll: [number, number]) => { if (!el) return; const p = map.latLngToContainerPoint(ll); const w = el.offsetWidth, h = el.offsetHeight; if (p.x - w / 2 < 2 || p.x + w / 2 > size.x - 2 || p.y - h < top) { (el.parentElement ?? el).style.visibility = 'hidden'; return; } items.push({ el: el.parentElement ?? el, x: p.x, y: p.y - h / 2, w: w + gap * 2, h: h + gap * 2 }); };
    if (cur) {
      // 출퇴근 지도: 가까운 동부터 놓고 겹치면 숨긴다. 60분 넘거나 역이 멀면 안 띄운다
      const list = idx!.dong.map((d, i) => ({ d, m: cur!.mins[i], w: cur!.walk[i] })).filter((x) => x.m != null && x.m <= FAR && v.contains([x.d[0], x.d[1]])).sort((a, b) => a.m! - b.m!);
      for (const { d, m, w } of list) {
        const t = `${w ? '걸어서 ' : ''}${m}분`;
        push(label(d[2], t, [d[0], d[1]], m! <= NEAR ? 'is-near' : 'is-far', `${d[2]}, ${cur.place.n}까지 ${w ? '걸어서' : '지하철'} 약 ${m}분${d[4] ? '. 동네 화면 보기' : ''}`, () => { if (d[4]) go(d[4]); else map.flyTo([d[0], d[1]], Math.max(map.getZoom(), 14), { animate: !reduced() }); }), [d[0], d[1]]);
      }
    } else if (z < Z_DONG) {
      // 고르기 전: 시·군·구 이름만 옅게(배경). 누르면 그 시·군·구로 확대
      for (const s of idx!.sgg.filter((s) => v.contains([s[0], s[1]]))) push(label(s[2], null, [s[0], s[1]], 'is-plain', `${s[2]}. 눌러서 확대`, () => map.flyTo([s[0], s[1]], Z_DONG + 1, { animate: !reduced() })), [s[0], s[1]]);
    } else {
      // 고르기 전 가까이: 동 이름 + 좋은 점 한 줄(전처럼)
      const mid = size.divideBy(2);
      const list = idx!.dong.filter((d) => v.contains([d[0], d[1]])).map((d) => ({ d, k: (d[3] ? 0 : 1e6) + map.latLngToContainerPoint([d[0], d[1]]).distanceTo(mid) })).sort((a, b) => a.k - b.k);
      for (const { d } of list) push(label(d[2], d[3], [d[0], d[1]], d[3] ? '' : 'is-plain', `${d[2]}${d[3] ? `, ${d[3]}` : ''}${d[4] ? '. 동네 화면 보기' : ''}`, () => { if (d[4]) go(d[4]); else map.flyTo([d[0], d[1]], Math.max(map.getZoom(), 14), { animate: !reduced() }); }), [d[0], d[1]]);
    }
    placeLabels(items);
  };
  map.on('zoomend moveend', () => void draw());
  await draw();

  // ── 찾을 곳(역·동) 불러오기 + 주소의 ?to= 되살리기 ──
  places = idx!.dong.map((d) => ({ n: d[2], sub: d[5], ll: [d[0], d[1]] as [number, number], id: `a${d[0].toFixed(3)},${d[1].toFixed(3)},${d[2]}` }));
  loadSubway().then((g) => {
    sub = g;
    const seen: Place[] = [];
    g.s.forEach((s) => {
      const p0 = seen.find((p) => p.n === `${s[0]}역` && km(p.ll, [s[2], s[3]]) < 0.8);
      if (p0) { if (!p0.sub.includes(s[1])) p0.sub += ` · ${s[1]}`; return; }
      seen.push({ n: `${s[0]}역`, sub: s[1], ll: [s[2], s[3]], id: `s${s[0]}@${s[2].toFixed(3)}` });
    });
    places = [...seen, ...places];
    if (q.value) find();
    const to = new URLSearchParams(location.search).get('to') ?? '';
    let p = places.find((x) => x.id === to) ?? null;
    const am = !p && to.match(/^a(-?\d+\.\d+),(-?\d+\.\d+),(.+)$/);
    if (am) p = { n: am[3], sub: '', ll: [Number(am[1]), Number(am[2])], id: to };
    if (p) choose(p); else emit();
  }).catch(() => toast('지하철 자료를 불러오지 못했어요. 잠시 뒤 다시 시도해 주세요.'));

  let me: Leaflet.Marker | null = null;
  return {
    focus(_f: Focus) {},
    hover() {},
    resize() { map.invalidateSize(); },
    me(pt) { me?.remove(); me = L.marker([pt.lat, pt.lng], { icon: meIcon(L), keyboard: false, interactive: false, zIndexOffset: 4000 }).addTo(map); map.flyTo([pt.lat, pt.lng], 14, { animate: !reduced() }); },
    destroy() { ac.abort(); box.remove(); dest?.remove(); document.dispatchEvent(new CustomEvent<ExResult>('ex:result', { detail: null })); releaseMap(map); },
  };
}
