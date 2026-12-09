// 새 첫 화면(/start/, 숨겨 둔 화면): 상황 고르기 → 내 사정 → 결과. 설계도 '새 기획' 새-1·새-2.
// 지도는 동네 찾기와 같은 길을 쓴다(html[data-kok], kok:counts·kok:info·kok:go, map/rent.ts). 판정·추천 말 없음, 조건에 맞는 순서만.
import { dv } from './dv.ts';
import { announce } from './copy.ts';
import { toast, josa as josaOf } from './ui/toast.ts';
const josa = (w: string) => josaOf(w, '을', '를');
import { countIn, KOK, type KokHist, type KokType } from '../../scripts/lib/kok-hist.ts';
import { loadSubway, fromPlace, km, type Subway } from './kok-commute.ts';
import { loadBus, fromPlaceTransit, type Bus } from './kok-transit.ts';
import { naverLand, isPhoneUA } from '../lib/naver-land.ts';
import { easy } from '../lib/money.ts';
import { NICK } from '../lib/station-nick.ts';
import { jusoFind, geocode, roadShort, OURS, type Juso } from './addr-search.ts';
const CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
const choOf = (t: string) => [...t].map((c) => { const k = c.charCodeAt(0) - 0xac00; return k >= 0 && k < 11172 ? CHO[Math.floor(k / 588)] : c; }).join('');
const won = (v: number) => easy(v);

type Med = [number | null, number, number | null, number | null, number];
type Row = [string, string, string, string, string, [Med, Med, Med, Med?], (number | null)[], unknown, unknown, [number, number] | null];
type Hist = { from: string; to: string; d: Record<string, Partial<Record<KokType, KokHist>>> };
type Place = { n: string; sub: string; ll: [number, number]; id: string; k?: string };
type Hit = { r: Row; min: number; mid: number | null; dep: number | null; n: number };

const TN: Record<string, string> = { h: '원룸·다가구', v: '빌라', o: '오피스텔' };
const LAND_T: Record<string, number> = { v: 0, o: 1, h: 3 };
const MIN_DEALS = 5, PAGE = 8, MOVE_COST = 100; // 이사비·수수료 어림(만 원)
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const getJSON = <T,>(u: string) => fetch(dv(u)).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json() as Promise<T>; });
const r5 = (v: number) => Math.max(10, Math.round(v / KOK.W_MSTEP) * KOK.W_MSTEP);
/** 모아 둔 돈에서 이사비를 빼고, 계약 자료의 보증금 칸(100만 원)에 맞춰 내림 */
export const depOf = (save: number) => Math.max(0, Math.floor((save - MOVE_COST) / KOK.W_DSTEP) * KOK.W_DSTEP);
/** 내 돈 안 계약만 줄 세운 한가운데: [보증금, 월세](만 원, 칸 위쪽 끝 값이라 '쯤'). 계약이 없으면 null */
export function midIn(h: KokHist | undefined, dep: number, mon: number): [number, number] | null {
  if (!h) return null;
  const ds: [number, number][] = [], ms: [number, number][] = []; let n = 0;
  for (let i = 0; i < h.w.length; i += 3) { const d = h.w[i] * KOK.W_DSTEP, m = h.w[i + 1] * KOK.W_MSTEP, c = h.w[i + 2]; if (d <= dep && m <= mon) { ds.push([d, c]); ms.push([m, c]); n += c; } }
  if (!n) return null;
  const mid = (a: [number, number][]) => { a.sort((x, y) => x[0] - y[0]); let k = 0; for (const [v, c] of a) { k += c; if (k * 2 >= n) return v; } return a[a.length - 1][0]; };
  return [mid(ds), mid(ms)];
}
const html = document.documentElement.dataset;

function mount(root: HTMLElement) {
  const $ = <T extends HTMLElement = HTMLElement>(s: string) => root.querySelector<T>(s)!;
  const $$ = <T extends HTMLElement = HTMLElement>(s: string) => [...root.querySelectorAll<T>(s)];
  const st = { sit: '', to: '', pay: 230, mon: 0, save: 800, t: root.querySelector('[data-t="h"]') ? 'h' : 'v', min: 30, res: false, show: PAGE, focus: '' };
  let rows: Row[] = [], hist: Hist | null = null, sub: Subway | null = null, bus: Bus | null = null, places: Place[] = [], place: Place | null = null, monTouched = false;

  const step = (k: 'pick' | 'form' | 'res') => { for (const s of $$('[data-st]')) s.hidden = s.dataset.st !== k; };
  const save = () => {
    const q = new URLSearchParams();
    if (st.sit) q.set('s', st.sit);
    if (st.sit === 'first') { if (place) q.set('to', place.id); q.set('pay', String(st.pay)); q.set('mon', String(st.mon)); q.set('save', String(st.save)); q.set('t', st.t); q.set('min', String(st.min)); if (st.res) q.set('r', '1'); }
    history.replaceState(null, '', `${location.pathname}${q.size ? `?${q}` : ''}`);
  };
  const press = (sel: string, on: (b: HTMLButtonElement) => boolean) => { for (const b of $$<HTMLButtonElement>(sel)) b.setAttribute('aria-pressed', String(on(b))); };

  const paintForm = () => {
    $('.st-sel-t').textContent = root.querySelector<HTMLElement>(`[data-sit="${st.sit}"]`)?.textContent ?? '';
    for (const f of $$('[data-form]')) f.hidden = f.dataset.form !== (st.sit === 'first' ? 'first' : 'soon');
    const lo = r5(st.pay / 4), hi = r5(st.pay / 3);
    if (!monTouched) st.mon = hi;
    $<HTMLInputElement>('#st-mon').value = String(st.mon);
    $('[data-hint-pay]').textContent = st.pay > 0 ? `집에 쓰는 돈은 보통 월급의 4분의 1에서 3분의 1이에요. ${lo}만~${hi}만 원이라 ${hi}만 원으로 채워 뒀어요. 고쳐도 돼요.` : '';
    const dep = depOf(st.save);
    $('[data-hint-save]').textContent = dep > 0 ? `이사비와 수수료로 ${MOVE_COST}만 원쯤 빼고, 보증금 ${dep.toLocaleString('ko-KR')}만 원까지인 계약을 볼게요.` : '보증금이 거의 없는 계약만 볼게요. 모아 둔 돈이 늘면 볼 수 있는 방이 늘어요.';
    press('[data-t]', (b) => b.dataset.t === st.t); press('[data-min]', (b) => Number(b.dataset.min) === st.min); press('[data-quick]', (b) => b.dataset.quick === place?.n);
    const cur = $('[data-st-cur]'); cur.hidden = !place; cur.innerHTML = place ? `<b>${esc(place.n)}</b>${place.sub ? ` <span>${esc(place.sub)}</span>` : ''} 까지 걸리는 시간으로 볼게요.` : '';
  };

  const commute = (to: [number, number]) => {
    if (!sub) return null;
    const f = bus ? fromPlaceTransit(sub, bus, to) : fromPlace(sub, to);
    return (from: [number, number]) => f(from).min;
  };
  const find = (dep: number, mon: number, min: number): Hit[] => {
    if (!place) return [];
    const c = commute(place.ll); if (!c) return [];
    const out: Hit[] = [];
    for (const r of rows) {
      if (!r[9] || km(r[9], place.ll) > min * 0.9) continue; // 너무 먼 동은 세지 않음(한 시간에 갈 수 없는 거리)
      const [n] = countIn(hist?.d[r[0]]?.[st.t as KokType], 'w', dep, mon);
      if (n < MIN_DEALS) continue;
      const m = c(r[9]); if (m === null || m > min) continue;
      const mi = midIn(hist?.d[r[0]]?.[st.t as KokType], dep, mon);
      out.push({ r, min: m, mid: mi?.[1] ?? null, dep: mi?.[0] ?? null, n });
    }
    return out.sort((a, b) => (a.mid ?? 1e9) - (b.mid ?? 1e9) || a.min - b.min);
  };

  let hits: Hit[] = [];
  const toMap = () => {
    const on: Record<string, number> = {}, lab: Record<string, string> = {}, pts: Record<string, [number, number, string]> = {};
    for (const h of hits) { on[h.r[0]] = h.n; lab[h.r[0]] = `${h.dep === null ? '' : `${easy(h.dep)}/`}${h.mid ?? '–'}만 · ${h.min}분`; }
    for (const h of hits.slice(0, PAGE)) pts[h.r[0]] = [h.r[9]![0], h.r[9]![1], h.r[1]];
    html.kok = '1'; html.kokPick = ''; html.kokLine = '1';
    const info = { lab, top: st.focus ? [st.focus] : [], dest: place ? { ll: place.ll, n: place.n } : null, pts };
    (window as unknown as { __kok?: unknown }).__kok = { hit: on, info };
    document.dispatchEvent(new CustomEvent('kok:info', { detail: info })); // 고른 동(top)을 먼저 알리고, counts가 경계선을 다시 칠한다
    document.dispatchEvent(new CustomEvent('kok:counts', { detail: on }));
  };
  const landOf = (h: Hit) => naverLand(LAND_T[st.t], h.r[9]![0], h.r[9]![1], isPhoneUA());
  const paintRes = () => {
    const dep = depOf(st.save), depT = dep > 0 ? `보증금 ${dep.toLocaleString('ko-KR')}만 원` : '보증금 거의 없이';
    hits = find(dep, st.mon, st.min);
    if (!hits.some((h) => h.r[0] === st.focus)) st.focus = hits[0]?.r[0] ?? '';
    $('.st-one-t').textContent = hits.length
      ? `${depT}, 월세 ${st.mon}만 원까지로 갈 수 있는 동네가 ${hits.length}곳이에요.`
      : `${depT}, 월세 ${st.mon}만 원까지로 ${place!.n}까지 ${st.min}분 안인 동네를 찾지 못했어요.`;
    $('.st-one-s').textContent = `${place!.n}까지 ${st.min}분 안이고, 지난 1년에 이 돈 안에서 ${TN[st.t]} 월세 계약이 ${MIN_DEALS}건 넘게 있던 동네예요.${hist?.to ? ` ${hist.to.replace('-', '년 ').replace(/^(\d+년 )0?/, '$1')}월까지.` : ''}`;
    const fh = hits.find((h) => h.r[0] === st.focus), land = $<HTMLAnchorElement>('[data-st-land]');
    land.hidden = !fh; if (fh) { land.href = landOf(fh); land.firstChild!.textContent = `${fh.r[1]} 방을 매물 앱에서 찾기`; }
    $('[data-st-sort]').textContent = hits.length ? `월세가 낮은 순서 · ${TN[st.t]} · 내 돈 안에서 된 계약만 봤어요` : '';
    $('.st-list').innerHTML = hits.slice(0, st.show).map((h) => `<li class="st-it${h.r[0] === st.focus ? ' is-on' : ''}"><button type="button" data-code="${h.r[0]}"><span class="st-it-h"><b>${esc(h.r[1])}</b><small>${esc(h.r[3])}</small><em>${h.min}분</em></span><span class="st-it-s">보증금 ${h.dep === null ? '–' : won(h.dep)} · 월세 ${h.mid ?? '–'}만쯤</span><span class="st-it-s">내 돈 안에서 계약 ${h.n}건의 보통 값</span></button></li>`).join('');
    $<HTMLButtonElement>('[data-st-more]').hidden = hits.length <= st.show;
    // 조금 풀면 되는 곳: 한 가지만 풀었을 때 늘어나는 동네 수(조건은 바꾸지 않음)
    const base = new Set(hits.map((h) => h.r[0])), loose: string[] = [];
    const add = (label: string, list: Hit[]) => { const more = list.filter((h) => !base.has(h.r[0])); if (more.length) loose.push(`<li><b>${esc(label)}</b> ${more.length}곳이 더 있어요 <small>${more.slice(0, 3).map((h) => esc(h.r[1])).join(', ')}${more.length > 3 ? ' 등' : ''}</small></li>`); };
    add(`월세를 ${st.mon + 10}만 원으로 올리면`, find(dep, st.mon + 10, st.min));
    if (st.min < 60) add(`회사까지 ${st.min + 15}분으로 풀면`, find(dep, st.mon, st.min + 15));
    const up = (Math.floor(dep / 500) + 1) * 500; add(`보증금을 ${up.toLocaleString('ko-KR')}만 원으로 올리면`, find(up, st.mon, st.min));
    $('.st-loose').hidden = !loose.length; $('.st-loose-l').innerHTML = loose.join('');
    toMap();
  };
  const go = () => {
    if (!sub) { toast('동네 숫자를 불러오고 있어요. 잠시 뒤 다시 눌러 주세요.'); return; }
    if (!place) { toast('회사나 학교와 가까운 역을 먼저 골라 주세요.'); $('#st-q').focus(); return; }
    if (!sub) { toast('지하철 자료를 불러오고 있어요. 잠시 뒤 다시 눌러 주세요.'); return; }
    st.res = true; st.show = PAGE; step('res'); paintRes(); save();
    html.kokAt = `${place.ll[0]},${place.ll[1]},13`;
    const pts = [place.ll, ...hits.slice(0, PAGE).map((h) => h.r[9]!)];
    document.dispatchEvent(new CustomEvent(pts.length > 1 ? 'kok:fit' : 'kok:go', { detail: pts.length > 1 ? pts : { ll: place.ll, z: 13 } }));
    root.scrollIntoView({ block: 'start' }); (document.scrollingElement ?? document.documentElement).scrollTop = 0; document.getElementById('main')?.scrollTo?.(0, 0);
  };
  const choose = (p: Place) => { place = p; st.to = p.id; addrs = []; $('#st-hits').hidden = true; $('#st-hits').innerHTML = ''; $<HTMLInputElement>('#st-q').value = ''; paintForm(); save(); announce(`${p.n}${josa(p.n)} 오가는 곳으로 정했어요.`); };
  // 지금 사이트 동네 찾기와 같은 찾기(kok-page.ts): 역·동은 바로(초성도), 건물·주소는 행안부 주소 검색 → 고르면 그때만 좌표를 한 번 받는다
  let addrs: Juso[] = [], aTimer = 0, aSeq = 0;
  const bdName = (a: Juso) => (a.bdNm && a.bdNm.trim().length >= 2 && !/^\d/.test(a.bdNm) ? a.bdNm.trim() : roadShort(a));
  const findPlace = () => {
    const q = $<HTMLInputElement>('#st-q'), hits = $('#st-hits');
    const raw = q.value.trim(), s = raw.replace(/\s+/g, '').replace(/역$/, '');
    clearTimeout(aTimer); const my = ++aSeq;
    if (!s) { hits.hidden = true; hits.innerHTML = ''; addrs = []; return; }
    if (!places.length) { hits.hidden = false; hits.innerHTML = '<p>찾을 곳을 불러오는 중이에요.</p>'; return; }
    const ch = /^[ㄱ-ㅎ]+$/.test(s);
    const f = places.filter((p) => ch ? choOf(p.n.replace(/\s/g, '')).includes(s) : p.n.includes(s) || `${p.sub}${p.n}`.replace(/\s/g, '').includes(s) || !!p.k?.includes(s))
      .sort((a, b) => Number(!a.n.startsWith(s)) - Number(!b.n.startsWith(s)) || Number(a.id[0] !== 's') - Number(b.id[0] !== 's')).slice(0, /\d/.test(raw) ? 3 : 6);
    const local = f.map((p) => `<button type="button" data-id="${esc(p.id)}"><b>${esc(p.n)}</b><span>${esc(p.sub)}</span></button>`).join('');
    const paint = (more: string, msg = '') => { hits.hidden = false; hits.innerHTML = local + more || `<p>${msg || '찾는 곳이 없어요. 회사가 있는 건물 이름, 가까운 역, 도로명 주소(예: 테헤란로 152)로 찾아 주세요.'}</p>`; };
    paint('', '찾는 중이에요.');
    if (raw.length < 2 || !document.getElementById('v-sheet')?.dataset.juso) { if (!local) paint(''); return; }
    aTimer = window.setTimeout(async () => {
      const got = await jusoFind(raw.replace(/[%=><[\]]/g, ''));
      if (my !== aSeq) return;
      const seen = new Set<string>();
      addrs = got.list.filter((a) => OURS.test(a.siNm)).filter((a) => { const k = `${bdName(a)}|${a.sggNm}`; if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 6);
      paint(addrs.map((a, i) => `<button type="button" data-addr="${i}"><b>${esc(bdName(a))}</b><span>${esc(`${a.sggNm} ${roadShort(a)}`)}</span><i class="kok-hit-tag">건물</i></button>`).join(''), got.err === 'net' ? '주소 검색 서버에 연결하지 못했어요. 역이나 동 이름으로 찾아 주세요.' : '');
    }, 350);
  };
  const pickAddr = async (b: HTMLButtonElement) => {
    const a = addrs[Number(b.dataset.addr)]; if (!a) return;
    const name = bdName(a);
    b.querySelector('span')!.textContent = '위치 찾는 중…';
    let ll = await geocode(a.jibunAddr);
    if (!ll) { const d = rows.find((r) => r[1] === a.emdNm && r[9] && a.sggNm.includes(r[3].split(' ').pop()!)); if (d) { ll = d[9]; toast(`${name}의 정확한 위치를 찾지 못해 ${a.emdNm} 가운데로 계산할게요.`); } }
    if (!ll) { toast('이 주소의 위치를 찾지 못했어요. 가까운 역이나 동 이름으로 찾아 주세요.'); findPlace(); return; }
    const p: Place = { n: name, sub: `${a.sggNm} ${roadShort(a)}`, ll: [Math.round(ll[0] * 1000) / 1000, Math.round(ll[1] * 1000) / 1000], id: '' };
    p.id = `a${p.ll[0].toFixed(3)},${p.ll[1].toFixed(3)},${name}`;
    choose(p);
  };
  /** 주소에 남은 곳 되살리기: 역·동은 목록에서, 건물은 'a위도,경도,이름' */
  const placeOf = (id: string): Place | null => {
    const m = /^a(-?[\d.]+),(-?[\d.]+),(.+)$/.exec(id);
    if (m && Number.isFinite(Number(m[1])) && Number.isFinite(Number(m[2]))) return { n: m[3].slice(0, 40), sub: '', ll: [Number(m[1]), Number(m[2])], id };
    return places.find((p) => p.id === id) ?? places.find((p) => p.n === id) ?? null;
  };

  root.addEventListener('click', (e) => {
    const t = e.target as Element;
    const s = t.closest<HTMLElement>('[data-sit]'); if (s) { st.sit = s.dataset.sit!; step('form'); paintForm(); save(); return; }
    if (t.closest('[data-st-back]')) { st.sit = ''; st.res = false; step('pick'); save(); return; }
    if (t.closest('[data-st-edit]')) { st.res = false; step('form'); paintForm(); save(); return; }
    const qk = t.closest<HTMLElement>('[data-quick]'); if (qk) { const p = places.find((x) => x.n === qk.dataset.quick); if (p) choose(p); else toast('역 자료를 불러오는 중이에요. 잠시 뒤 다시 눌러 주세요.'); return; }
    const hi = t.closest<HTMLButtonElement>('#st-hits button[data-id]'); if (hi) { const p = places.find((x) => x.id === hi.dataset.id); if (p) choose(p); return; }
    const ad = t.closest<HTMLButtonElement>('#st-hits button[data-addr]'); if (ad) { void pickAddr(ad); return; }
    const ty = t.closest<HTMLElement>('[data-t]'); if (ty) { st.t = ty.dataset.t!; paintForm(); save(); return; }
    const mi = t.closest<HTMLElement>('[data-min]'); if (mi) { st.min = Number(mi.dataset.min); paintForm(); save(); return; }
    if (t.closest('[data-st-go]')) { go(); return; }
    if (t.closest('[data-st-more]')) { st.show += PAGE; paintRes(); return; }
    if (t.closest('[data-st-share]')) { navigator.clipboard.writeText(location.href).then(() => { toast('이 화면 주소를 복사했어요. 붙여 넣어 보내면 같은 결과가 열려요.'); announce('주소를 복사했어요.'); }).catch(() => toast('이 브라우저가 복사를 막았어요. 주소 칸의 주소를 직접 복사해 주세요.')); return; }
    const it = t.closest<HTMLElement>('[data-code]'); if (it) { const h = hits.find((x) => x.r[0] === it.dataset.code); if (h) { st.focus = h.r[0]; paintRes(); document.dispatchEvent(new CustomEvent('kok:go', { detail: h.r[9] })); } }
  });
  root.addEventListener('input', (e) => {
    const t = e.target as HTMLInputElement;
    if (t.id === 'st-pay') { st.pay = Math.max(0, Number(t.value) || 0); paintForm(); save(); }
    else if (t.id === 'st-mon') { monTouched = true; st.mon = Math.max(0, Number(t.value) || 0); save(); }
    else if (t.id === 'st-save') { st.save = Math.max(0, Number(t.value) || 0); paintForm(); save(); }
    else if (t.id === 'st-q') findPlace();
  });
  root.addEventListener('change', (e) => { const t = e.target as HTMLInputElement; if (t.id === 'st-mon') { st.mon = r5(Number(t.value) || 0); t.value = String(st.mon); save(); } });
  // 지도에서 동을 누르면 목록의 그 줄로
  const onPick = (e: Event) => { const c = (e as CustomEvent<{ c: string }>).detail.c; if (st.res && hits.some((h) => h.r[0] === c)) { st.focus = c; paintRes(); } };
  document.addEventListener('kok:pick', onPick);
  const off = () => { document.removeEventListener('kok:pick', onPick); document.removeEventListener('dnkk:swap', off); delete html.kok; delete html.kokPick; delete html.kokAt; delete html.kokLine; (window as unknown as { __kok?: unknown }).__kok = undefined; document.dispatchEvent(new CustomEvent('kok:info', { detail: null })); document.dispatchEvent(new CustomEvent('kok:counts', { detail: null })); };
  document.addEventListener('dnkk:swap', off);

  // 주소에 남은 값으로 되살리기
  const q = new URLSearchParams(location.search);
  const num = (k: string, d: number) => { const v = Number(q.get(k)); return q.has(k) && Number.isFinite(v) && v >= 0 ? v : d; };
  st.sit = root.querySelector(`[data-sit="${CSS.escape(q.get('s') ?? '')}"]`) ? q.get('s')! : '';
  st.pay = num('pay', st.pay); st.save = num('save', st.save); st.min = [30, 45, 60].includes(num('min', 30)) ? num('min', 30) : 30;
  if (q.has('mon')) { st.mon = r5(num('mon', 0)); monTouched = true; }
  if (q.get('t') && root.querySelector(`[data-t="${CSS.escape(q.get('t')!)}"]`)) st.t = q.get('t')!;
  $<HTMLInputElement>('#st-pay').value = String(st.pay); $<HTMLInputElement>('#st-save').value = String(st.save);
  if (st.sit) { step('form'); paintForm(); }

  Promise.all([getJSON<{ d: Row[] } | null>(root.dataset.src!), getJSON<Hist | null>(root.dataset.hsrc!).catch(() => null), loadSubway()]).then(([x, h, g]) => {
    if (document.getElementById('st') !== root) return;
    rows = x?.d ?? []; hist = h; sub = g;
    for (const s of g.s) {
      const n = `${s[0]}역`, same = places.find((p) => p.n === n && km(p.ll, [s[2], s[3]]) < 0.8);
      if (same) { if (!same.sub.includes(s[1])) same.sub += ` · ${s[1]}`; continue; }
      places.push({ n, sub: s[1], ll: [s[2], s[3]], id: `s${s[0]}@${s[2].toFixed(3)}`, k: NICK[s[0]]?.replace(/\s/g, '') });
    }
    for (const r of rows) if (r[9]) places.push({ n: r[1], sub: `${r[2]} ${r[3]}`, ll: r[9], id: `d${r[0]}` });
    $('.st-loading').hidden = true;
    const to = place ? '' : q.get('to'); if (to) { place = placeOf(to); st.to = place?.id ?? ''; }
    if (st.sit) paintForm();
    if (st.sit === 'first' && place && q.get('r') === '1') go();
    void loadBus().then((b) => { bus = b; if (document.getElementById('st') === root && st.res) paintRes(); }).catch(() => { /* 버스 자료가 없으면 지하철만 */ });
  }).catch(() => { $('.st-loading').textContent = '동네 숫자를 불러오지 못했어요. 새로 고쳐 주세요.'; });
}

export function initStart() { const root = document.getElementById('st'); if (root) mount(root); }
