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
  mv.addEventListener('input', paint); sg.addEventListener('input', paint);
  paint();
}

export function initMovePage() { onPage(mount); }
