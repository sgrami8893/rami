// 하루 카드 줄 → 지도(2026-12-04 사용자 '우리 콘텐츠 최대한 지도로' 시안 1 '셋 다 이대로').
// 줄마다 '지도' 버튼: 출근은 회사까지 점선 + N분, 막차는 역 핀, 아플 때는 1km 원 안 밤에 여는 병원·약국 + 응급실.
// 생활 편의·주말은 이미 있는 지도 버튼(생활 가게 칸, 구경 칸 '지도에 길')을 대신 누른다. 한 번에 한 층: 다른 층이 켜지면 이 줄 강조는 꺼진다.
// 핀·카드는 둘러보기 층(tour.ts) 그대로라 모양이 다른 지도와 같다.
import { onPage } from './soft-nav.ts';
import { setTour, tourNow, type TourView } from './map/tour.ts';
import { announce } from './copy.ts';

type DayMap = { view?: TourView; seg?: string; btn?: string };

function mount(root: HTMLElement) {
  if (root.dataset.ready) return;
  root.dataset.ready = '1';
  let maps: Record<string, DayMap> = {};
  try { maps = JSON.parse(root.dataset.maps || '{}'); } catch { return; }
  const target = (m: DayMap) => (m.seg ? document.querySelector<HTMLButtonElement>(`[data-tour-seg] [data-seg="${m.seg}"]`) : m.btn ? document.querySelector<HTMLButtonElement>(`[${m.btn}]`) : null);
  // 대신 누를 버튼이 이 화면에 없으면(생활 가게 칸·산책길 줄이 없는 동) '지도'도 숨긴다
  for (const b of root.querySelectorAll<HTMLButtonElement>('[data-dmap]')) { const m = maps[b.dataset.dmap!]; if (!m || (!m.view && !target(m))) b.hidden = true; }
  const btns = [...root.querySelectorAll<HTMLButtonElement>('[data-dmap]:not([hidden])')];
  let on: string | null = null, mine: TourView | null = null;
  // 지도 숫자 한 줄(kok-dong.ts가 만든 .kd-mlegend)을 이 층 설명으로 잠시 바꾼다. 끄면 되돌린다
  const legend = (t: string | null) => {
    const lg = document.querySelector<HTMLElement>('.kd-mlegend');
    if (!lg) return;
    if (t) { lg.dataset.dayOrig ??= lg.innerHTML; lg.innerHTML = `<b>지도</b> ${t.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)}`; lg.hidden = false; }
    else if (lg.dataset.dayOrig !== undefined) { lg.innerHTML = lg.dataset.dayOrig; delete lg.dataset.dayOrig; }
  };
  const mark = (k: string | null) => {
    on = k;
    legend(k && maps[k]?.view ? maps[k].view!.label : null);
    for (const b of btns) { const y = b.dataset.dmap === k; b.setAttribute('aria-pressed', String(y)); b.closest('li')?.classList.toggle('on', y); }
  };
  for (const b of btns) b.addEventListener('click', () => {
    const k = b.dataset.dmap!, m = maps[k];
    if (!m) return;
    if (on === k) { // 다시 누르면 끈다
      if (m.seg) document.querySelector<HTMLButtonElement>('[data-tour-seg] [data-seg="price"]')?.click(); // 생활 가게 칸은 집값 칸으로 되돌림
      else if (mine && tourNow() === mine) setTour(null);
      mark(null); mine = null; announce('지도를 원래대로 돌렸어요.'); return;
    }
    if (m.view) {
      document.dispatchEvent(new CustomEvent('sheet:to', { detail: 'half' })); // 폰: 지도가 보이게
      mine = m.view; setTour(m.view); mark(k);
      announce(`지도에 ${m.view.label}을 보여 줘요. 가격 카드는 잠시 숨겨요.`);
      return;
    }
    const t = target(m);
    if (!t) return;
    t.click(); mine = tourNow(); mark(k);
  });
  // 다른 층(생활 가게·둘러보기·구경 원 등)이 켜지거나 꺼지면 이 줄 강조를 뗀다
  const off = () => { if (!root.isConnected) { document.removeEventListener('map:tour', off); return; } if (on && tourNow() !== mine) { mark(null); mine = null; } };
  document.addEventListener('map:tour', off);
}

export function initDayMap() {
  onPage(() => { for (const r of document.querySelectorAll<HTMLElement>('[data-dday]')) mount(r); });
}
