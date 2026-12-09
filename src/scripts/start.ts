// 새 첫 화면(/start/, 숨겨 둔 화면): 상황 고르기 → 내 사정 → 결과. 설계도 '새 기획' 새-1·새-2.
// 지도는 동네 찾기와 같은 길을 쓴다(html[data-kok], kok:counts·kok:info·kok:go, map/rent.ts). 판정·추천 말 없음, 조건에 맞는 순서만.
import { dv } from './dv.ts';
import { announce } from './copy.ts';
import { toast, josa as josaOf } from './ui/toast.ts';
const josa = (w: string) => josaOf(w, '을', '를');
import { countIn, KOK, MORE_WD, MORE_WM, pyIn, type KokHist, type KokType, type KokMore } from '../../scripts/lib/kok-hist.ts';
import { clock } from '../lib/clock.ts';
import { rankOf, histOf, monthOf, bandIdx, RANK_MIN } from '../lib/rank-core.ts';
import type { RankFile, RankBand } from '../lib/rank.ts';
import { m2Of } from '../lib/pyeong.ts';
import { loadSubway, loadLate, lastFrom, fromPlace, km, WALK_KMH, DETOUR, type Subway, type Late } from './kok-commute.ts';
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
type CmpD = { y: number | null; g: [string, number, number, number] | null };
type Renew = Record<string, [string, string, number, number]>;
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
  const st = { sit: '', to: '', pay: 230, mon: 0, save: 800, t: root.querySelector('[data-t="h"]') ? 'h' : 'v', min: 30, res: false, show: PAGE, focus: '', dong: '', home: '' };
  let rows: Row[] = [], hist: Hist | null = null, sub: Subway | null = null, bus: Bus | null = null, places: Place[] = [], place: Place | null = null, monTouched = false;

  const step = (k: 'pick' | 'form' | 'res' | 'dong' | 'home') => { for (const s of $$('[data-st]')) s.hidden = s.dataset.st !== k; };
  const save = () => {
    const q = new URLSearchParams();
    if (st.sit) q.set('s', st.sit);
    if (st.sit === 'first') { if (place) q.set('to', place.id); q.set('pay', String(st.pay)); q.set('mon', String(st.mon)); q.set('save', String(st.save)); q.set('t', st.t); q.set('min', String(st.min)); if (st.res) q.set('r', '1'); if (st.res && st.dong) q.set('d', st.dong); if (st.res && st.dong && st.home) q.set('h', st.home); }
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
  const toMap = (links: { from: [number, number]; to: [number, number]; n: string; t: string; i: number }[] = []) => {
    const on: Record<string, number> = {}, lab: Record<string, string> = {}, pts: Record<string, [number, number, string]> = {};
    for (const h of hits) { on[h.r[0]] = h.n; lab[h.r[0]] = `${h.dep === null ? '' : `${easy(h.dep)}/`}${h.mid ?? '–'}만 · ${h.min}분`; }
    for (const h of hits.slice(0, PAGE)) pts[h.r[0]] = [h.r[9]![0], h.r[9]![1], h.r[1]];
    html.kok = '1'; html.kokPick = ''; html.kokLine = '1';
    const info = { lab, top: st.focus ? [st.focus] : [], dest: place ? { ll: place.ll, n: place.n } : null, pts, links };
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
  // ── ② 이 동네에 살면 ── 맨 위 한 줄 + 단추 + 줄(집 · 하루 · 2년 뒤 · 가까운 곳 · 사는 사람들). 숫자는 이미 있는 색인만 쓴다
  let more: KokMore | null = null, cmp: Record<string, CmpD> | null = null, renew: Renew | null = null, extraP: Promise<void> | null = null;
  const loadExtra = () => (extraP ??= Promise.all([
    getJSON<KokMore | null>('/geo/kok-more.json').catch(() => null), getJSON<{ d: Record<string, CmpD> } | null>('/geo/kok-cmp.json').catch(() => null), getJSON<Renew | null>('/geo/renew.json').catch(() => null), loadLate().catch(() => null),
  ]).then(([m, c, r, l]) => { more = m; cmp = c?.d ?? null; renew = r; late = l; }));
  const nearSt = (ll: [number, number]) => { let best: { n: string; ll: [number, number]; d: number } | null = null; for (const s of sub?.s ?? []) { const d = km(ll, [s[2], s[3]]); if (!best || d < best.d) best = { n: `${s[0]}역`, ll: [s[2], s[3]], d }; } return best; };
  // 막차 = 갈 곳(회사·학교) 쪽 역에서 이 동네 역까지 오는 가장 늦은 평일 열차를 타는 시각(동네 찾기 '막차 늦게'와 같은 계산, 2026-12-09 사용자 "회사에서 우리 집 기준")
  let late: Late | null = null, lateKey = '', lateMap: ReturnType<typeof lastFrom> | null = null, lateRoute: ReturnType<typeof fromPlace> | null = null;
  const lateOf = (ll: [number, number]) => {
    if (!sub || !late || !place) return null;
    const key = place.ll.join(','); if (key !== lateKey) { lateKey = key; lateMap = lastFrom(sub, late, place.ll); lateRoute = fromPlace(sub, place.ll); }
    const x = lateRoute!(ll); if (x.min === null || x.walk || x.si === undefined) return null;
    return lateMap!.get(x.si) ?? null;
  };
  const floorIn = (a: readonly number[], v: number) => { let o = -1; for (const x of a) if (x <= v) o = x; return o; };
  const paintDong = () => {
    const i = hits.findIndex((h) => h.r[0] === st.dong), h = hits[i];
    if (!h) { st.dong = ''; step('res'); paintRes(); save(); return; }
    const code = h.r[0], t = st.t as KokType, dep = depOf(st.save);
    $('.st-dong-back').textContent = `갈 수 있는 동네 ${hits.length}곳`;
    $('.st-dong-h').innerHTML = `${esc(h.r[1])} <small>${esc(h.r[3])}</small>`;
    $('.st-dong-t').textContent = `내 돈이면 보증금 ${h.dep === null ? '–' : won(h.dep)} · 월세 ${h.mid ?? '–'}만쯤이고, ${place!.n}까지 ${h.min}분이에요.`;
    $('.st-dong-s').textContent = `찾은 ${hits.length}곳 가운데 월세가 ${i + 1}번째로 낮아요. 내 돈 안에서 된 ${TN[st.t]} 월세 계약 ${h.n}건으로 봤어요.`;
    const land = $<HTMLAnchorElement>('[data-st-dland]'); land.href = landOf(h);
    const full = $<HTMLAnchorElement>('[data-st-full]'), p = h.r[4].split('/').filter(Boolean); full.hidden = p.length !== 4; if (p.length === 4) full.href = `/kok/${p.slice(1).join('/')}/`;
    const rows: string[] = [], row = (k: string, v: string, s = '') => rows.push(`<div class="st-row"><dt>${k}</dt><dd><b>${v}</b>${s ? `<small>${s}</small>` : ''}</dd></div>`);
    // 집: 넓이 칸은 단추 금액(보증금 500만~·월세 40만~)으로만 세어 둔 것이라 내 돈보다 낮은 가장 가까운 칸으로 어림
    const wd = floorIn(MORE_WD, dep), wm = floorIn(MORE_WM, st.mon), py = wd > 0 && wm > 0 ? pyIn(more, code, t, 'w', wd, wm) : null, yr = more?.d[code]?.y[t];
    if (py || yr) row('집', `${py ? `이 돈이면 ${py.py}평쯤` : ''}${py && yr ? ', ' : ''}${yr ? `${yr}년쯤 지은 집` : ''}`, py ? `보증금 ${won(wd)} · 월세 ${wm}만 까지로 된 계약의 보통 넓이` : `${TN[st.t]} 보통 값`);
    const ns = h.r[9] ? nearSt(h.r[9]) : null, lt = h.r[9] ? lateOf(h.r[9]) : null;
    if (ns && ns.d <= 2) { const wk = Math.max(1, Math.round((ns.d * DETOUR / WALK_KMH) * 60)); row('하루', `${esc(ns.n)}까지 걸어서 ${wk}분`, lt ? `돌아오는 막차는 ${esc(lt.st)}역에서 ${clock(lt.min)}까지 타면 돼요(평일)` : ''); }
    else if (ns) row('하루', `가까운 역이 ${ns.d.toFixed(1)}km 떨어져 있어요`, `${esc(ns.n)} · 버스로 다니는 동네예요`);
    const rn = renew?.[code]; if (rn) row('2년 뒤', `다시 계약할 때 보통 ${rn[2] > 0 ? `${rn[2]}% 올랐어요` : rn[2] < 0 ? `${Math.abs(rn[2])}% 내렸어요` : '그대로였어요'}`, `${esc(rn[0])} ${esc(rn[1])} 재계약 ${rn[3]}건`);
    const l = more?.d[code]?.l; if (l) { const near = [['편의점', l[1]], ['마트', l[2]], ['빨래방', l[3]]].filter((x) => (x[1] as number) > 0).map((x) => `${x[0]} ${x[1]}분`); if (near.length || l[6] > 0) row('가까운 곳', near.join(' · ') || `${esc(l[5])} ${l[6]}분`, near.length && l[6] > 0 ? `${esc(l[5])} 걸어서 ${l[6]}분` : '걸어서 걸리는 시간'); }
    const y = cmp?.[code]?.y; if (typeof y === 'number') row('사는 사람들', `열 명 가운데 ${Math.round(y / 10)}명이 20·30대예요`, `주민등록 인구 ${y}%`);
    $('.st-rows').innerHTML = rows.join('') || '<p class="kok-note">이 동네 숫자를 불러오고 있어요.</p>';
    // 지도: 이 동만 굵은 선, 역까지 점선
    st.focus = code; toMap(ns && ns.d <= 2 && h.r[9] ? [{ from: h.r[9], to: ns.ll, n: ns.n, t: `걸어서 ${Math.max(1, Math.round((ns.d * DETOUR / WALK_KMH) * 60))}분`, i: 0 }] : []);
  };
  const openDong = (code: string, fly = true) => {
    if (code !== st.dong) st.home = '';
    st.dong = code; step('dong'); paintDong(); save();
    const h = hits.find((x) => x.r[0] === code); if (fly && h?.r[9]) document.dispatchEvent(new CustomEvent('kok:go', { detail: h.r[9] }));
    root.scrollIntoView({ block: 'start' }); (document.scrollingElement ?? document.documentElement).scrollTop = 0; document.getElementById('main')?.scrollTo?.(0, 0); $('.st-dong-h').focus({ preventScroll: true });
    void loadExtra().then(() => { if (document.getElementById('st') === root && st.dong === code) paintDong(); });
  };
  // ── ③ 이 동네에서 이 집은? ── 같은 동·같은 종류·같은 넓이 띠의 지난 1년 월세 계약을 한 달 값으로 줄 세운 자리(/geo/rank, '어디쯤'과 같은 자료·같은 셈). 판정 말 없음
  const rankP = new Map<string, Promise<RankFile | null>>();
  const loadRank = (f: string) => { let p = rankP.get(f); if (!p) { p = getJSON<RankFile | null>(`/geo/rank/${f}.json`).catch(() => { rankP.delete(f); return null; }); rankP.set(f, p); } return p; };
  const TI = { v: 0, o: 1, a: 2, h: 3 } as const;
  const hm = { t: 'v' as keyof typeof TI, dep: 0, mon: 0, py: 0 };
  const homeForm = () => {
    root.querySelectorAll<HTMLElement>('[data-ht]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.ht === hm.t)));
    $<HTMLInputElement>('#st-hd').value = hm.dep ? String(hm.dep) : ''; $<HTMLInputElement>('#st-hm').value = hm.mon ? String(hm.mon) : ''; $<HTMLInputElement>('#st-hp').value = hm.py ? String(hm.py) : '';
    $('[data-home-py]').hidden = hm.t === 'h';
  };
  const paintHome = async () => {
    const h = hits.find((x) => x.r[0] === st.dong); if (!h) return;
    const res = $('[data-home-res]'), bar = $('[data-home-bar]'), hint = $('[data-home-hint]');
    $('.st-home-back').textContent = h.r[1]; $('.st-home-h').textContent = `${h.r[1]}에서 이 집은?`;
    if (!st.home) { res.hidden = bar.hidden = true; hint.textContent = ''; return; }
    const p = h.r[4].split('/').filter(Boolean), f = p.length >= 3 ? await loadRank(`${p[1]}__${p[2]}`) : null;
    if (document.getElementById('st') !== root || st.dong !== h.r[0]) return;
    if (!f) { res.hidden = bar.hidden = true; hint.textContent = '이 동네 계약 자료를 불러오지 못했어요. 잠시 뒤 다시 해 주세요.'; return; }
    const x = f.d[h.r[1]]?.[TI[hm.t]], b = bandIdx(m2Of(hm.py));
    const arr = !x ? [] : hm.t === 'h' ? ((x as number[][])[1] ?? []) : ((x as RankBand[])[b]?.[1] ?? []);
    const what = `${hm.t === 'h' ? '' : '넓이가 비슷한 '}${{ h: '원룸·다가구', v: '빌라', o: '오피스텔', a: '아파트' }[hm.t]}`, v = monthOf(hm.dep, hm.mon, f.rate), r = rankOf(arr, v);
    res.hidden = false; hint.textContent = '';
    if (!r) { bar.hidden = true; $('.st-home-t').textContent = `${h.r[1]}의 ${what} 월세 계약이 지난 1년에 ${arr.length}건뿐이라 견주기엔 적어요.`; $('.st-home-s').textContent = `${RANK_MIN}건부터 자리를 말해요. 집 종류나 넓이를 바꿔서 다시 견줘 볼 수 있어요.`; return; }
    const hi = histOf(arr, v), d = v - hi.mid;
    $('.st-home-t').textContent = `이 집은 ${h.r[1]} 보통 값${d === 0 ? '과 같아요' : `보다 한 달 ${Math.abs(d)}만 원 ${d > 0 ? '높아요' : '낮아요'}`}.`;
    $('.st-home-s').textContent = `${what}의 지난 1년 월세 계약 ${r.n}건과 견줬어요. ${r.above}건은 이 집보다 높았고 ${r.below}건은 낮았어요${r.same ? `. ${r.same}건은 같았어요` : ''}. 이 집의 한 달 값은 ${v}만, 보통 값은 ${hi.mid}만이에요.`;
    const top = Math.max(...hi.bins, 1);
    bar.hidden = false; bar.innerHTML = `<div class="kr-h" role="img" aria-label="계약 ${r.n}건을 낮은 값부터 늘어놓은 막대. 이 집은 낮은 쪽에서 ${r.at}번째쯤">${hi.bins.map((n, i) => `<i${i === hi.me ? ' class="me"' : ''} style="height:${Math.max(5, Math.round((n / top) * 100))}%">${i === hi.me ? '<em>이 집</em>' : ''}</i>`).join('')}</div><p class="kr-ax"><span>${hi.lo}만 아래</span><span>보통 값 ${hi.mid}만</span><span>${hi.hi}만 위</span></p>`;
  };
  const openHome = () => {
    if (!st.home) { hm.t = st.t as keyof typeof TI; hm.dep = 0; hm.mon = 0; hm.py = 0; }
    step('home'); homeForm(); void paintHome(); save();
    root.scrollIntoView({ block: 'start' }); (document.scrollingElement ?? document.documentElement).scrollTop = 0; document.getElementById('main')?.scrollTo?.(0, 0); $('.st-home-h').focus({ preventScroll: true });
  };
  const homeGo = () => {
    const n = (id: string) => Math.max(0, Math.round(Number($<HTMLInputElement>(id).value) || 0));
    hm.dep = n('#st-hd'); hm.mon = n('#st-hm'); hm.py = n('#st-hp');
    const hint = $('[data-home-hint]');
    if (!hm.mon) { hint.textContent = '월세를 넣어 주세요. 전세는 아직 만들고 있어요.'; $<HTMLInputElement>('#st-hm').focus(); return; }
    if (hm.t !== 'h' && !hm.py) { hint.textContent = '넓이를 넣어 주세요. 매물 글의 "전용 ○○㎡"를 3.3으로 나누면 평이에요.'; $<HTMLInputElement>('#st-hp').focus(); return; }
    st.home = [hm.t, hm.dep, hm.mon, hm.py].join(','); save(); void paintHome().then(() => $('.st-home-h').focus({ preventScroll: true }));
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
    if (t.closest('[data-st-home]')) { openHome(); return; }
    if (t.closest('[data-st-dback]')) { step('dong'); paintDong(); save(); return; }
    const ht = t.closest<HTMLElement>('[data-ht]'); if (ht) { hm.t = ht.dataset.ht as keyof typeof TI; root.querySelectorAll<HTMLElement>('[data-ht]').forEach((b) => b.setAttribute('aria-pressed', String(b === ht))); $('[data-home-py]').hidden = hm.t === 'h'; return; }
    if (t.closest('[data-home-go]')) { homeGo(); return; }
    if (t.closest('[data-st-list]')) { st.dong = ''; st.home = ''; step('res'); paintRes(); save(); return; }
    if (t.closest('[data-st-edit]')) { st.res = false; st.dong = ''; step('form'); paintForm(); save(); return; }
    const qk = t.closest<HTMLElement>('[data-quick]'); if (qk) { const p = places.find((x) => x.n === qk.dataset.quick); if (p) choose(p); else toast('역 자료를 불러오는 중이에요. 잠시 뒤 다시 눌러 주세요.'); return; }
    const hi = t.closest<HTMLButtonElement>('#st-hits button[data-id]'); if (hi) { const p = places.find((x) => x.id === hi.dataset.id); if (p) choose(p); return; }
    const ad = t.closest<HTMLButtonElement>('#st-hits button[data-addr]'); if (ad) { void pickAddr(ad); return; }
    const ty = t.closest<HTMLElement>('[data-t]'); if (ty) { st.t = ty.dataset.t!; paintForm(); save(); return; }
    const mi = t.closest<HTMLElement>('[data-min]'); if (mi) { st.min = Number(mi.dataset.min); paintForm(); save(); return; }
    if (t.closest('[data-st-go]')) { go(); return; }
    if (t.closest('[data-st-more]')) { st.show += PAGE; paintRes(); return; }
    if (t.closest('[data-st-share]')) { navigator.clipboard.writeText(location.href).then(() => { toast('이 화면 주소를 복사했어요. 붙여 넣어 보내면 같은 결과가 열려요.'); announce('주소를 복사했어요.'); }).catch(() => toast('이 브라우저가 복사를 막았어요. 주소 칸의 주소를 직접 복사해 주세요.')); return; }
    const it = t.closest<HTMLElement>('[data-code]'); if (it) { const h = hits.find((x) => x.r[0] === it.dataset.code); if (h) openDong(h.r[0]); }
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
  const onPick = (e: Event) => { const c = (e as CustomEvent<{ c: string }>).detail.c; if (st.res && hits.some((h) => h.r[0] === c)) openDong(c, false); };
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
    if (st.sit === 'first' && place && q.get('r') === '1') { const d = q.get('d'); go(); if (d && hits.some((h) => h.r[0] === d)) { openDong(d); const hh = (q.get('h') ?? '').split(','); if (hh.length === 4 && hh[0] in TI && Number(hh[2]) > 0) { hm.t = hh[0] as keyof typeof TI; hm.dep = Number(hh[1]) || 0; hm.mon = Number(hh[2]); hm.py = Number(hh[3]) || 0; st.home = hh.join(','); openHome(); } } }
    void loadBus().then((b) => { bus = b; if (document.getElementById('st') === root && st.res) { paintRes(); if (st.dong) paintDong(); } }).catch(() => { /* 버스 자료가 없으면 지하철만 */ });
  }).catch(() => { $('.st-loading').textContent = '동네 숫자를 불러오지 못했어요. 새로 고쳐 주세요.'; });
}

export function initStart() { const root = document.getElementById('st'); if (root) mount(root); }
