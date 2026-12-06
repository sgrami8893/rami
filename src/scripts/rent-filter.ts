// 전월세 지도 '가격'·'면적' 범위 필터(2026-11-30 사용자 '가격 필터도 내가 설정', '평수 필터, ㎡랑 평 같이').
// - 지도 위 필터 줄의 칩 하나를 누르면 바로 아래에 작은 판이 열린다: 자주 쓰는 구간 버튼(한 번에 끝) + 두 손잡이 막대(직접 맞춤).
//   고르는 즉시 지도에 적용(적용 버튼 없음). 판 밖을 누르거나 '완료'·Esc로 닫는다.
// - 값은 주소(?pj=·pd=·pm=·ar=)에 적어 둔다: 지도를 움직여 다른 지역 화면으로 넘어가도(soft-nav가 ?를 이어 감) 그대로, 공유·새로고침도 그대로.
//   전세(pj)와 월세(pd 보증금·pm 월세)는 따로 기억해서 전세↔월세를 바꿔도 각자 값이 남는다.
// - 판정은 예산 찾기와 같은 함수(rent-budget-core.ts fits). 동네 칸은 중위값, 건물 알약은 대표 가격(최근 1년 중위)으로 거른다.
// - 면적은 동네 칸 가격엔 면적별 자료가 없어(표본 작음) 건물 알약에만 적용된다. 판 안에 한 줄로 알린다.
// 막대는 브라우저 기본 모양 대신 사이트 디자인(input[type=range] 두 개를 겹쳐 키보드·화면 읽기는 그대로).
import { announce } from './copy.ts';
import { fits, inRng, short, type Rng, type PriceRange } from './rent-budget-core.ts';
import { rentMode } from './v2-rent-mode.ts';
import { py } from '../lib/pyeong.ts';

export type Key = 'pj' | 'pd' | 'pm' | 'ar';
// 막대 눈금(만 원·㎡). 맨 끝 null = 끝없음('~이상')
const STEPS: Record<Key, (number | null)[]> = {
  pj: [0, 3000, 5000, 7000, 10000, 15000, 20000, 25000, 30000, 40000, 50000, 70000, 100000, null],
  pd: [0, 300, 500, 1000, 2000, 3000, 5000, 10000, 20000, null],
  pm: [0, 20, 30, 40, 50, 60, 70, 80, 100, 150, 200, null],
  ar: [0, 20, 30, 40, 50, 60, 70, 85, 100, 135, null],
};
// 자주 쓰는 구간(한 번 누르면 끝)
const PRESETS: Record<Key, Rng[]> = {
  pj: [[0, 10000], [10000, 20000], [20000, 30000], [30000, 50000], [50000, null]],
  pd: [[0, 1000], [1000, 3000], [3000, 10000], [10000, null]],
  pm: [[0, 50], [50, 80], [80, 150], [150, null]],
  ar: [[0, 40], [40, 60], [60, 85], [85, null]],
};
const NAME: Record<Key, string> = { pj: '전세 보증금', pd: '보증금', pm: '월세', ar: '전용면적' };

// ---- 상태(주소) ----
const parse = (v: string | null): Rng | null => {
  const m = v?.match(/^(\d+)-(\d*)$/);
  if (!m) return null;
  const lo = Number(m[1]), hi = m[2] === '' ? null : Number(m[2]);
  return hi !== null && hi < lo ? null : [lo, hi];
};
export const get = (k: Key): Rng | null => parse(new URLSearchParams(location.search).get(k));
const isAll = (r: Rng | null) => !r || (r[0] === 0 && r[1] === null);
const set = (k: Key, r: Rng | null) => {
  const u = new URL(location.href);
  if (isAll(r)) u.searchParams.delete(k); else u.searchParams.set(k, `${r![0]}-${r![1] ?? ''}`);
  if (u.href === location.href) return;
  history.replaceState(history.state, '', u.href);
  void import('./soft-nav.ts').then((s) => s.noteUrl());
};
/** 지금 보는 전세/월세의 가격 범위. 둘 다 전체면 null */
export const priceRange = (k = rentMode().k): PriceRange | null => {
  if (k === 'j') { const r = get('pj'); return isAll(r) ? null : { dep: r!, mon: [0, null] }; }
  const d = get('pd'), m = get('pm');
  return isAll(d) && isAll(m) ? null : { dep: d ?? [0, null], mon: m ?? [0, null] };
};
/** 가격 필터 판정: 범위가 없으면 항상 true */
export const priceOk = (dep: number, mon: number | null, k = rentMode().k) => { const r = priceRange(k); return !r || fits(k, dep, mon, r); };
export const areaRange = (): Rng => get('ar') ?? [0, null];
export const areaOk = (a: number) => inRng(Math.round(a), areaRange());
export const filterOn = () => !!priceRange() || !isAll(get('ar'));

// ---- 글자 ----
// 1억 미만 천 단위는 '3천'(짧게, 폰 한 줄에 구간 버튼이 다 들어가게)
const money = (k: Key, v: number) => (k === 'pm' ? `${v}만` : v === 0 ? '0' : v < 10000 && v % 1000 === 0 ? `${v / 1000}천` : short(v));
/** 면적 구간 글자 두 쪽: 평(먼저)과 ㎡(괄호). 평 먼저 규칙(2026-12-05)은 src/lib/pyeong.ts */
const arParts = ([lo, hi]: Rng) => ({
  p: hi === null ? `${py(lo)}평 이상` : lo === 0 ? `${py(hi)}평 이하` : `${py(lo)}~${py(hi)}평`,
  m: hi === null ? `${lo}㎡ 이상` : lo === 0 ? `${hi}㎡ 이하` : `${lo}~${hi}㎡`,
});
/** '1~2억', '2억 이상', '1억 이하', 면적은 '12~18평(40~60㎡)'(full=false면 '12~18평') */
export const rngText = (k: Key, r: Rng, full = true) => {
  const [lo, hi] = r;
  if (k === 'ar') { const { p, m } = arParts(r); return full ? `${p}(${m})` : p; }
  const pre = k === 'pm' ? '월 ' : '';
  if (hi === null) return lo === 0 ? '전체' : `${pre}${money(k, lo)} 이상`;
  if (lo === 0) return `${pre}${money(k, hi)} 이하`;
  // 같은 단위면 앞 단위 생략: '1~2억', '월 50~80만'
  const a = money(k, lo), b = money(k, hi);
  const ua = a.replace(/[\d.,]/g, ''), ub = b.replace(/[\d.,]/g, '');
  return `${pre}${ua === ub ? a.replace(ua, '') : a}~${b}`;
};
const rngSay = (k: Key, r: Rng) => rngText(k, r).replace(/㎡/g, '제곱미터').replace('(', ', ').replace(')', '').replace(/~/g, '에서 ');
/** 칩 글자: 아무것도 안 골랐으면 '가격'·'면적' */
const chipText = (which: 'p' | 'a') => {
  if (which === 'a') { const r = get('ar'); return isAll(r) ? '면적' : rngText('ar', r!, false); }
  if (rentMode().k === 'j') { const r = get('pj'); return isAll(r) ? '가격' : rngText('pj', r!); }
  const d = get('pd'), m = get('pm');
  if (isAll(d) && isAll(m)) return '가격';
  return [isAll(d) ? '' : `보증금 ${rngText('pd', d!)}`, isAll(m) ? '' : rngText('pm', m!)].filter(Boolean).join(' · ');
};

// ---- 판(popover) ----
const h = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text?: string) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
let pop: HTMLElement | null = null, popFor: HTMLButtonElement | null = null;
const fire = () => document.dispatchEvent(new CustomEvent('rent:mode', { detail: rentMode() }));

/** 한 가지 값(가격·월세·면적)의 구간 버튼 + 두 손잡이 막대 */
function block(k: Key, onChange: () => void) {
  const steps = STEPS[k];
  const box = h('section', 'rf-blk'); box.setAttribute('aria-label', NAME[k]);
  const head = h('div', 'rf-head');
  const t = h('h3', 'rf-t', NAME[k]);
  const val = h('p', 'rf-val'); val.setAttribute('aria-live', 'polite');
  head.append(t, val);
  const chips = h('div', 'rf-chips'); chips.style.setProperty('--n', String(PRESETS[k].length)); chips.setAttribute('role', 'group'); chips.setAttribute('aria-label', `${NAME[k]} 빠르게 고르기`);
  const idxOf = (v: number | null) => { const i = steps.indexOf(v); if (i >= 0) return i; if (v === null) return steps.length - 1; let j = 0; while (j < steps.length - 2 && (steps[j + 1] as number) <= v) j++; return j; };
  const cur = (): [number, number] => { const r = get(k) ?? [0, null]; return [idxOf(r[0]), idxOf(r[1])]; };
  const slider = h('div', 'rf-slider');
  const fillEl = h('span', 'rf-fill'); fillEl.setAttribute('aria-hidden', 'true');
  const mk = (which: 'lo' | 'hi') => { const x = h('input', `rf-in rf-${which}`); x.type = 'range'; x.min = '0'; x.max = String(steps.length - 1); x.step = '1'; x.setAttribute('aria-label', `${NAME[k]} ${which === 'lo' ? '최소' : '최대'}`); return x; };
  const lo = mk('lo'), hi = mk('hi');
  slider.append(fillEl, lo, hi);
  const ends = h('div', 'rf-ends'); ends.setAttribute('aria-hidden', 'true');
  ends.append(h('span', '', k === 'ar' ? '0평' : '0'), h('span', '', k === 'ar' ? `${py(steps[steps.length - 2] as number)}평 넘게` : `${money(k, steps[steps.length - 2] as number)} 넘게`));
  const paint = () => {
    const [a, b] = cur();
    lo.value = String(a); hi.value = String(b);
    const n = steps.length - 1;
    fillEl.style.left = `${(a / n) * 100}%`; fillEl.style.right = `${100 - (b / n) * 100}%`;
    const vt = (i: number) => { const v = steps[i]; return v === null ? '제한 없음' : k === 'ar' ? `약 ${py(v)}평, ${v}제곱미터` : k === 'pm' ? `월 ${v}만 원` : v === 0 ? '0원' : `${short(v)} 원`; };
    lo.setAttribute('aria-valuetext', vt(a)); hi.setAttribute('aria-valuetext', vt(b));
    const r: Rng = [steps[a] as number, steps[b]];
    val.textContent = isAll(r) ? '전체' : rngText(k, r);
    chips.querySelectorAll<HTMLButtonElement>('button').forEach((c) => c.setAttribute('aria-pressed', String(c.dataset.v === `${r[0]}-${r[1] ?? ''}`)));
  };
  for (const r of PRESETS[k]) {
    const c = h('button', 'rf-chip');
    c.type = 'button'; c.dataset.v = `${r[0]}-${r[1] ?? ''}`;
    // 버튼 글자는 짧게('~1억', '1~2억', '5억~'), 화면 읽기는 '1억 이하'처럼 풀어서
    const tight = (t: string) => t.replace(/^월 /, '').replace(/^(.+) 이하$/, '~$1').replace(/^(.+) 이상$/, '$1~');
    if (k === 'ar') { const { p, m } = arParts(r); c.append(h('b', '', tight(p)), h('small', '', tight(m))); } else c.textContent = tight(rngText(k, r));
    c.setAttribute('aria-label', rngSay(k, r));
    c.addEventListener('click', () => { const same = c.getAttribute('aria-pressed') === 'true'; set(k, same ? null : r); paint(); onChange(); });
    chips.append(c);
  }
  const onIn = (which: 'lo' | 'hi') => {
    let a = Number(lo.value), b = Number(hi.value);
    if (a >= b) { if (which === 'lo') a = b - 1; else b = a + 1; }
    set(k, [steps[a] as number, steps[b]]); paint(); onChange();
  };
  lo.addEventListener('input', () => onIn('lo')); hi.addEventListener('input', () => onIn('hi'));
  // 막대 아무 곳이나 누르면 가까운 손잡이가 그리로(두 input 모두 손잡이만 누를 수 있게 해 둠)
  slider.addEventListener('pointerdown', (e) => {
    if ((e.target as Element).closest('input')) return; // 손잡이를 잡은 것(막대 input은 손잡이만 눌림)
    const rc = slider.getBoundingClientRect(); const n = steps.length - 1;
    const i = Math.round(((e.clientX - rc.left - 14) / (rc.width - 28)) * n);
    if (i < 0 || i > n) return;
    const a = Number(lo.value), b = Number(hi.value);
    const target = Math.abs(i - a) <= Math.abs(i - b) && !(i > b) ? lo : hi;
    if ((target === lo ? a : b) === i) return;
    target.value = String(i); onIn(target === lo ? 'lo' : 'hi');
  });
  box.append(head, chips, slider, ends);
  paint();
  return { el: box, paint };
}

function close(focus = true) {
  if (!pop) return;
  pop.remove(); pop = null;
  document.removeEventListener('pointerdown', outside, true);
  document.removeEventListener('keydown', esc, true);
  window.removeEventListener('resize', place);
  popFor?.setAttribute('aria-expanded', 'false');
  if (focus) popFor?.focus({ preventScroll: true });
  popFor = null;
  paintChips();
}
const outside = (e: Event) => { const t = e.target as Node; if (pop && !pop.contains(t) && !popFor?.contains(t)) close(false); };
const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); close(); } };
const place = () => {
  if (!pop || !popFor) return;
  const r = popFor.getBoundingClientRect();
  const W = Math.min(360, window.innerWidth - 24);
  pop.style.width = `${W}px`;
  pop.style.top = `${Math.round(r.bottom + 8)}px`;
  pop.style.left = `${Math.round(Math.max(12, Math.min(r.left, window.innerWidth - W - 12)))}px`;
  pop.style.maxHeight = `${Math.max(200, window.innerHeight - r.bottom - 20)}px`;
};

/** 가격·면적 판 내용(구간 버튼 + 막대 + 안내 한 줄)을 box 안에 그린다. 지도 위 판 말고 다른 곳(예: 필터 시트)에서도 같은 판을 쓰도록 따로 뺐다.
 *  돌려주는 paint()로 바깥에서 값이 바뀌었을 때 다시 칠한다 */
export function mountFilterPanel(box: HTMLElement, which: 'p' | 'a') {
  const k = rentMode().k;
  const keys: Key[] = which === 'a' ? ['ar'] : k === 'j' ? ['pj'] : ['pd', 'pm'];
  const blocks = keys.map((x) => block(x, () => { paintChips(); fire(); }));
  const note = h('p', 'rf-note', which === 'a'
    ? '건물이 보일 만큼 확대하면 그 면적 거래로만 가격을 보여 줘요. 평은 ㎡를 3.3으로 나눠 반올림한 어림값이에요.'
    : `동네는 최근 12개월 시세, 건물은 최근 1년 대표 가격으로 걸러요. 범위 밖 동네는 회색이에요.`);
  box.append(...blocks.map((b) => b.el), note);
  return { keys, blocks, paint: () => blocks.forEach((b) => b.paint()) };
}

function open(btn: HTMLButtonElement) {
  const which = btn.dataset.rmF as 'p' | 'a';
  close(false);
  popFor = btn;
  pop = h('div', 'rf-pop');
  pop.id = 'rf-pop'; pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-label', which === 'a' ? '면적 고르기' : '가격 고르기');
  const { keys, blocks } = mountFilterPanel(pop, which);
  const foot = h('div', 'rf-foot');
  const reset = h('button', 'rf-reset', '초기화'); reset.type = 'button';
  reset.addEventListener('click', () => { keys.forEach((x) => set(x, null)); blocks.forEach((b) => b.paint()); paintChips(); fire(); announce(`${which === 'a' ? '면적' : '가격'} 조건을 풀었어요.`); });
  const done = h('button', 'rf-done', '완료'); done.type = 'button';
  done.addEventListener('click', () => close());
  foot.append(reset, done);
  pop.append(foot);
  document.body.append(pop);
  btn.setAttribute('aria-expanded', 'true');
  place();
  window.addEventListener('resize', place);
  setTimeout(() => { document.addEventListener('pointerdown', outside, true); document.addEventListener('keydown', esc, true); }, 0);
  pop.querySelector<HTMLElement>('.rf-chip')?.focus({ preventScroll: true });
}

export function paintChips() {
  document.querySelectorAll<HTMLButtonElement>('[data-rm-f]').forEach((b) => {
    const which = b.dataset.rmF as 'p' | 'a';
    const txt = chipText(which);
    const on = which === 'a' ? !isAll(get('ar')) : !!priceRange();
    b.querySelector('.rf-cur')!.textContent = txt;
    b.classList.toggle('is-on', on);
    b.setAttribute('aria-label', on ? `${which === 'a' ? '면적' : '가격'} 조건 ${txt}, 바꾸기` : `${which === 'a' ? '면적' : '가격'}으로 거르기`);
  });
}

let started = false;
export function initRentFilter() {
  paintChips();
  if (started) return;
  started = true;
  document.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLButtonElement>('[data-rm-f]');
    if (!b) return;
    if (popFor === b) close(); else open(b);
  });
  // 본문이 바뀌거나(soft-nav) 전세↔월세를 바꾸면 칩 글자만 다시(판은 닫는다: 다른 값의 판이 남지 않게)
  document.addEventListener('dnkk:swap', () => { close(false); requestAnimationFrame(paintChips); });
  document.addEventListener('rent:mode', () => { if (pop && popFor && !document.contains(popFor)) close(false); paintChips(); });
}

/** 가격·면적 조건 모두 풀기(필터 시트 '초기화') */
export function clearFilters() {
  (['pj', 'pd', 'pm', 'ar'] as Key[]).forEach((k) => set(k, null));
  paintChips(); fire();
}
/** 켠 가격·면적 조건 수(필터 버튼 배지) */
export const filterCount = () => (priceRange() ? 1 : 0) + (isAll(get('ar')) ? 0 : 1);
