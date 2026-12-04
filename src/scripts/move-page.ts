// 계약하고 꼭 할 일(/rent/move/, 2026-11-30 다시 설계): 이사·계약 날을 넣으면 마감일을 계산해 보여 준다. 저장·전송 없음.
import { onPage } from './soft-nav.ts';

const DAY = ['일', '월', '화', '수', '목', '금', '토'];
/** 'YYYY-MM-DD' + n일 → 'M월 D일(요일)'. 기간 계산은 첫날을 빼고 센다(민법 제157조) */
const plus = (ymd: string, n: number) => {
  const [y, m, d] = ymd.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return `${t.getUTCMonth() + 1}월 ${t.getUTCDate()}일(${DAY[t.getUTCDay()]})`;
};

function mount() {
  const root = document.getElementById('move');
  if (!root || root.dataset.ready) return;
  root.dataset.ready = '1';
  const mv = root.querySelector<HTMLInputElement>('#mv-move')!, sg = root.querySelector<HTMLInputElement>('#mv-sign')!;
  const paint = () => {
    root.querySelectorAll<HTMLElement>('[data-due]').forEach((el) => {
      const v = (el.dataset.due === 'move' ? mv : sg).value;
      const n = Number(el.dataset.days);
      el.classList.toggle('is-date', !!v);
      el.textContent = v ? (n ? `${plus(v, n)}까지` : `${plus(v, 0)} 당일`) : el.dataset.rule!;
    });
  };
  // 이사 날까지 할 일 차례(시안 A/B, ?tl=B). 날짜는 계산만, 체크는 이 기기 localStorage에만.
  const pick = new URLSearchParams(location.search).get('tl') === 'B' ? 'B' : 'A';
  root.querySelectorAll<HTMLElement>('.mt-tl').forEach((el) => { el.hidden = el.dataset.tl !== pick; });
  const tl = root.querySelector<HTMLElement>(`.mt-tl[data-tl="${pick}"]`);
  const KEY = 'kk-move-done';
  let done: Record<string, 1> = {};
  try { done = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { /* 저장 못 해도 화면은 그대로 */ }
  const today = () => { const t = new Date(); return Date.UTC(t.getFullYear(), t.getMonth(), t.getDate()); };
  const paintTl = () => {
    if (!tl) return;
    const v = mv.value;
    tl.querySelectorAll<HTMLElement>('.mt-when').forEach((el) => {
      const n = Number(el.dataset.at);
      el.textContent = v ? (n === 0 ? plus(v, 0) : `${plus(v, n)}쯤`) : (n === 0 ? '' : n < 0 ? `${-n}일 전` : `${n}일 안`);
    });
    if (pick !== 'B') return;
    const phs = [...tl.querySelectorAll<HTMLElement>('.mt-ph')];
    let now = 0;
    if (v) {
      const [y, m, d] = v.split('-').map(Number);
      const gap = (today() - Date.UTC(y, m - 1, d)) / 864e5; // 이사 날 기준 오늘이 며칠째
      phs.forEach((ph, i) => { if (gap >= Number(ph.dataset.at) - (i ? 0 : 999)) now = i; });
    }
    phs.forEach((ph, i) => {
      const boxes = [...ph.querySelectorAll<HTMLInputElement>('input[data-k]')];
      boxes.forEach((b) => { b.checked = !!done[b.dataset.k!]; });
      const c = boxes.filter((b) => b.checked).length;
      ph.querySelector<HTMLElement>('[data-cnt]')!.textContent = `${c}/${boxes.length}`;
      ph.classList.toggle('is-now', i === now);
      ph.classList.toggle('is-past', i < now);
      ph.classList.toggle('is-done', c === boxes.length);
      if (v) ph.querySelector('details')!.open = i === now;
    });
  };
  tl?.addEventListener('change', (e) => {
    const b = e.target as HTMLInputElement;
    if (!b.dataset.k) return;
    if (b.checked) done[b.dataset.k] = 1; else delete done[b.dataset.k];
    try { localStorage.setItem(KEY, JSON.stringify(done)); } catch { /* 무시 */ }
    paintTl();
  });
  mv.addEventListener('input', paintTl);
  paintTl();
  mv.addEventListener('input', paint); sg.addEventListener('input', paint);
  paint();
}

export function initMovePage() { onPage(mount); }
