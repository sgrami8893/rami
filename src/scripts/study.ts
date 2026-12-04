// 집 공부(lib/study.ts, pages/guide/index.astro·study/[slug].astro). 본 질문 표시·O/X·'다른 동네 보기'·우리 동네 한 줄.
// 본 질문은 이 기기 localStorage('kk-study')에만 남는다(로그인·서버 저장 없음). 저장이 막혀도 화면은 그대로 동작한다.
import { getMyDong } from './my-dong.ts';
import { dv } from './dv.ts';

const KEY = 'kk-study';
const read = (k: string): string[] => { try { return JSON.parse(localStorage.getItem(k) || '[]'); } catch { return []; } };
const write = (k: string, v: string[]) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* 저장 막힘: 무시 */ } };
const q = <T extends HTMLElement = HTMLElement>(root: ParentNode, s: string) => root.querySelector<T>(s);
const pct = (v: number) => (v > 0 ? `+${v}` : `${v}`);

function markSeen(root: ParentNode) {
  const done = new Set(read(KEY));
  root.querySelectorAll<HTMLAnchorElement>('a[data-slug]').forEach((a) => {
    const on = done.has(a.dataset.slug!);
    a.classList.toggle('is-done', on);
    const m = a.querySelector('.sd-done');
    if (m) m.textContent = on ? '(봤어요)' : '';
  });
}

export function initStudyIndex() {
  const root = document.querySelector<HTMLElement>('[data-study-index]');
  if (!root) return;
  markSeen(root);
  // 처음 10걸음 진행(kk-first 도장 수)
  const f = q<HTMLAnchorElement>(root, '.sd-first');
  if (f) {
    const all = Number(f.dataset.firstN || 10), n = Math.min(all, read('kk-first').length);
    q(f, '.sd-bar i')!.style.width = `${(n / all) * 100}%`;
    q(f, '.sd-first-n')!.textContent = n ? `${n}/${all}` : '시작';
  }
  // 폰: 장마다 두 질문만, 'N개 더 보기'로 펼침(PC는 CSS로 늘 다 보임)
  root.querySelectorAll<HTMLButtonElement>('.sd-more').forEach((b) => b.addEventListener('click', () => {
    const sec = b.closest('.sd-ch')!; const open = sec.classList.toggle('is-open');
    b.setAttribute('aria-expanded', String(open));
    b.textContent = open ? '접기' : `${sec.querySelectorAll('.sd-x').length}개 더 보기`;
  }));
  // 주소에 #ch-… 로 오면 그 장을 펼쳐 둔다
  const h = location.hash ? document.getElementById(decodeURIComponent(location.hash.slice(1))) : null;
  if (h?.classList.contains('sd-ch')) h.querySelector<HTMLButtonElement>('.sd-more')?.click();
}

function ox(root: HTMLElement) {
  const box = q(root, '.fs-ox-b'), why = q(root, '.fs-ox-why');
  if (!box || !why) return;
  box.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLButtonElement>('button');
    if (!b) return;
    const right = b.dataset.v === box.dataset.a;
    box.querySelectorAll<HTMLButtonElement>('button').forEach((x) => { x.classList.toggle('ok', x.dataset.v === box.dataset.a); x.classList.toggle('no', x === b && !right); x.setAttribute('aria-pressed', String(x === b)); });
    why.innerHTML = `<b>${right ? '맞아요!' : '아쉬워요.'}</b> 정답은 ${box.dataset.a === 'o' ? 'O' : 'X'}예요. ${why.dataset.why}`;
  });
}

type Renew = [string, number, number, number, number, number, number, number | null, string];
type Price = [string, number, string, string, string, string];

function ours(root: HTMLElement) {
  const box = q(root, '.sl-ours');
  if (!box) return;
  const kind = box.dataset.ours;
  const xs = JSON.parse(box.dataset.samples || '[]') as (Renew | Price)[];
  if (!xs.length) return;
  const set = (s: string, v: string) => { const el = q(box, s); if (el) el.textContent = v; };
  const show = (i: number) => {
    const x = xs[i];
    set('.so-w', x[0]);
    if (kind === 'renew') {
      const r = x as Renew;
      set('.so-n', r[1].toLocaleString('ko-KR')); set('.so-m', pct(r[2]));
      const cs = [r[3], r[4], r[5], r[6]];
      cs.forEach((c, k) => { set(`.so-c${k}`, c.toLocaleString('ko-KR')); const bar = q(box, `.so-bars .b${k}`); if (bar) { bar.style.flexGrow = String(c); bar.textContent = c / r[1] > 0.08 ? String(c) : ''; } });
      const ur = q(box, '.so-ur'); if (ur) { ur.hidden = r[7] === null; set('.so-urv', r[7] === null ? '' : pct(r[7])); }
      q<HTMLAnchorElement>(box, '.so-href')!.href = r[8];
    } else {
      const p = x as Price;
      set('.so-n', p[1].toLocaleString('ko-KR')); set('.so-m', p[2]); set('.so-lo', p[3]); set('.so-hi', p[4]);
      q<HTMLAnchorElement>(box, '.so-href')!.href = p[5];
    }
  };
  let cur = Math.floor(Math.random() * xs.length);
  show(cur);
  q(box, '.so-other')?.addEventListener('click', () => { cur = (cur + 1 + Math.floor(Math.random() * Math.max(1, xs.length - 1))) % xs.length; show(cur); });
  // 우리 동네를 정해 둔 사람: 재계약 칸 아래 우리 동네 한 줄(/geo/renew.json, 동 코드 → [집 종류, 전세|월세, 가운데 %, 건수])
  const mine = getMyDong(), line = q(box, '.so-mine');
  if (kind === 'renew' && mine && line) {
    fetch(dv('/geo/renew.json')).then((r) => (r.ok ? r.json() : null)).then((m: Record<string, [string, string, number, number]> | null) => {
      const v = m?.[mine.code];
      if (!v) return;
      line.innerHTML = '';
      const a = document.createElement('a'); a.href = mine.href; a.textContent = `우리 동네 ${mine.name}: ${v[0]} ${v[1]} 재계약 ${v[3].toLocaleString('ko-KR')}건, 가운데 값 ${pct(v[2])}% ›`;
      line.append(a); line.hidden = false;
    }).catch(() => { /* 못 받으면 예시만 */ });
  }
}

function youth(root: HTMLElement) {
  const ds = [...root.querySelectorAll<HTMLDetailsElement>('.sy')];
  if (!ds.length) return;
  // ?sido=… 로 오면 그 시·도, 아니면 우리 동네 시·도를 먼저 펼친다
  const want = new URLSearchParams(location.search).get('sido') || getMyDong()?.href.split('/')[2] || '';
  const d = ds.find((x) => x.dataset.sido === want);
  if (d) { d.open = true; d.parentElement?.insertBefore(d, ds[0]); }
}

export function initStudyLesson() {
  const root = document.querySelector<HTMLElement>('[data-study-lesson]');
  if (!root) return;
  const slug = root.dataset.studyLesson!;
  const d = new Set(read(KEY)); d.add(slug); write(KEY, [...d]);
  markSeen(document);
  ox(root); ours(root); youth(root);
}
