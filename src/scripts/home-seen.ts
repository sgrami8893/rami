// 본 집 값 넣어 보기(2026-12-02 C안, B안 '집 구경' 다음): 부동산 앱에서 본 집의 보증금(월세면 월세도)을 넣으면
// 건물 이력에서 지금 고른 넓이·전세/월세의 최근 3년 실제 계약과 나란히 보여 준다.
// - 넣은 값은 이 기기 안에서만 계산하고 어디로도 보내지 않는다(담으면 이 브라우저에만 저장).
// - 좋다·나쁘다·적정 같은 말 없이 범위와 '가장 최근 계약보다 N 많아요/적어요'만.
import { easy } from './rent-bld.ts';
import { readHomes, toggleHome, type HomeCand, HOME_KEY } from './home-cand.ts';
import { m2py } from '../lib/pyeong.ts';
import { announce } from './copy.ts';
import { loanLine, type Rent } from './loan-ui.ts';

type Deal = { m: number; dep: number; mon: number };
export type Seen = { k: 'j' | 'w'; dep: number; mon: number; area: number };

/** '1억 9천', '1.9억', '19000', '19,000만' 같은 글을 만 원으로 */
export function parseWon(s: string): number | null {
  const t = s.replace(/[\s,원]/g, '');
  if (!t) return null;
  if (/^\d+(\.\d+)?$/.test(t)) return Math.round(Number(t));
  const m = t.match(/^(?:(\d+(?:\.\d+)?)억)?(?:(\d+)천)?(?:(\d+)(?:만)?)?$/);
  if (!m || (!m[1] && !m[2] && !m[3])) return null;
  return Math.round(Number(m[1] ?? 0) * 10000 + Number(m[2] ?? 0) * 1000 + Number(m[3] ?? 0));
}
const ymText = (from: string, m: number) => { const t = Number(from.slice(0, 4)) * 12 + Number(from.slice(5, 7)) - 1 + m; return `${Math.floor(t / 12)}.${String((t % 12) + 1).padStart(2, '0')}`; };
/** 차이 글자: '1억 원 적어요' / 이어 쓸 땐 '1억 원 적고'(93번: 쉼표로 두 '요'를 잇지 않는다) */
const gap = (v: number, and = false) => (v > 0 ? `${easyGap(v)} 원 ${and ? '많고' : '많아요'}` : v < 0 ? `${easyGap(-v)} 원 ${and ? '적고' : '적어요'}` : and ? '같고' : '같아요');
/** 정확한 금액 '1억 7,088만'(가장 최근 계약은 차이 숫자와 맞게 정확히) */
const exact = (v: number) => { const e = Math.floor(v / 10000), r = v % 10000; return `${e ? `${e}억` : ''}${e && r ? ' ' : ''}${r || !e ? `${r.toLocaleString('ko-KR')}만` : ''}`; };
const easyGap = (v: number) => exact(v);
const h = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text?: string) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
let uid = 0;

/** 건물 이력 안의 상자. update(넓이, 전세/월세, 그 넓이의 3년 계약)로 다시 그린다 */
export function seenBox(home: HomeCand, from: string) {
  const id = `seen${++uid}`;
  const box = h('section', 'home-seen');
  box.setAttribute('aria-labelledby', `${id}-h`);
  const head = h('h4', 'home-seen-h', '부동산 앱에서 본 집, 값 넣어 보기'); head.id = `${id}-h`;
  const sub = h('p', 'home-seen-s', '같은 넓이의 실제 계약과 나란히 보여 줘요. 넣은 값은 이 기기 안에서만 써요.');
  const form = h('form', 'home-seen-f');
  const mk = (label: string, ph: string, suffix: string) => {
    const l = h('label', 'home-seen-i'); const sp = h('span', '', label);
    const inp = h('input'); inp.type = 'text'; inp.inputMode = 'numeric'; inp.autocomplete = 'off'; inp.placeholder = ph;
    l.append(sp, inp, h('em', '', suffix)); return { l, inp };
  };
  const dep = mk('보증금', '예: 1억 9천', ''), mon = mk('월세', '예: 55', '만');
  const go = h('button', 'v-btn sec', '보기'); go.type = 'submit';
  form.append(dep.l, mon.l, go);
  const out = h('div', 'home-seen-o'); out.setAttribute('aria-live', 'polite');
  box.append(head, sub, form, out);
  let cur: { area: number; k: 'j' | 'w'; deals: Deal[]; rent: Rent } | null = null;
  const sido = home.file.split('__')[0] || '';
  // 담은 집에 이 값이 있으면 채워 둔다
  const saved = (readHomes().find((x) => x.id === home.id) as (HomeCand & { seen?: Seen }) | undefined)?.seen;
  if (saved) { dep.inp.value = easy(saved.dep); mon.inp.value = saved.mon ? String(saved.mon) : ''; }
  const show = () => {
    out.replaceChildren();
    if (!cur) return;
    const d = parseWon(dep.inp.value), m = cur.k === 'w' ? parseWon(mon.inp.value) : 0;
    if (d === null || (cur.k === 'w' && m === null)) return;
    const ds = [...cur.deals].sort((a, b) => b.m - a.m);
    if (!ds.length) { out.append(h('p', '', `이 넓이는 최근 3년 ${cur.k === 'j' ? '전세' : '월세'} 계약이 없어요. 위에서 다른 넓이를 골라 보세요.`)); return; }
    const last = ds[0];
    const p1 = h('p', 'home-seen-r');
    if (cur.k === 'j') {
      const lo = Math.min(...ds.map((x) => x.dep)), hi = Math.max(...ds.map((x) => x.dep));
      p1.append(document.createTextNode(`같은 넓이(${m2py(cur.area)}) 최근 3년 전세 ${ds.length}건은 `), h('b', '', lo === hi ? easy(lo) : `${easy(lo)}~${easy(hi)}`), document.createTextNode('이에요.'));
      const p2 = h('p', 'home-seen-r');
      p2.append(document.createTextNode(`넣은 값 ${exact(d)}은 가장 최근 계약(${ymText(from, last.m)} ${exact(last.dep)})보다 `), h('b', '', gap(d - last.dep)), document.createTextNode('.'));
      out.append(p1, strip(ds.map((x) => x.dep), d), p2);
      // 전세대출 이자 한 줄(2026-12-02, loan-ui.ts) — 공식 금리표와 맞춰 본 뒤에만 보임
      const ln = loanLine({ dep: d, sido, rent: cur.rent });
      if (ln) out.append(ln);
    } else {
      const ml = Math.min(...ds.map((x) => x.mon)), mh = Math.max(...ds.map((x) => x.mon));
      p1.append(document.createTextNode(`같은 넓이(${m2py(cur.area)}) 최근 3년 월세 ${ds.length}건은 `), h('b', '', ml === mh ? `월 ${ml}만` : `월 ${ml}~${mh}만`), document.createTextNode('이에요.'));
      const p2 = h('p', 'home-seen-r');
      p2.append(document.createTextNode(`가장 최근 계약은 ${ymText(from, last.m)} 보증금 ${exact(last.dep)} · 월 ${last.mon}만이에요. 넣은 값은 보증금이 `), h('b', '', gap(d - last.dep, true)), document.createTextNode(', 월세가 '), h('b', '', gap(m! - last.mon)), document.createTextNode('.'));
      out.append(p1, strip(ds.map((x) => x.mon), m!), p2);
    }
    out.append(h('p', 'home-seen-n', '층·방향·수리 상태에 따라 같은 넓이도 값이 달라요. 판단이 아니라 기록이에요.'));
    const keep = h('button', 'v-btn sec mt-2', '이 값으로 담기'); keep.type = 'button';
    keep.addEventListener('click', () => {
      const seen: Seen = { k: cur!.k, dep: d, mon: m ?? 0, area: cur!.area };
      let list = readHomes() as (HomeCand & { seen?: Seen })[];
      if (!list.some((x) => x.id === home.id)) { if (!toggleHome(home)) return; list = readHomes(); }
      list = list.map((x) => (x.id === home.id ? { ...x, seen } : x));
      try { localStorage.setItem(HOME_KEY, JSON.stringify(list)); } catch { /* 저장 못 해도 화면은 그대로 */ }
      document.dispatchEvent(new CustomEvent('home:cand', { detail: list.length }));
      announce('본 값과 함께 담았어요. 담은 집 비교에서 같이 보여 줘요.');
      keep.textContent = '담았어요';
    });
    out.append(keep);
  };
  form.addEventListener('submit', (e) => { e.preventDefault(); show(); });
  document.addEventListener('loan:change', () => { if (box.isConnected) show(); });
  return {
    el: box,
    update(area: number, k: 'j' | 'w', deals: Deal[], all: Deal[] = deals) {
      // 같은 넓이 가장 최근 월세 계약(전세대출 계산 판의 '월세였다면'에 씀)
      const w = all.filter((x) => x.mon > 0).sort((a, b) => b.m - a.m || b.mon - a.mon)[0];
      cur = { area, k, deals, rent: w ? { dep: w.dep, mon: w.mon, ym: ymText(from, w.m) } : null };
      mon.l.hidden = k === 'j';
      dep.inp.placeholder = k === 'j' ? '예: 1억 9천' : '예: 1천';
      show();
    },
  };
}

/** 점 줄: 실제 계약 점 + 넣은 값 표시(색만이 아니라 글자 '본 집'도) */
function strip(vs: number[], v: number) {
  const lo = Math.min(...vs, v), hi = Math.max(...vs, v), w = 300, pad = 14;
  const x = (n: number) => (hi === lo ? w / 2 : pad + ((n - lo) / (hi - lo)) * (w - pad * 2));
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg'); svg.setAttribute('viewBox', `0 0 ${w} 46`); svg.setAttribute('class', 'home-seen-svg'); svg.setAttribute('aria-hidden', 'true');
  const line = document.createElementNS(ns, 'line'); Object.entries({ x1: pad, x2: w - pad, y1: 32, y2: 32, stroke: '#DDE1E6' }).forEach(([k, val]) => line.setAttribute(k, String(val))); svg.append(line);
  for (const n of vs) { const c = document.createElementNS(ns, 'circle'); Object.entries({ cx: x(n), cy: 32, r: 5, fill: '#3B7366', 'fill-opacity': .75 }).forEach(([k, val]) => c.setAttribute(k, String(val))); svg.append(c); }
  const mk = document.createElementNS(ns, 'path'); mk.setAttribute('d', `M${x(v)} 24 l-5 -8 h10 z`); mk.setAttribute('fill', '#191F28'); svg.append(mk);
  const t = document.createElementNS(ns, 'text'); t.setAttribute('x', String(Math.min(Math.max(x(v), 22), w - 22))); t.setAttribute('y', '11'); t.setAttribute('text-anchor', 'middle'); t.setAttribute('font-size', '11'); t.setAttribute('font-weight', '700'); t.setAttribute('fill', '#191F28'); t.textContent = '본 집'; svg.append(t);
  return svg;
}
