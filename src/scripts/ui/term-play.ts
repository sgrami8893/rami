// ⓘ '만져 보기'(Term.astro + lib/term-play.ts): 줄 세운 막대에서 한가운데를 찾아보고,
// 아주 비싼 거래를 하나 더 넣으면 평균은 크게 뛰지만 가운데 값(시세)은 거의 그대로인 것을 직접 본다.
// 막대는 판이 처음 열릴 때 그린다. 키보드(Tab·Enter)로도 모두 누를 수 있다.
const amt = (v: number) => {
  const r0 = Math.round(v), e = Math.floor(r0 / 10000), r = r0 % 10000;
  return `${e ? `${e}억` : ''}${e && r ? ' ' : ''}${r || !e ? `${r.toLocaleString('ko-KR')}만` : ''}`;
};
const midOf = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b), h = s.length / 2; return s.length % 2 ? s[(s.length - 1) / 2] : Math.round((s[h - 1] + s[h]) / 2 / 100) * 100; };
const avgOf = (xs: number[]) => Math.round(xs.reduce((a, b) => a + b, 0) / xs.length / 100) * 100;

export function draw(box: HTMLElement, base: number[], extra: boolean) {
  const vals = extra ? [...base, Math.round((base.at(-1)! * 2) / 100) * 100] : base;
  const max = vals.at(-1)!, mid = vals.length % 2 ? (vals.length - 1) / 2 : -1;
  const bars = box.querySelector<HTMLElement>('.tq-bars')!;
  bars.innerHTML = '';
  vals.forEach((v, i) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'tq-b' + (extra && i === vals.length - 1 ? ' x' : '');
    b.style.height = `${Math.max(12, (v / max) * 100)}%`;
    b.setAttribute('aria-label', `${i + 1}번째 거래 ${amt(v)} 원`);
    b.dataset.i = String(i);
    bars.append(b);
  });
  box.querySelector('.tq-lo')!.textContent = amt(vals[0]);
  box.querySelector('.tq-hi')!.textContent = amt(max);
  box.dataset.mid = String(mid);
  box.dataset.extra = extra ? '1' : '';
}

export function say(box: HTMLElement, html: string) { box.querySelector('.tq-msg')!.innerHTML = html; }

// 만져 보기 판은 지도 시트(스크롤·잘림) 안에서 열리면 가려지므로, 열려 있는 동안 body 바로 아래 시트로 옮겼다가 닫히면 되돌린다.
let host: { sheet: HTMLElement; dim: HTMLElement; pop: HTMLElement; d: HTMLDetailsElement } | null = null;
function closeSheet() {
  if (!host) return;
  const { sheet, dim, pop, d } = host; host = null;
  d.append(pop); sheet.remove(); dim.remove();
  if (d.open) d.open = false;
  d.querySelector<HTMLElement>('summary')?.focus();
}
function openSheet(d: HTMLDetailsElement, pop: HTMLElement) {
  closeSheet();
  const dim = document.createElement('div'); dim.className = 'term-dim';
  const sheet = document.createElement('div'); sheet.className = 'term-sheet';
  sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-modal', 'false');
  sheet.setAttribute('aria-label', pop.querySelector('.term-t')?.textContent ?? '뜻 보기');
  const x = document.createElement('button'); x.type = 'button'; x.className = 'term-x'; x.textContent = '닫기';
  sheet.append(x, pop);
  document.body.append(dim, sheet);
  host = { sheet, dim, pop, d };
  dim.addEventListener('click', closeSheet); x.addEventListener('click', closeSheet);
  sheet.querySelector<HTMLElement>('.tq-b, .tq-add')?.focus({ preventScroll: true });
}

let on = false;
export function initTermPlay() {
  if (on) return; on = true;
  document.addEventListener('toggle', (e) => {
    const d = e.target as HTMLDetailsElement;
    if (!d.matches?.('details.term')) return;
    if (!d.open) { if (host?.d === d) closeSheet(); return; }
    const pop = d.querySelector<HTMLElement>('.term-pop');
    const box = pop?.querySelector<HTMLElement>('.tplay');
    if (!pop || !box) return;
    if (!box.dataset.ready) { box.dataset.ready = '1'; draw(box, JSON.parse(box.dataset.v!), false); }
    openSheet(d, pop);
  }, true);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && host) closeSheet(); });
  document.addEventListener('click', (e) => {
    const t = e.target as Element;
    const box = t.closest?.<HTMLElement>('.tplay');
    if (!box) return;
    const base: number[] = JSON.parse(box.dataset.v!);
    if (t.closest('.tq-add')) {
      const add = !box.dataset.extra;
      draw(box, base, add);
      const btn = box.querySelector<HTMLButtonElement>('.tq-add')!;
      btn.textContent = add ? '처음으로' : '비싼 거래 하나 더 넣어 보기';
      if (add) {
        const after = [...base, Math.round((base.at(-1)! * 2) / 100) * 100];
        say(box, `가장 비싼 거래의 두 배짜리가 하나 들어왔어요. 그림 속 평균은 <b>${amt(avgOf(base))} → ${amt(avgOf(after))}</b>로 뛰었는데, 가운데 값은 <b>${amt(midOf(base))} → ${amt(midOf(after))}</b>로 거의 그대로예요. 그래서 시세는 가운데 값으로 보여 드려요.`);
      } else say(box, '');
      return;
    }
    const b = t.closest<HTMLElement>('.tq-b');
    if (!b) return;
    if (box.dataset.extra) return;
    const i = Number(b.dataset.i), mid = Number(box.dataset.mid);
    box.querySelectorAll('.tq-b.m, .tq-b.no').forEach((x) => x.classList.remove('m', 'no'));
    if (i === mid) {
      b.classList.add('m');
      say(box, `<b>찾았어요!</b> 양쪽에 ${mid}건씩 남는 가운데 거래 <b>${amt(base[mid])} 원</b>이 바로 시세(중위값)예요. 아주 비싼 집 몇 채가 있어도 덜 흔들려서 평균보다 보통 집에 가까워요.`);
    } else {
      b.classList.add('no');
      say(box, `조금 더 ${i < mid ? '오른쪽' : '왼쪽'}이에요. 왼쪽과 오른쪽에 막대가 같은 수만큼 남는 곳을 찾아보세요.`);
    }
  });
}
