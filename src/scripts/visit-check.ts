// 집 볼 때 체크리스트(2026-12-03 사용자 B안 '버튼 → 전체 화면'). 건물 화면의 '열기' 카드로 연다.
// - 누른 것·메모는 이 브라우저(localStorage)에만, 건물 id마다. 서버 전송·로그인 없음.
// - 판정 없음: 사람이 '괜찮아요/걸려요'를 누를 뿐. 담은 집 비교에는 '걸려요'를 누른 항목 이름만 보여 준다.
// - 열면 history 한 칸(주소는 그대로) → 폰 뒤로 가기가 닫기. Esc도 닫기.
import { VISIT_GROUPS, VISIT_ITEMS, VISIT_N } from '../lib/visit-check.ts';
import { announce } from './copy.ts';
import { toast } from './ui/toast.ts';

const KEY = 'dnkk:visit:v1';
const KEEP = 40; // 집 40곳까지(오래된 것부터 지움)
type Mark = 'o' | 'x';
export type Visit = { a: Record<string, Mark>; m: string; t: number };
type Store = Record<string, Visit>;

const read = (): Store => { try { const v = JSON.parse(localStorage.getItem(KEY) || '{}'); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; } catch { return {}; } };
const write = (s: Store) => {
  const ids = Object.keys(s).sort((a, b) => (s[b].t || 0) - (s[a].t || 0));
  for (const id of ids.slice(KEEP)) delete s[id];
  try { localStorage.setItem(KEY, JSON.stringify(s)); return true; } catch { return false; }
};
export const visitOf = (id: string): Visit | null => { const v = read()[id]; return v && typeof v.a === 'object' ? v : null; };
/** 담은 집 비교용: 본 개수 · 걸린 항목 이름 · 메모. 아직 안 봤으면 null */
export function visitSummary(id: string) {
  const v = visitOf(id);
  if (!v) return null;
  const seen = VISIT_ITEMS.filter((i) => v.a[i.id]);
  if (!seen.length && !v.m) return null;
  return { seen: seen.length, total: VISIT_N, flagged: VISIT_ITEMS.filter((i) => v.a[i.id] === 'x').map((i) => i.k), memo: v.m };
}

const h = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text?: string) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const CHECK = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';

/** 건물 화면의 '집 볼 때 체크리스트' 카드 */
export function visitCard(id: string, name: string): HTMLElement {
  const b = h('button', 'vc-card'); b.type = 'button';
  const ic = h('span', 'vc-card-i'); ic.innerHTML = CHECK;
  const tx = h('span', 'vc-card-t');
  const t = h('b', '', '집 볼 때 체크리스트'), s = h('small', '');
  tx.append(t, s);
  const go = h('span', 'vc-card-go', '열기');
  b.append(ic, tx, go);
  const paint = () => {
    const v = visitSummary(id);
    s.textContent = v ? `${VISIT_N}개 중 ${v.seen}개 봤어요${v.flagged.length ? ` · 걸린 것 ${v.flagged.length}개` : ''}` : `화장실 문·물 세기·곰팡이 등 ${VISIT_N}가지`;
    b.setAttribute('aria-label', `집 볼 때 체크리스트 열기, ${s.textContent}`);
  };
  paint();
  b.addEventListener('click', () => openVisit(id, name, b, paint));
  return b;
}

let open: HTMLElement | null = null;
export function openVisit(id: string, name: string, from?: HTMLElement, onClose?: () => void) {
  if (open) return;
  const store = read();
  const v: Visit = store[id] && typeof store[id].a === 'object' ? store[id] : { a: {}, m: '', t: 0 };
  let warned = false;
  const save = () => { v.t = Date.now(); const s = read(); s[id] = v; if (!write(s) && !warned) { warned = true; toast('이 브라우저는 저장을 막고 있어요(사생활 보호 모드 등). 누른 건 이 화면을 닫으면 사라져요.'); } };

  const wrap = h('div', 'vc-wrap');
  wrap.setAttribute('role', 'dialog'); wrap.setAttribute('aria-modal', 'true'); wrap.setAttribute('aria-labelledby', 'vc-h');
  const inner = h('div', 'vc-in');
  const top = h('div', 'vc-top');
  const back = h('button', 'vc-back'); back.type = 'button';
  back.innerHTML = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg><span>건물로</span>';
  const save1 = h('span', 'vc-saved', '이 기기에만 저장돼요');
  top.append(back, save1);
  const title = h('h2', 'vc-h', '집 볼 때 하나씩 눌러 봐요'); title.id = 'vc-h'; title.tabIndex = -1;
  const sub = h('p', 'vc-sub', `${name || '이름 없는 건물'} · 긴장하면 놓치기 쉬워요. 다 못 봐도 괜찮아요. 걸리는 건 집주인·중개사에게 물어보면 돼요.`);
  const body = h('div', 'vc-body');
  const rows: (() => void)[] = [];
  for (const g of VISIT_GROUPS) {
    const sec = h('section', 'vc-grp');
    const gh = h('h3', 'vc-grp-h'); gh.append(h('span', '', g.g), h('small', '', `${g.items.length}개`));
    const ul = h('ul', 'vc-list');
    for (const it of g.items) {
      const li = h('li', 'vc-it');
      const q = h('div', 'vc-q'); q.append(h('span', '', it.t)); if (it.s) q.append(h('small', '', it.s));
      const bs = h('div', 'vc-bs');
      const mk = (m: Mark, label: string) => {
        const b = h('button', `vc-b vc-b-${m}`, label); b.type = 'button';
        b.setAttribute('aria-label', `${it.t}: ${label}`);
        b.addEventListener('click', () => {
          if (v.a[it.id] === m) delete v.a[it.id]; else v.a[it.id] = m;
          save(); paint(); foot();
          announce(v.a[it.id] ? `${it.t}, ${label}로 표시했어요.` : `${it.t} 표시를 지웠어요.`);
        });
        return b;
      };
      const ok = mk('o', '괜찮아요'), no = mk('x', '마음에 걸려요');
      const paint = () => { ok.setAttribute('aria-pressed', String(v.a[it.id] === 'o')); no.setAttribute('aria-pressed', String(v.a[it.id] === 'x')); };
      paint(); rows.push(paint);
      bs.append(ok, no);
      li.append(q, bs);
      ul.append(li);
    }
    sec.append(gh, ul);
    body.append(sec);
  }
  // 메모 한 칸
  const ml = h('label', 'vc-memo');
  ml.append(h('span', '', '메모'));
  const ta = h('textarea'); ta.rows = 2; ta.maxLength = 200; ta.placeholder = '예: 냉장고 자리 60cm, 관리비 7만 원'; ta.value = v.m || '';
  ta.addEventListener('input', () => { v.m = ta.value; save(); });
  ml.append(ta);
  const tip = h('p', 'vc-tip');
  tip.append(document.createTextNode('걸린 게 있어도 괜찮아요. 고쳐 주기로 했다면 '));
  const a1 = h('a', '', '계약서 특약'); a1.href = '/guide/first/contract/';
  const a2 = h('a', '', '처음 집 구하는 10걸음'); a2.href = '/guide/first/';
  tip.append(a1, document.createTextNode('에 적어 두면 돼요. 처음이라면 '), a2, document.createTextNode('도 같이 봐요.'));
  const clr = h('button', 'vc-clear', '이 집 표시 모두 지우기'); clr.type = 'button';
  clr.addEventListener('click', () => { v.a = {}; v.m = ''; ta.value = ''; const s = read(); delete s[id]; write(s); rows.forEach((p) => p()); foot(); announce('이 집 표시를 모두 지웠어요.'); });
  body.append(ml, tip, clr);
  const bar = h('div', 'vc-bar');
  const prog = h('p', 'vc-prog'); prog.setAttribute('aria-live', 'polite');
  const done = h('button', 'v-btn pri vc-done', '다 봤어요'); done.type = 'button';
  bar.append(prog, done);
  const foot = () => {
    const n = VISIT_ITEMS.filter((i) => v.a[i.id]).length, x = VISIT_ITEMS.filter((i) => v.a[i.id] === 'x').length;
    prog.replaceChildren(h('b', '', `${VISIT_N}개 중 ${n}개`), document.createTextNode(` 봤어요${x ? ` · 걸린 것 ${x}개` : ''}`));
  };
  foot();
  inner.append(top, title, sub, body);
  wrap.append(inner, bar);
  document.body.append(wrap);
  document.documentElement.classList.add('vc-on');
  open = wrap;
  // 뒤로 가기로 닫기: 주소는 그대로 두고 history 한 칸만(폰 건물 화면 #bld=를 건드리지 않음)
  let pushed = true;
  history.pushState({ ...(history.state ?? {}), vc: 1 }, '', location.href);
  const close = () => {
    if (!open) return;
    open.remove(); open = null;
    document.documentElement.classList.remove('vc-on');
    removeEventListener('popstate', onPop); document.removeEventListener('keydown', onKey); document.removeEventListener('dnkk:swap', onSwap);
    onClose?.(); document.dispatchEvent(new CustomEvent('visit:change', { detail: id }));
    from?.focus();
  };
  const onPop = () => { pushed = false; close(); };
  const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') shut(); };
  const onSwap = () => close();
  const shut = () => { if (pushed) { pushed = false; history.back(); } else close(); };
  addEventListener('popstate', onPop); document.addEventListener('keydown', onKey); document.addEventListener('dnkk:swap', onSwap);
  back.addEventListener('click', shut); done.addEventListener('click', shut);
  title.focus();
}
