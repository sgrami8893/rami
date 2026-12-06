// 전세대출 이자(2026-12-02 사용자 "대출이자나 이런거도 같이 볼수있음좋겠는데 디딤돌등등", "계산도되고", 은행은 빼고 링크만).
// 1) 건물 이력 '본 집 값 넣어 보기'에서 전세 보증금을 넣으면 그 아래 한 줄: 나는(청년·신혼부부·그 밖) 칩 + '한 달 이자 약 N만 원'
// 2) '계산 바꾸기' → 화면 전체를 덮는 판(#loan, '뒤로'가 닫기): 보증금·나·연소득 → 한 달 이자, 빌리는 돈/내 돈 막대,
//    나라 전세대출 금리 범위 그래프(내 칸 점), 같은 넓이 최근 월세와 한 달 나가는 돈, 우대 칩, 지자체 이자 지원, 고지·출처
// - 나라 금리표만, 판정·추천 없음. 넣은 값과 고른 칩은 이 기기(localStorage)에만.
// - 공식 표와 맞춰 보기 전(rates.json checked 빈 값)에는 화면에 안 나온다. 미리 보기: 주소 끝 ?loan=1
import { LOAN, WHO, INCOMES, calcLoan, mainProduct, cellRate, cutsFor, minRate, maxRate, won, manWon, loanReady, type Who, type Product } from '../lib/loan.ts';
import { kcSpans, kcBars, kcSeg } from '../lib/kc.ts';

const KEY = 'dnkk:loan:v1';
type St = { who: Who | null; inc: number; cuts: string[] };
const read = (): St => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || '{}');
    return { who: ['y', 'n', 'o'].includes(v.who) ? v.who : null, inc: INCOMES.some((x) => x.k === v.inc) ? v.inc : 4000, cuts: Array.isArray(v.cuts) ? v.cuts.filter((x: unknown) => typeof x === 'string') : [] };
  } catch { return { who: null, inc: 4000, cuts: [] }; }
};
const save = (s: St) => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* 저장 못 해도 화면은 그대로 */ } };
const today = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
const h = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text?: string) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const ymKo = (s: string) => `${Number(s.slice(0, 4))}년 ${Number(s.slice(5, 7))}월`;

/** 보여도 되나: 공식 표와 맞춰 봤거나, 미리 보기(?loan=1, 이 탭 동안) */
export function loanOn(): boolean {
  if (loanReady()) return true;
  try {
    if (new URLSearchParams(location.search).has('loan')) sessionStorage.setItem('dnkk:loan:preview', '1');
    return sessionStorage.getItem('dnkk:loan:preview') === '1';
  } catch { return false; }
}

export type Rent = { dep: number; mon: number; ym: string } | null;
export type LoanCtx = { dep: number; sido: string; rent: Rent; area?: string };

function chips<T extends string | number>(label: string, items: { k: T; l: string; s?: string }[], cur: T | null, on: (k: T) => void) {
  const g = h('div', 'loan-chips'); g.setAttribute('role', 'group'); g.setAttribute('aria-label', label);
  for (const it of items) {
    const b = h('button', 'loan-chip'); b.type = 'button'; b.setAttribute('aria-pressed', String(it.k === cur));
    b.append(document.createTextNode(it.l)); if (it.s) b.append(h('small', '', it.s));
    b.addEventListener('click', () => on(it.k));
    g.append(b);
  }
  return g;
}

/** 본 집 값 상자 안 한 줄. 같은 상자에서 다시 그릴 때마다 새로 만든다 */
export function loanLine(ctx: LoanCtx): HTMLElement | null {
  if (!loanOn()) return null;
  const box = h('div', 'loan-line');
  const draw = () => {
    const s = read();
    box.replaceChildren(h('p', 'loan-q', '이 보증금으로 나라 전세대출을 받으면 · 나는'),
      chips('나는', WHO.map((w) => ({ k: w.k, l: w.l, s: w.s })), s.who, (k) => { save({ ...s, who: k }); draw(); }));
    if (!s.who) return;
    const c = calcLoan(ctx.dep, s.who, s.inc, s.cuts, today());
    const res = h('p', 'loan-mo');
    if (c.ok) {
      res.append(h('b', '', `한 달 이자 ${manWon(c.monthly)}`), h('span', '', `${c.p.name} 연 ${c.rate}% · ${won(c.loan)} 빌리면`));
    } else res.append(h('span', '', c.why));
    const foot = h('div', 'loan-foot');
    foot.append(h('span', '', `연소득 ${INCOMES.find((x) => x.k === s.inc)!.l}로 셌어요 · ${ymKo(LOAN.asOf)} 금리`));
    const more = h('button', 'loan-more', '계산 바꾸기 ›'); more.type = 'button';
    more.addEventListener('click', () => openLoan(ctx, more));
    foot.append(more);
    box.append(res, foot);
  };
  draw();
  return box;
}

/** 건물 화면 맨 위 한 줄(2026-12-02 사용자 '추천으로' 1 A안): 값을 넣지 않아도 이 넓이 가장 최근 전세로 한 달 이자를 보여 준다.
 *  '나는'을 고른 적 없으면 청년(대상 사용자 20~30대) 기준이라고 적는다. 누르면 계산 판. */
export function loanTop(ctx: LoanCtx & { ym: string }): HTMLElement | null {
  if (!loanOn() || !(ctx.dep > 0)) return null;
  const s = read();
  const who: Who = s.who ?? 'y';
  const c = calcLoan(ctx.dep, who, s.inc, s.cuts, today());
  const box = h('button', 'loan-top'); box.type = 'button';
  const t = h('span', 'loan-top-t');
  t.append(document.createTextNode(`최근 전세 ${won(ctx.dep)}(${ctx.ym})이면`), h('br'));
  if (c.ok) {
    t.append(h('b', '', `나라 전세대출 한 달 이자 ${manWon(c.monthly)}`), h('small', '', ` ${WHO.find((w) => w.k === who)!.l} 기준`));
  } else t.append(h('b', '', c.why));
  box.append(t, h('span', 'loan-top-go', '나에게 맞게 ›'));
  box.addEventListener('click', () => openLoan(ctx, box));
  return box;
}

let open: HTMLElement | null = null;
/** 계산 판(PC·폰 모두 화면 전체). 주소 끝 #loan, '뒤로'가 닫기 */
export function openLoan(ctx: LoanCtx, from?: HTMLElement) {
  if (open) return;
  const wrap = h('div', 'home-cmp-wrap loan-wrap');
  wrap.setAttribute('role', 'dialog'); wrap.setAttribute('aria-modal', 'true'); wrap.setAttribute('aria-labelledby', 'loan-h');
  const inner = h('div', 'home-cmp-in loan-in');
  const top = h('div', 'home-cmp-top');
  const back = h('button', 'home-cmp-back'); back.type = 'button';
  back.innerHTML = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg><span>돌아가기</span>';
  const title = h('h2', 'home-cmp-h', '전세대출 이자 계산'); title.id = 'loan-h'; title.tabIndex = -1;
  top.append(back, title, h('p', 'home-cmp-sub', '나라에서 빌려주는 전세대출(버팀목)로 계산해요.'));
  const body = h('div', 'loan-body');
  inner.append(top, body); wrap.append(inner);
  document.body.append(wrap);
  document.documentElement.classList.add('home-cmp-on');
  open = wrap;
  let pushed = false;
  if (location.hash !== '#loan') { history.pushState(history.state, '', `${location.pathname}${location.search}#loan`); pushed = true; }
  const close = () => {
    if (!open) return;
    open.remove(); open = null;
    document.documentElement.classList.remove('home-cmp-on');
    removeEventListener('popstate', onPop); document.removeEventListener('keydown', onKey); document.removeEventListener('dnkk:swap', close);
    document.dispatchEvent(new CustomEvent('loan:change'));
    from?.focus();
  };
  const onPop = () => { if (location.hash !== '#loan') { pushed = false; close(); } };
  const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') shut(); };
  const shut = () => { if (pushed) { pushed = false; history.back(); } else close(); };
  addEventListener('popstate', onPop); document.addEventListener('keydown', onKey); document.addEventListener('dnkk:swap', close);
  back.addEventListener('click', shut);

  let dep = ctx.dep;
  const st = read();
  if (!st.who) st.who = 'y';
  const set = (p: Partial<St>) => { Object.assign(st, p); save(st); draw(); };

  // 보증금 입력은 한 번만 만들고(입력 중 초점 유지), 아래만 다시 그린다
  const form = h('form', 'loan-form');
  const lab = h('label', 'home-seen-i'); const inp = h('input'); inp.type = 'text'; inp.inputMode = 'numeric'; inp.autocomplete = 'off'; inp.value = won(dep); inp.placeholder = '예: 1억 9,000만';
  lab.append(h('span', '', '보증금'), inp);
  const go = h('button', 'v-btn sec', '계산'); go.type = 'submit';
  form.append(lab, go);
  form.addEventListener('submit', (e) => { e.preventDefault(); const v = parse(inp.value); if (v) { dep = v; draw(); } });
  const out = h('div');
  body.append(h('h3', 'loan-sec', '얼마 빌리고, 한 달 이자는'), form, out);

  function draw() {
    const who = st.who as Who;
    const p = mainProduct(who);
    const c = calcLoan(dep, who, st.inc, st.cuts, today());
    const parts: HTMLElement[] = [];
    parts.push(h('p', 'loan-lab', '나는'), chips('나는', WHO, who, (k) => set({ who: k })));
    const il = h('p', 'loan-lab', '연소득 '); il.append(h('small', '', '부부는 둘 합쳐서'));
    parts.push(il, chips('연소득', INCOMES, st.inc, (k) => set({ inc: k })));
    const res = h('div', 'loan-res');
    res.setAttribute('aria-live', 'polite');
    if (c.ok) {
      res.append(h('p', 'k', `${c.p.name}이면`));
      const big = h('p', 'big', `한 달 이자 ${manWon(c.monthly)}`); big.append(h('small', '', `연 ${c.rate}%${c.cut ? ` (우대 −${c.cut}%p)` : ''}`));
      const seg = h('div'); seg.innerHTML = kcSeg([{ l: '빌리는 돈', n: c.loan, c: 0 }, { l: '내 돈', n: c.own, c: 3 }], { label: '보증금 나누기', unit: '만' });
      const k = seg.querySelector('.kc-segkey'); if (k) k.innerHTML = `<span><i class="p0"></i>빌리는 돈 <b>${won(c.loan)}</b></span><span><i class="p3"></i>내 돈 <b>${won(c.own)}</b></span>`;
      res.append(big, seg, h('p', 'n', `수도권 한도 ${won(c.p.limit)}(보증금의 ${Math.round(c.p.ratio * 100)}%까지) 안에서 셌어요. 2년 동안 이자 ${manWon(c.twoYears)}.`));
    } else {
      res.append(h('p', 'k', p.name), h('p', 'why', c.why));
    }
    parts.push(res);

    // 금리 범위 그래프
    const rs = LOAN.products.map((q: Product) => {
      const mine = q.who.includes(who);
      const r = mine ? calcLoan(dep, who, st.inc, st.cuts, today(), LOAN, q) : null;
      const dot = r && r.ok ? r.rate : null;
      const cell = mine ? cellRate(q, st.inc, Math.min(dep, q.maxDep)) : null;
      return {
        nm: q.name, sub: q.sub, lo: minRate(q), hi: maxRate(q), dot, me: q.id === p.id && dot != null,
        txt: dot != null ? `${dot}%` : '—', small: `${minRate(q)}~${maxRate(q)}%`,
        tip: dot != null && r && r.ok
          ? { t: `${q.name} · 연소득 ${INCOMES.find((x) => x.k === st.inc)!.l}${cell != null && r.cut ? ` · 우대 −${r.cut}%p` : ''}`, v: `연 ${dot}%`, r: [['', `${won(r.loan)} 빌리면 한 달`, manWon(r.monthly)]] as [('' | 'ref' | 't'), string, string?][] }
          : { t: q.name, v: `연 ${minRate(q)}~${maxRate(q)}%`, r: [['t', mine ? (r && !r.ok ? r.why : '') : `${q.sub} 대상`]] as [('' | 'ref' | 't'), string, string?][] },
      };
    });
    const g = h('div', 'kc loan-g');
    g.innerHTML = kcSpans(rs, [1.5, 2, 2.5, 3, 3.5, 4].map((v) => ({ v, l: `${v}%` })), 1.5, 4, 116, '나라 전세대출 금리 범위');
    const gh = h('div', 'loan-sec2'); gh.append(h('h3', 'loan-sec', '나라 전세대출 금리'), h('p', 'loan-s', '소득·보증금에 따라 정해진 범위예요. 점이 내 칸이에요.'));
    parts.push(gh, g);

    // 같은 넓이 월세였다면
    if (ctx.rent && c.ok) {
      const r = ctx.rent;
      const m = h('div', 'kc loan-g');
      m.innerHTML = kcBars([
        { nm: '전세', sub: '대출 이자', v: c.monthly, txt: `${Math.round(c.monthly)}만`, vs: `내 돈 ${won(c.own)}`, me: true, tip: { t: '전세 · 한 달 대출 이자', v: manWon(c.monthly), r: [['t', '내 돈', won(c.own)]] } },
        { nm: '월세', sub: '월세만', v: r.mon, txt: `${r.mon}만`, vs: `내 돈 ${won(r.dep)}`, tip: { t: `월세 · ${r.ym} 계약`, v: `월 ${r.mon}만 원`, r: [['t', '보증금', won(r.dep)]] } },
      ], { lw: 84, label: '한 달에 나가는 돈' });
      const mh = h('div', 'loan-sec2'); mh.append(h('h3', 'loan-sec', '같은 넓이 월세였다면, 한 달에 나가는 돈'), h('p', 'loan-s', `이 건물 같은 넓이 가장 최근 월세 계약(${r.ym} 보증금 ${won(r.dep)} · 월 ${r.mon}만)과 나란히`));
      parts.push(mh, m);
    }

    // 우대
    const cs = cutsFor(p, today());
    if (cs.length) {
      const ch = h('div', 'loan-sec2'); ch.append(h('h3', 'loan-sec', '해당하면 눌러 보세요'), h('p', 'loan-s', `나라에서 금리를 깎아 주는 경우예요. 합쳐서 ${LOAN.cutCap}%p까지(자녀 셋 이상은 0.7%p), 연 ${LOAN.floor}% 밑으로는 안 내려가요.`));
      const g2 = h('div', 'loan-chips'); g2.setAttribute('role', 'group'); g2.setAttribute('aria-label', '우대');
      for (const x of cs) {
        const b = h('button', 'loan-chip'); b.type = 'button'; b.setAttribute('aria-pressed', String(st.cuts.includes(x.id)));
        b.append(document.createTextNode(x.l), h('small', '', `−${x.p}%p${x.until ? ` · ${Number(x.until.slice(0, 4))}년까지` : ''}`));
        b.addEventListener('click', () => {
          let next = st.cuts.includes(x.id) ? st.cuts.filter((i) => i !== x.id) : [...st.cuts, x.id];
          if (x.group && !st.cuts.includes(x.id)) next = next.filter((i) => i === x.id || LOAN.cuts.find((y) => y.id === i)?.group !== x.group);
          set({ cuts: next });
        });
        g2.append(b);
      }
      parts.push(ch, g2);
    }

    // 지자체 이자 지원
    const loc = LOAN.local.filter((l) => l.sido === ctx.sido && l.who.includes(who));
    const lh = h('div', 'loan-sec2');
    const sidoKo = ctx.sido === 'seoul' ? '서울' : ctx.sido === 'incheon' ? '인천' : '경기';
    lh.append(h('h3', 'loan-sec', `${sidoKo}에 살면 이것도 있어요`), h('p', 'loan-s', loc.length ? `${sidoKo}시 이자 지원이에요. 해마다 공고가 나고, 자격·금액은 공고에서 확인해요.` : '시·도마다 청년·신혼부부 전세대출 이자를 도와주는 사업이 있어요. 지역을 넣어 찾아봐요.'));
    const ll = h('div', 'loan-loc');
    for (const l of loc) {
      const a = h('a'); a.href = l.url; a.target = '_blank'; a.rel = 'noopener';
      const t = h('span'); t.append(h('b', '', l.name), h('small', '', l.l));
      a.append(t, h('span', 'go', '공고 보기 ›')); ll.append(a);
    }
    const more = h('a'); more.href = LOAN.localMore.url; more.target = '_blank'; more.rel = 'noopener';
    const mt = h('span'); mt.append(h('b', '', `${LOAN.localMore.name}에서 더 찾기`), h('small', '', '청년·신혼부부 주거 지원을 지역별로 모아 둔 나라 사이트예요'));
    more.append(mt, h('span', 'go', '열기 ›')); ll.append(more);
    parts.push(lh, ll);

    // 고지(출처는 소개 페이지, 2026-12-03)
    const w = h('div', 'loan-warn');
    w.append(h('p', '', '일반 안내예요. 실제 금리·한도·자격은 은행 심사로 정해지고, 금리표는 바뀔 수 있어요. 나라 전세대출은 전용 85㎡(약 25.7평) 이하 집, 무주택 세대주만 받을 수 있어요. 집을 살 때 쓰는 디딤돌은 매매 대출이라 여기서는 다루지 않아요.'),
      h('p', '', `금리는 ${ymKo(LOAN.asOf)} 금리표 기준이에요 · 넣은 값은 이 기기 안에서만 써요.`));
    const bt = h('div', 'loan-bt');
    const a1 = h('a', 'v-btn sec', '내가 받을 수 있는지 · 주택도시기금'); a1.href = LOAN.url; a1.target = '_blank'; a1.rel = 'noopener';
    const a2 = h('a', 'v-btn sec', '처음 집 10걸음'); a2.href = '/guide/first/';
    bt.append(a1, a2);
    const bank = h('p', 'loan-bank', '나라 대출 대상이 아니면 은행 전세대출은 ');
    const ba = h('a', '', LOAN.bank.name); ba.href = LOAN.bank.url; ba.target = '_blank'; ba.rel = 'noopener';
    bank.append(ba, document.createTextNode('에서 볼 수 있어요.'));
    w.append(bt, bank);
    parts.push(w);
    out.replaceChildren(...parts);
  }
  draw();
  title.focus();
}

/** '1억 9천', '19000' → 만 원 */
function parse(s: string): number | null {
  const t = s.replace(/[\s,원]/g, '');
  if (/^\d+(\.\d+)?$/.test(t)) return Math.round(Number(t));
  const m = t.match(/^(?:(\d+(?:\.\d+)?)억)?(?:(\d+)천)?(?:(\d+)(?:만)?)?$/);
  if (!m || (!m[1] && !m[2] && !m[3])) return null;
  return Math.round(Number(m[1] ?? 0) * 10000 + Number(m[2] ?? 0) * 1000 + Number(m[3] ?? 0));
}
