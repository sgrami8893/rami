// 주차장 지도 위 조건 칩(무료만·지금 운영시간 내·24시간·나올 때까지 운영) 공통 동작(2026-11-30 사용자 '필터 처음부터 보이고 선택한 대로 보여 주면 될 듯'):
// - 켠 조건은 주소 ?filter= 에 적어 둔다. 지도를 움직여 다른 지역 화면으로 넘어가도(soft-nav가 주소 뒤 ?를 이어 감) 그대로 켜져 있다.
// - 목록 없는 화면(수도권 첫 화면·시·도)은 칩을 여기서 켜고 끈다. 목록 화면은 parking-list.ts가 켜고 끄며 목록·지도를 함께 거른다.
// - 지금 운영시간 여부는 시간이 지나면 바뀌니 조건이 켜져 있으면 1분마다 지도를 다시 거른다.
import { onPage } from './soft-nav.ts';

const chipsOf = () => [...document.querySelectorAll<HTMLButtonElement>('#main [data-filter]')];
export const onFilters = () => new Set(chipsOf().filter((c) => c.getAttribute('aria-pressed') === 'true').map((c) => c.dataset.filter!));
const mapOnly = () => !!document.querySelector('#main [data-map-only]');

const writeUrl = () => {
  const on = [...onFilters()];
  const u = new URL(location.href);
  u.searchParams.delete('f');
  if (on.length) u.searchParams.set('filter', on.join(',')); else u.searchParams.delete('filter');
  if (u.href !== location.href) history.replaceState(history.state, '', u);
};

let bound = false;
export function initParkingChips() {
  if (bound) return;
  bound = true;
  document.addEventListener('click', (e) => {
    const c = (e.target as HTMLElement | null)?.closest<HTMLButtonElement>('#main [data-filter]');
    if (!c) return;
    if (mapOnly()) {
      c.setAttribute('aria-pressed', String(c.getAttribute('aria-pressed') !== 'true'));
      document.dispatchEvent(new CustomEvent('list:filtered'));
    }
    setTimeout(writeUrl, 0); // 목록 화면은 parking-list.ts가 먼저 켜고 끈 뒤에 주소를 적는다
  });
  onPage(() => {
    if (!mapOnly()) return;
    const q = new URLSearchParams(location.search), pre = (q.get('filter') ?? q.get('f'))?.split(',') ?? []; // ?f= 는 옛 약국 화면 주소(2026-12-07 전체 점검 B-06)
    chipsOf().forEach((c) => c.setAttribute('aria-pressed', String(pre.includes(c.dataset.filter ?? ''))));
    document.dispatchEvent(new CustomEvent('list:filtered'));
  });
  setInterval(() => { if (mapOnly() && onFilters().size) document.dispatchEvent(new CustomEvent('list:filtered')); }, 60_000);
}
