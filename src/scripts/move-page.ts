// 계약하고 꼭 할 일(/rent/move/, 2026-11-30 다시 설계): 이사·계약 날을 넣으면 마감일을 계산해 보여 준다. 저장·전송 없음.
import { onPage } from './soft-nav.ts';
import { getMyDong } from './my-dong.ts';
import type { WasteGu } from '../lib/waste-fee.ts';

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
  // 이사 날까지 할 일 차례(2026-12-04 B안). 날짜는 계산만, 체크는 이 기기 localStorage에만.
  const tl = root.querySelector<HTMLElement>('.mt-tl');
  const KEY = 'dnkk:move:v1';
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
  wasteFee(root);
}

const won = (n: number) => `${n.toLocaleString('ko-KR')}원`;
/** '버릴 큰 짐' 아래 구별 수수료(2026-12-04 '자료 있는 곳만'). 우리 동네 구가 표에 있으면 그 구로 연다. */
function wasteFee(root: HTMLElement) {
  const box = root.querySelector<HTMLElement>('[data-wf]');
  if (!box) return;
  let list: WasteGu[] = [];
  try { list = JSON.parse(box.querySelector('[data-wf-data]')!.textContent || '[]'); } catch { return; }
  const sel = box.querySelector<HTMLSelectElement>('[data-wf-sel]')!, rows = box.querySelector<HTMLElement>('[data-wf-rows]')!;
  const go = box.querySelector<HTMLElement>('[data-wf-go]')!, a = box.querySelector<HTMLAnchorElement>('[data-wf-a]')!;
  const src = box.querySelector<HTMLElement>('[data-wf-src]')!, hint = box.querySelector<HTMLElement>('[data-wf-hint]')!, h = box.querySelector<HTMLElement>('[data-wf-h]')!;
  const show = () => {
    const w = list.find((x) => x.k === sel.value);
    rows.hidden = src.hidden = !w; hint.hidden = !!w; go.hidden = !w?.url;
    h.textContent = w ? `${w.nm} 대형폐기물 수수료` : '시·군·구별 대형폐기물 수수료';
    if (!w) return;
    rows.replaceChildren(...w.rows.map(([t, lo, hi]) => {
      const d = document.createElement('div'), dt = document.createElement('dt'), dd = document.createElement('dd');
      dt.textContent = t; dd.textContent = lo === hi ? won(lo) : `${lo.toLocaleString('ko-KR')}~${won(hi)}`;
      d.append(dt, dd); return d;
    }));
    src.textContent = `크기·규격마다 달라요. ${w.nm} 공개 표(${w.base.replaceAll('-', '.')} 기준)에서 모았어요. 신고하고 수수료를 내면 정한 날 내놓아요.`;
    if (w.url) {
      a.href = w.url;
      a.textContent = w.direct ? `${w.nm} 대형폐기물 신고하기` : `${w.nm} 누리집에서 '대형폐기물' 찾기`;
      const ext = document.createElement('span'); ext.setAttribute('aria-hidden', 'true'); ext.textContent = ' ↗';
      const sr = document.createElement('span'); sr.className = 'sr-only'; sr.textContent = '(새 창)';
      a.append(ext, sr);
    }
  };
  const m = getMyDong()?.href.match(/^\/kok\/([^/]+)\/([^/]+)\//);
  const mine = m && list.find((x) => x.k === `${m[1]}/${m[2]}`);
  if (mine) sel.value = mine.k;
  sel.addEventListener('change', show);
  show();
}

export function initMovePage() { onPage(mount); }
