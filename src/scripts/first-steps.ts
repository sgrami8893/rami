// 처음 집 구하는 10걸음(lib/first-steps.ts, pages/guide/first/). 걸음판 도장·칸마다 해 보기·O/X.
// 도장과 체크는 이 기기 localStorage에만 둔다(로그인·서버 저장 없음). 저장이 막혀도 화면은 그대로 동작한다.
import { draw, say, initTermPlay } from './ui/term-play.ts';

const KEY = 'kk-first';
const CK = 'kk-first-check6';
const read = (k: string): string[] => { try { return JSON.parse(localStorage.getItem(k) || '[]'); } catch { return []; } };
const write = (k: string, v: string[]) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* 저장 막힘: 무시 */ } };
const won = (man: number) => {
  const e = Math.floor(man / 10000), r = man % 10000;
  return `${e ? `${e}억` : ''}${e && r ? ' ' : ''}${r || !e ? `${r.toLocaleString('ko-KR')}만` : ''} 원`;
};
const q = <T extends Element = HTMLElement>(root: ParentNode, s: string) => root.querySelector<T & HTMLElement>(s) as (T & HTMLElement);

export function initFirstBoard() {
  const root = document.querySelector<HTMLElement>('[data-first-board]');
  if (!root) return;
  const links = [...root.querySelectorAll<HTMLAnchorElement>('a[data-slug]')];
  const card = q<HTMLAnchorElement>(root, '.fs-next');
  const rs = root.querySelector<HTMLElement>('.fs-reset');
  const paint = () => {
    const done = new Set(read(KEY));
    links.forEach((a) => {
      const on = done.has(a.dataset.slug!), m = a.querySelector('.fs-done')!;
      a.classList.toggle('is-done', on); a.classList.remove('is-now');
      m.classList.toggle('sr-only', !on); m.textContent = on ? '콕' : '다 했어요'; on ? m.setAttribute('aria-label', '다 했어요') : m.removeAttribute('aria-label');
    });
    const n = links.filter((a) => done.has(a.dataset.slug!)).length;
    q(root, '.fs-bar i').style.width = `${(n / links.length) * 100}%`;
    q(root, '.fs-cnt').textContent = `${n} / ${links.length}칸 콕`;
    const nx = links.find((a) => !done.has(a.dataset.slug!));
    card.hidden = !nx;
    if (nx) {
      card.href = nx.href;
      q(card, '.fs-next-n').textContent = String(links.indexOf(nx) + 1);
      q(card, '.fs-next-t').textContent = nx.querySelector('.fs-t')!.textContent!;
      q(card, 'em').textContent = n ? '이어서' : '시작';
      nx.classList.add('is-now');
    }
    if (rs) { rs.hidden = !n; q(rs, '.fs-reset-q').hidden = true; q(rs, '[data-reset]').hidden = false; }
  };
  paint();
  // 도장 모두 지우기(2026-12-02 사용자 '초기화 있나?'): 작게, 한 번 더 묻고 지운다. 이 기기 저장만 지움
  rs?.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLButtonElement>('button');
    if (!b) return;
    if (b.matches('[data-reset]')) { b.hidden = true; q(rs, '.fs-reset-q').hidden = false; q<HTMLButtonElement>(rs, '[data-no]').focus(); }
    else if (b.matches('[data-no]')) { paint(); q<HTMLButtonElement>(rs, '[data-reset]').focus(); }
    else if (b.matches('[data-yes]')) { write(KEY, []); write(CK, []); paint(); q(root, '.fs-cnt').focus?.(); }
  });
}

function stamp(slug: string) {
  const d = new Set(read(KEY)); d.add(slug); write(KEY, [...d]);
  const el = document.querySelector<HTMLElement>('.fs-stamp');
  if (el) el.hidden = false;
}

function ox(root: HTMLElement, slug: string) {
  const box = q(root, '.fs-ox-b'), why = q(root, '.fs-ox-why');
  box.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLButtonElement>('button[data-v]');
    if (!b) return;
    const right = b.dataset.v === box.dataset.a;
    box.querySelectorAll('button').forEach((x) => { x.classList.toggle('ok', x.dataset.v === box.dataset.a); x.classList.toggle('no', x === b && !right); x.setAttribute('aria-pressed', String(x === b)); });
    why.innerHTML = `<b>${right ? '맞아요!' : '아쉬워요.'}</b> 정답은 ${box.dataset.a === 'o' ? 'O' : 'X'}예요. ${why.dataset.why}`;
    stamp(slug);
  });
}

const plays: Record<string, (el: HTMLElement) => void> = {
  price(el) {
    const box = q(el, '.tplay');
    if (!box) return;
    initTermPlay();
    const samples: { w: string; n: number; v: number[] }[] = JSON.parse(box.dataset.samples || '[]');
    const show = (i: number) => {
      const s = samples[i]; if (!s) return;
      box.dataset.v = JSON.stringify(s.v); box.dataset.extra = '';
      q(box, '.fp-w').textContent = s.w; q(box, '.fp-n').textContent = s.n.toLocaleString('ko-KR');
      q(box, '.tq-add').textContent = '비싼 거래 하나 더 넣어 보기';
      draw(box, s.v, false); say(box, '');
    };
    let cur = Math.floor(Math.random() * Math.max(1, samples.length));
    show(cur);
    q(box, '.fp-other').addEventListener('click', () => { cur = (cur + 1 + Math.floor(Math.random() * (samples.length - 1 || 1))) % samples.length; show(cur); });
  },
  convert(el) {
    const r = q<HTMLInputElement>(el, '#fp-cv'), rate = Number(q(el, '[data-rate]').dataset.rate);
    const up = () => {
      const x = Number(r.value), m = Math.floor((x * 10_000 * rate) / 100 / 12 / 1000) * 1000;
      q(el, '.fp-cv-o').textContent = won(x); q(el, '.fp-cv-d').textContent = won(20000 - x);
      q(el, '.fp-cv-m').textContent = `${m.toLocaleString('ko-KR')}원`;
      r.setAttribute('aria-valuetext', `${won(x)}을 바꾸면 월세 최대 ${m.toLocaleString('ko-KR')}원`);
    };
    r.addEventListener('input', up); up();
  },
  ratio(el) {
    const r = q<HTMLInputElement>(el, '#fp-rt');
    const up = () => {
      const x = Number(r.value), p = Math.round((x / 30000) * 100);
      q(el, '.fp-rt-o').textContent = won(x); q(el, '.fp-rt-p').textContent = `${p}%`;
      q(el, '.fp-rt-bar').style.height = `${Math.min(110, p)}%`;
      q(el, '.fp-rt-bar').classList.toggle('over', p > 100);
      r.setAttribute('aria-valuetext', `전세금 ${won(x)}, 집값의 ${p}%`);
    };
    r.addEventListener('input', up); up();
  },
  register(el) {
    const msg = q(el, '.fp-msg'), q2 = q(el, '.fp-q2');
    el.addEventListener('click', (e) => {
      const t = e.target as Element;
      const h = t.closest<HTMLElement>('.fp-hit');
      if (h) {
        el.querySelectorAll('.fp-hit').forEach((x) => x.classList.remove('on', 'no'));
        if (h.dataset.k === 'owner') { h.classList.add('on'); msg.innerHTML = '<b>찾았어요!</b> 갑구에 적힌 사람이 집주인이에요. 계약서에 도장 찍는 사람과 이름이 같은지 맞춰 볼 수 있어요.'; q2.hidden = false; }
        else { h.classList.add('no'); msg.textContent = h.dataset.k === 'bank' ? '여기는 을구, 돈을 빌려준 쪽이에요. 누구 집인지는 갑구에 있어요.' : '여기는 표제부, 어떤 집인지 적는 칸이에요. 누구 집인지는 갑구에 있어요.'; }
        return;
      }
      const a = t.closest<HTMLElement>('.fp-q2 [data-a]');
      if (a) {
        q2.querySelectorAll('[data-a]').forEach((x) => x.classList.remove('ok', 'no'));
        if (a.dataset.a === '1') { a.classList.add('ok'); msg.innerHTML = '<b>맞아요!</b> 을구의 근저당권 채권최고액은 1억 2,000만 원이에요. 집이 경매로 넘어가면 이 빚이 내 보증금보다 먼저일 수 있어요(등기 순서에 따라).'; }
        else { a.classList.add('no'); msg.textContent = '을구 줄을 다시 보세요. "채권최고액" 뒤에 금액이 있어요.'; }
      }
    });
  },
  landlord(el) {
    const msg = q(el, '.fp-msg');
    el.addEventListener('click', (e) => {
      const t = e.target as Element;
      const o = t.closest<HTMLButtonElement>('.fp-opt');
      if (o) { o.setAttribute('aria-pressed', String(o.getAttribute('aria-pressed') !== 'true')); el.querySelectorAll('.fp-opt').forEach((x) => x.classList.remove('ok', 'no')); msg.textContent = ''; return; }
      if (!t.closest('.fp-go')) return;
      const on = [...el.querySelectorAll<HTMLButtonElement>('.fp-opt[aria-pressed="true"]')];
      el.querySelectorAll<HTMLButtonElement>('.fp-opt').forEach((x) => x.classList.toggle('ok', x.dataset.ok === '1'));
      on.forEach((x) => { if (x.dataset.ok !== '1') x.classList.add('no'); });
      const right = on.length === 2 && on.every((x) => x.dataset.ok === '1');
      msg.innerHTML = right ? '<b>둘 다 맞혔어요!</b> 2023년부터 법(제3조의7)에 적혀 있어요.' : '초록 테두리 두 개가 정답이에요. 확정일자 정보와 납세증명서예요.';
    });
  },
  contract(el) {
    const msg = q(el, '.fp-msg');
    el.addEventListener('click', (e) => {
      const t = e.target as Element;
      const r = t.closest<HTMLElement>('.fp-row2');
      if (r) { el.querySelectorAll('.fp-row2').forEach((x) => x.classList.toggle('on', x === r)); msg.innerHTML = `<b>${r.querySelector('span')!.textContent!.replace(/^\d/, '')}</b>: ${r.dataset.t}`; return; }
      if (t.closest('.fp-move')) {
        const slot = q(el, '.fp-slot'); slot.textContent = '입주 전 도배를 새로 해 준다.'; slot.classList.add('on');
        q(el, '.fp-say').classList.add('gone'); (t.closest('.fp-move') as HTMLButtonElement).hidden = true;
        msg.innerHTML = '<b>옮겼어요!</b> 이제 말로 한 약속이 계약서에 글로 남았어요.';
      }
    });
  },
  check6(el) {
    const done = new Set(read(CK));
    const boxes = [...el.querySelectorAll<HTMLInputElement>('input[type=checkbox]')];
    const up = () => { q(el, '.fp-ck-n').textContent = String(boxes.filter((b) => b.checked).length); };
    boxes.forEach((b) => { b.checked = done.has(b.dataset.k!); b.addEventListener('change', () => { b.checked ? done.add(b.dataset.k!) : done.delete(b.dataset.k!); write(CK, [...done]); up(); }); });
    up();
  },
  balance(el) {
    const ol = q(el, '.fp-order'), deck = q(el, '.fp-deck'), msg = q(el, '.fp-msg'), reset = q<HTMLButtonElement>(el, '.fp-reset');
    const cards = [...deck.querySelectorAll<HTMLButtonElement>('.fp-opt')];
    const check = () => {
      const got = [...ol.querySelectorAll<HTMLElement>('li')].map((x) => x.dataset.o);
      if (got.length < cards.length) { msg.textContent = `${got.length + 1}번에 놓을 카드를 눌러요.`; return; }
      const right = got.join() === '1,2,3,4';
      msg.innerHTML = right ? '<b>맞아요!</b> 등기부 다시 보기 → 잔금 → 입주 → 전입신고·확정일자 순서예요.' : '순서가 조금 달라요. 아래 설명을 보고 다시 놓아 보세요.';
      reset.hidden = false;
    };
    deck.addEventListener('click', (e) => {
      const b = (e.target as Element).closest<HTMLButtonElement>('.fp-opt');
      if (!b) return;
      const li = document.createElement('li'); li.dataset.o = b.dataset.o; li.textContent = b.textContent; ol.append(li);
      b.hidden = true; check();
      (deck.querySelector<HTMLButtonElement>('.fp-opt:not([hidden])') ?? reset).focus();
    });
    reset.addEventListener('click', () => { ol.innerHTML = ''; cards.forEach((c) => (c.hidden = false)); reset.hidden = true; check(); cards[0].focus(); });
    check();
  },
  movein(el) {
    const days = ['수', '목', '금', '토', '일'];
    el.addEventListener('click', (e) => {
      const b = (e.target as Element).closest<HTMLButtonElement>('.fp-chip');
      if (!b) return;
      const i = Number(b.dataset.d);
      el.querySelectorAll('.fp-chip').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      q(el, '.fp-mv-a').textContent = `${days[i]} ${10 + i}일 · 낮`;
      q(el, '.fp-mv-b').textContent = `${days[i + 1]} ${11 + i}일 · 0시`;
    });
  },
  renew(el) {
    const r = q<HTMLInputElement>(el, '#fp-rn');
    const up = () => {
      const x = Number(r.value), m = Math.floor(x * 1.05);
      q(el, '.fp-rn-o').textContent = won(x); q(el, '.fp-rn-m').textContent = won(m);
      r.setAttribute('aria-valuetext', `지금 보증금 ${won(x)}, 갱신요구권 쓰면 최대 ${won(m)}`);
    };
    r.addEventListener('input', up); up();
  },
};

export function initFirstStep() {
  const root = document.querySelector<HTMLElement>('[data-first-step]');
  if (!root) return;
  const el = root.querySelector<HTMLElement>('.fp');
  if (el) plays[el.dataset.play!]?.(el);
  ox(root, root.dataset.firstStep!);
  const slug = root.dataset.firstStep!;
  if (read(KEY).includes(slug)) q(root, '.fs-stamp').hidden = false;
  // 이 칸만 도장 지우기(2026-12-02): 도장이 보일 때만, 다시 풀면 또 찍힌다
  root.querySelector('.fs-undo')?.addEventListener('click', () => {
    write(KEY, read(KEY).filter((x) => x !== slug));
    if (slug === 'check6') { write(CK, []); root.querySelectorAll<HTMLInputElement>('input[type=checkbox]').forEach((b) => { if (b.checked) b.click(); }); }
    q(root, '.fs-stamp').hidden = true;
  });
}
