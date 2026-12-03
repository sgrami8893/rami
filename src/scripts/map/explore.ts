// 첫 화면 지도(2026-12-02 사용자 "그냥 보여 주기가 아니라 가공해서 제공" → A안 '혼자 살 집 / 둘이 살 집').
// - 들어오자마자 동마다 두드러진 점 2개가 이름표로 떠 있다(묻지 않음, 처음은 '혼자 살 집' 보기). 칩 하나로 '둘이 살 집' 보기로 바뀐다.
//   두드러진 점 = 여러 공공자료를 묶어 수도권 동 가운데 값보다 나은 것만(src/lib/home-traits.ts). 나쁜 점·점수·순위 없음.
// - 이름표를 누르면 그 동네를 한 문단으로 풀어 쓴 카드 + '이 동네 자세히'(동네 찾기 동 화면)·'담기'.
// - 말로 찾기: "역 가깝고 평지인 동네"처럼 쓰면 낱말을 조건으로 알아듣고(규칙, 서버 전송 없음) 맞는 동만 진하게.
// - 조작판(.ex-ctl)과 카드(.ex-card)는 PC는 왼쪽 판(#main .home-slot), 폰은 지도 위에 놓는다(같은 요소를 옮김).
// - 전월세 값은 띄우지 않는다(상시 원칙: 전월세 값은 전월세 메뉴에서만).
import type { Ctx, Layer, Focus } from './shell.ts';
import { createMap, releaseMap, esc, placeLabels, meIcon, reduced } from './base.ts';
import { netFail, toast } from '../ui/toast.ts';
import { dv } from '../dv.ts';
import type { HomeT, Trait } from '../../lib/home-traits.ts';

type Sg = [number, number, string, string | null];
type Dg = [number, number, string, string | null, string | null, string, string | null, HomeT | null];
type Mode = 'solo' | 'duo';
const Z_DONG = 12;
const MODE_KEY = 'dnkk:home:mode:v1', CAND_KEY = 'dnkk:kok:cand:v1', CAND_MAX = 3;
const AGE = { young: 26.4, kids: 5.7 }; // 수도권 사람 전체 비율(life.ts AGE_ALL, 2026-11). 문장 비교에만

const josa = (w: string, a: string, b: string) => { const c = w.charCodeAt(w.length - 1) - 0xac00; return c >= 0 && c <= 11171 && c % 28 ? a : b; };

/** 동 한 문단: 두드러진 점만 사람 말로(판정 없음) */
export function sentence(name: string, t: Trait, mode: Mode): string {
  const b = (x: string | number) => `<b>${esc(String(x))}</b>`;
  const out: string[] = [];
  const st = t.st ? `${esc(t.st[0])}역까지 ${t.st[2] ? `${b('오르막 없이')} ` : ''}걸어서 ${b(`${t.st[1]}분`)}쯤이에요.` : '';
  const gr = t.gr ? `${esc(t.gr[0])}까지 ${mode === 'duo' ? '유모차로' : '걸어서'} ${t.gr[1]}분이에요.` : '';
  if (mode === 'solo') {
    const shops = [t.la && `코인빨래방 ${b(`${t.la}분`)}`, t.gy && `헬스장 ${t.gy}분`].filter(Boolean);
    const first = st || (shops.length ? `${shops.join(', ')} 거리예요.` : gr);
    out.push(`${esc(name)}${josa(name, '은', '는')} ${first}`);
    if (st && shops.length) out.push(`${shops.join(', ')} 거리예요.`);
    if (t.yo) out.push(`주민 가운데 20~30대가 ${b(`${Math.round(t.yo)}%`)}예요(수도권 ${AGE.young}%).`);
    if (gr && first !== gr) out.push(gr);
  } else {
    const shops = [t.ma && `마트 ${b(`${t.ma}분`)}`, t.pe && `소아과 ${b(`${t.pe}분`)}`].filter(Boolean);
    const first = shops.length ? `${shops.join(', ')} 거리예요.` : gr || st;
    out.push(`${esc(name)}${josa(name, '은', '는')} ${first}`);
    if (t.ki) out.push(`주민 가운데 10살 아래 아이가 ${b(`${t.ki}%`)}예요(수도권 ${AGE.kids}%).`);
    if (gr && first !== gr) out.push(gr);
    if (st && first !== st) out.push(st);
  }
  return out.join(' ');
}

/** 말로 찾기: 낱말 → 조건(규칙). 알아들은 말과 맞는지 보는 함수 */
/** 맞으면 이름표에 쓸 말(그 조건의 사실), 안 맞으면 null */
const WORDS: { re: RegExp; label: string; tag: (t: Trait) => string | null }[] = [
  { re: /역|지하철|전철/, label: '역 가까움', tag: (t) => (t.st && t.st[1] <= 10 ? `역 ${t.st[2] ? '평지 ' : ''}${t.st[1]}분` : null) },
  { re: /평지|평평|언덕\s*없|오르막\s*없|안\s*가파/, label: '역까지 평지', tag: (t) => (t.st?.[2] ? (t.st[1] <= 10 ? `역 평지 ${t.st[1]}분` : '역까지 평지') : null) },
  { re: /빨래|세탁/, label: '빨래방', tag: (t) => (t.la ? `빨래방 ${t.la}분` : null) },
  { re: /또래|젊|20대|30대|이십|삼십|청년/, label: '20·30대 많음', tag: (t) => (t.yo ? `20·30대 ${Math.round(t.yo)}%` : null) },
  { re: /천변|하천|강|공원|산책|러닝|달리|숲|초록/, label: '천변·공원', tag: (t) => (t.gr ? `${t.gr[0].length > 7 ? (/(천|강)$/.test(t.gr[0]) ? '천변' : '공원') : t.gr[0]} ${t.gr[1]}분` : null) },
  { re: /헬스|운동|짐|gym/i, label: '헬스장', tag: (t) => (t.gy ? `헬스장 ${t.gy}분` : null) },
  { re: /소아과|병원|아기|아이|육아|어린/, label: '소아과·아이', tag: (t) => (t.pe ? `소아과 ${t.pe}분` : t.ki ? `아이 ${Math.round(t.ki)}%` : null) },
  { re: /마트|장\s*보|장보/, label: '마트', tag: (t) => (t.ma ? `마트 ${t.ma}분` : null) },
];
function parse(q: string): { mode: Mode | null; conds: typeof WORDS } {
  const mode = /둘이|신혼|부부|커플|아이|육아/.test(q) ? 'duo' : /혼자|원룸|1인|자취/.test(q) ? 'solo' : null;
  return { mode, conds: WORDS.filter((w) => w.re.test(q)) };
}

const readCand = (): string[] => { try { const v = JSON.parse(localStorage.getItem(CAND_KEY) || '[]'); return Array.isArray(v) ? v.map(String) : []; } catch { return []; } };
const writeCand = (v: string[]) => { try { localStorage.setItem(CAND_KEY, JSON.stringify(v)); } catch { /* 저장 못 해도 화면은 그대로 */ } };

export async function mount(ctx: Ctx): Promise<Layer> {
  const { L, map } = await createMap(ctx.canvas);
  const ac = new AbortController();
  const { signal } = ac;
  const wrap = map.getContainer();
  wrap.classList.add('ex-map');
  map.setView([37.553, 126.95], 13, { animate: false });
  const lbl = L.layerGroup().addTo(map);
  let idx: { sgg: Sg[]; dong: Dg[] } | null = null;
  let mode: Mode = (() => { try { return localStorage.getItem(MODE_KEY) === 'duo' ? 'duo' : 'solo'; } catch { return 'solo'; } })();
  let sel: Dg | null = null;
  let query: { text: string; conds: typeof WORDS } | null = null;
  const go = (href: string) => void import('../soft-nav.ts').then((m) => m.navigate(new URL(href, location.href)));
  const tags = (d: Dg) => (d[7] ? d[7][mode === 'solo' ? 1 : 2] : []);
  const match = (d: Dg) => !!d[7] && !!query?.conds.length && query.conds.every((c) => c.tag(d[7]![0]) != null);
  /** 말로 찾기 중이면 맞은 조건의 사실을, 아니면 보기(혼자·둘이)의 두드러진 점 */
  const shown = (d: Dg) => (query?.conds.length && d[7] ? [...new Set(query.conds.map((c) => c.tag(d[7]![0])!))].slice(0, 2) : tags(d));

  // ── 조작판: 보기 전환 칩 + 말로 찾기 ──
  const ctl = document.createElement('div');
  ctl.className = 'ex-ctl';
  ctl.innerHTML = `<div class="ex-seg" role="group" aria-label="보기">
      <button type="button" data-mode="solo">혼자 살아요</button><button type="button" data-mode="duo">둘이 살아요</button></div>
    <form class="ex-q" role="search"><label class="ex-in"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><span class="sr-only">말로 찾기</span><input type="search" autocomplete="off" enterkeyhint="search" placeholder="말로 찾기 · 예: 역 가깝고 평지인 동네" /></label></form>
    <a class="ex-go" href="/kok/"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 11l19-9-9 19-2-8-8-2z"/></svg>출퇴근으로 찾기</a>
    <div class="ex-got" hidden></div>
    <a class="ex-me" hidden></a>`;
  const card = document.createElement('div');
  card.className = 'ex-card'; card.hidden = true; card.setAttribute('aria-live', 'polite');
  for (const el of [ctl, card]) { L.DomEvent.disableClickPropagation(el); L.DomEvent.disableScrollPropagation(el); }
  const input = ctl.querySelector<HTMLInputElement>('input')!, got = ctl.querySelector<HTMLElement>('.ex-got')!;
  // '내 위치'를 누른 사람에게만 우리 동네 바로 가기 한 줄(2026-12-03 사용자 추천안: 이미 사는 사람이 다시 올 이유). 묻지 않고, 누르기 전엔 안 보임.
  // 동 가운데가 가장 가까운 동(경계 판정이 아니라서 '가까운 동네'라고 씀). 좌표는 저장·전송하지 않음
  const meLink = ctl.querySelector<HTMLAnchorElement>('.ex-me')!;
  const showMe = (lat: number, lng: number) => {
    const at = L.latLng(lat, lng);
    const d = idx?.dong.filter((x) => x[4]).reduce<Dg | null>((m, x) => (!m || at.distanceTo([x[0], x[1]]) < at.distanceTo([m[0], m[1]]) ? x : m), null);
    if (!d || at.distanceTo([d[0], d[1]]) > 3000) { meLink.hidden = true; return; }
    meLink.href = d[4]!; meLink.innerHTML = `<span>내 위치에서 가까운 동네</span><b>${esc(d[2])} 화면 보기 ›</b>`; meLink.hidden = false;
  };
  wrap.addEventListener('kk:me', (e) => { const { lat, lng } = (e as CustomEvent<{ lat: number; lng: number }>).detail; showMe(lat, lng); }, { signal });
  const pc = () => matchMedia('(min-width: 1024px)').matches;
  const place = () => {
    const slot = pc() ? document.querySelector<HTMLElement>('#main .home-slot') : null;
    const host = slot ?? wrap;
    if (ctl.parentElement !== host) host.append(ctl);
    if (card.parentElement !== host) host.append(card);
    wrap.classList.toggle('ex-on-map', !slot);
    input.placeholder = slot ? '말로 찾기 · 예: 역 가깝고 평지인 동네' : '말로 찾기';
  };
  place();
  const paintSeg = () => ctl.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === mode)));
  paintSeg();
  const setMode = (m: Mode) => { if (m === mode) return; mode = m; try { localStorage.setItem(MODE_KEY, m); } catch { /* 그대로 */ } paintSeg(); paintCard(); void draw(); };
  ctl.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLButtonElement>('[data-mode]'); if (b) setMode(b.dataset.mode as Mode);
    if ((e.target as Element).closest('[data-q-clear]')) { input.value = ''; query = null; paintGot(); paintCard(); void draw(); }
  }, { signal });

  // ── 말로 찾기 ──
  const paintGot = () => {
    if (!query) { got.hidden = true; got.innerHTML = ''; return; }
    got.hidden = false;
    got.innerHTML = query.conds.length
      ? `<span class="ex-got-t">이렇게 알아들었어요</span>${query.conds.map((c) => `<span class="ex-chip">${esc(c.label)}</span>`).join('')}<button type="button" data-q-clear>지우기</button>`
      : `<span class="ex-got-t">아직 그 말은 몰라요. 역·평지·빨래방·천변·20대·마트·소아과 같은 말로 써 보세요.</span><button type="button" data-q-clear>지우기</button>`;
  };
  ctl.querySelector('form')!.addEventListener('submit', (e) => {
    e.preventDefault(); input.blur();
    const text = input.value.trim(); if (!text) { query = null; paintGot(); paintCard(); void draw(); return; }
    // 동 이름이면 그 동네로
    const nm = text.replace(/\s/g, '');
    const hit = idx?.dong.find((d) => d[2] === nm || `${d[5]}${d[2]}` === nm) ?? (nm.length >= 2 ? idx?.dong.find((d) => d[2].startsWith(nm) && d[7]) : undefined);
    const p = parse(text);
    if (hit && !p.conds.length) { query = null; paintGot(); pick(hit, true); return; }
    if (p.mode) { mode = p.mode; try { localStorage.setItem(MODE_KEY, mode); } catch { /* 그대로 */ } paintSeg(); }
    query = { text, conds: p.conds }; sel = null; paintGot(); paintCard(); void draw();
  }, { signal });
  // 폰은 검색창 하나(2026-12-02 사용자 시안 1·2 적용): 위 '찾기' 칸에 "역 가깝고 평지"처럼 쓰면 여기 말로 찾기로 넘긴다(SearchSheet가 kkAsk를 부른다)
  type Ask = { labels: (t: string) => string[]; run: (t: string) => void };
  const W = window as unknown as { kkAsk?: Ask };
  const ask: Ask = { labels: (t) => parse(t).conds.map((c) => c.label), run: (t) => { input.value = t; ctl.querySelector('form')!.requestSubmit(); } };
  W.kkAsk = ask; signal.addEventListener('abort', () => { if (W.kkAsk === ask) delete W.kkAsk; });
  // 폰 첫 화면 위 찾기 칸 글자: 말로 찾기도 된다는 걸 보이게(나가면 원래대로)
  const hs = document.querySelector<HTMLElement>('.v-hsearch'); const hsT = hs && [...hs.childNodes].find((n) => n.nodeType === 3 && n.nodeValue?.trim());
  if (hsT && !pc()) { const was = hsT.nodeValue; hsT.nodeValue = '동네·주소, 또는 “역 가깝고 평지”'; signal.addEventListener('abort', () => { hsT.nodeValue = was; }); }

  // ── 카드: 고른 동 한 문단 / 말로 찾기 결과 ──
  const paintCard = () => { paintCard0(); wrap.classList.toggle('ex-carding', !card.hidden); };
  const paintCard0 = () => {
    if (sel?.[7]) {
      const d = sel, t = d[7]!, cand = readCand(), on = !!d[6] && cand.includes(d[6]);
      card.hidden = false;
      card.innerHTML = `<div class="ex-card-h"><h2>${esc(d[2])}<small>${esc(d[5])}</small></h2><button type="button" class="ex-x" data-close aria-label="닫기">✕</button></div>
        <p class="ex-card-p">${sentence(d[2], t[0], mode)}</p>
        <p class="ex-card-src">가까운 역·오르막·생활 가게·천변·인구 자료를 묶어 수도권 동 가운데 값보다 나은 것만 썼어요 · 걸어서 분은 어림</p>
        <div class="ex-card-b">${d[4] ? `<a class="ex-btn is-p" href="${esc(d[4])}">이 동네 자세히</a>` : ''}${d[6] ? `<button type="button" class="ex-btn" data-cand aria-pressed="${on}">${on ? '★ 담았어요' : '☆ 담기'}</button>` : ''}</div>`;
      return;
    }
    if (query?.conds.length && idx) {
      const v = map.getBounds(), c = map.getCenter();
      const list = idx.dong.filter((d) => match(d) && v.contains([d[0], d[1]])).sort((a, b) => c.distanceTo([a[0], a[1]]) - c.distanceTo([b[0], b[1]])).slice(0, 8);
      card.hidden = false;
      card.innerHTML = list.length
        ? `<p class="ex-card-t">지금 보이는 곳에서 맞는 동네 <small>지도 가운데에서 가까운 순</small></p><ul class="ex-res">${list.map((d) => `<li><button type="button" data-pick="${esc(d[6] ?? d[2])}"><span><b>${esc(d[2])}</b><small>${esc(d[5])}</small></span><s>${esc(shown(d).join(' · '))}</s></button></li>`).join('')}</ul>`
        : '<p class="ex-card-t">지금 보이는 곳엔 다 맞는 동네가 없어요. 지도를 옮기거나 조건을 줄여 보세요.</p>';
      return;
    }
    card.hidden = true; card.innerHTML = '';
  };
  card.addEventListener('click', (e) => {
    const t = e.target as Element;
    if (t.closest('[data-close]')) { sel = null; paintCard(); void draw(); return; }
    const pk = t.closest<HTMLElement>('[data-pick]'); if (pk && idx) { const d = idx.dong.find((x) => (x[6] ?? x[2]) === pk.dataset.pick); if (d) pick(d, true); return; }
    if (t.closest('[data-cand]') && sel?.[6]) {
      const c = sel[6]; let v = readCand();
      if (v.includes(c)) v = v.filter((x) => x !== c);
      else { if (v.length >= CAND_MAX) { toast(`담은 동네는 ${CAND_MAX}곳까지예요. 담은 곳에서 하나를 빼 주세요.`); return; } v = [...v, c]; }
      writeCand(v); paintCard();
    }
    const a = t.closest<HTMLAnchorElement>('a.ex-btn'); if (a) { e.preventDefault(); go(a.href); }
  }, { signal });
  const pick = (d: Dg, fly: boolean) => {
    sel = d; paintCard(); void draw();
    if (fly) map.flyTo([d[0], d[1]], Math.max(map.getZoom(), 14), { animate: !reduced() });
    else if (!pc()) map.panTo([d[0], d[1]], { animate: !reduced() });
  };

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
    const cr = wrap.getBoundingClientRect();
    const items: { el: HTMLElement; x: number; y: number; w: number; h: number }[] = [];
    // 지도 위에 놓인 조작판·카드 자리는 비워 둔다(폰)
    let top = 2, bottom = size.y;
    for (const el of [ctl, card]) if (el.parentElement === wrap && !el.hidden) { const r = el.getBoundingClientRect(); if (!r.width) continue; if (r.top - cr.top < size.y / 2) top = Math.max(top, r.bottom - cr.top + 4); else bottom = Math.min(bottom, r.top - cr.top - 4); }
    const gap = z < Z_DONG ? 10 : 8;
    // 이름표를 다 붙인 뒤 한 번에 잰다(2026-12-03 확대 속도 점검: 하나 붙이고 재기를 되풀이해 줌 13에서 한 프레임 234ms, 느린 폰 412ms)
    const todo: [HTMLElement, [number, number]][] = [];
    const push = (el: HTMLElement | null, ll: [number, number]) => { if (el) todo.push([el, ll]); };
    const measure = (el: HTMLElement, ll: [number, number], w: number, h: number) => { const p = map.latLngToContainerPoint(ll); if (p.x - w / 2 < 2 || p.x + w / 2 > size.x - 2 || p.y - h < top || p.y > bottom) { (el.parentElement ?? el).style.visibility = 'hidden'; return; } items.push({ el: el.parentElement ?? el, x: p.x, y: p.y - h / 2, w: w + gap * 2, h: h + gap * 2 }); };
    if (z < Z_DONG) {
      // 멀리서는 시·군·구 이름만. 누르면 동 단계로 확대
      for (const s of idx!.sgg.filter((s) => v.contains([s[0], s[1]]))) push(label(s[2], null, [s[0], s[1]], 'is-plain', `${s[2]}. 눌러서 확대`, () => map.flyTo([s[0], s[1]], Z_DONG + 1, { animate: !reduced() })), [s[0], s[1]]);
    } else {
      // 고른 동 → 말로 찾기에 맞는 동 → 두드러진 점이 있는 동(더 드문 것 먼저는 서버 순서 대신 가운데 가까운 순) → 이름만
      const mid = size.divideBy(2);
      const list = idx!.dong.filter((d) => v.contains([d[0], d[1]])).map((d) => {
        const on = query?.conds.length ? match(d) : tags(d).length > 0;
        return { d, on, k: (d === sel ? -1e9 : 0) + (on ? 0 : 1e6) + map.latLngToContainerPoint([d[0], d[1]]).distanceTo(mid) };
      }).sort((a, b) => a.k - b.k);
      for (const { d, on } of list) {
        const tg = on ? shown(d) : [];
        const line = tg.length ? tg.join(' · ') : null;
        push(label(d[2], line, [d[0], d[1]], d === sel ? 'is-sel' : on ? '' : 'is-plain', `${d[2]}${line ? `, ${line}` : ''}. 눌러서 동네 풀어 보기`, () => { if (d[7]) pick(d, false); else if (d[4]) go(d[4]); else map.flyTo([d[0], d[1]], Math.max(map.getZoom(), 14), { animate: !reduced() }); }), [d[0], d[1]]);
      }
    }
    const sz = todo.map(([el]) => [el.offsetWidth, el.offsetHeight] as const); // 읽기만 한꺼번에(레이아웃 한 번), 숨기기(쓰기)는 그 뒤에
    todo.forEach(([el, ll], i) => measure(el, ll, sz[i][0], sz[i][1]));
    placeLabels(items);
    if (query?.conds.length && !sel) paintCard();
  };
  map.on('moveend', () => void draw()); // 확대가 끝나면 zoomend·moveend가 둘 다 와서 두 번 그리던 것(2026-12-03 점검) → moveend만
  await draw();

  let me: ReturnType<typeof L.marker> | null = null;
  return {
    focus(_f: Focus) {},
    hover() {},
    resize() { place(); map.invalidateSize(); void draw(); },
    me(pt) { showMe(pt.lat, pt.lng); me?.remove(); me = L.marker([pt.lat, pt.lng], { icon: meIcon(L), keyboard: false, interactive: false, zIndexOffset: 4000 }).addTo(map); map.flyTo([pt.lat, pt.lng], 14, { animate: !reduced() }); },
    destroy() { ac.abort(); ctl.remove(); card.remove(); wrap.classList.remove('ex-map', 'ex-on-map'); releaseMap(map); },
  };
}
