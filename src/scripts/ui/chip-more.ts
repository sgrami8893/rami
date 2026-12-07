// 지도 칩 줄이 넘칠 때 '더 있어요' 단추(2026-12-07 PC 브라우저 점검):
// 칩 줄은 한 줄 + 넘치면 옆으로 밀기(설계도 칩 줄 규칙)인데, 밀 수 있다는 표시가 없어 PC 1024px에선 [보기 ▾]가, 폰에선 [보기]·[필터]가 화면 밖에 숨어 있었다.
// 넘칠 때만 줄 오른쪽 끝에 작은 '›' 단추를 붙이고(누르면 옆으로 밀림), 끝까지 밀면 숨긴다. PC는 칩 위에서 휠을 굴려도 옆으로 밀린다.
const ROWS = '#main .v-rentmode, #main .v-filters > .v-mapf, .map-pane .leaflet-left > .mv-seg.kd-mseg.ex-lay';
const fix = (row: HTMLElement) => {
  let b = row.querySelector<HTMLButtonElement>(':scope > .kk-cmore');
  const over = row.scrollWidth - (b && !b.hidden ? b.offsetWidth + 8 : 0) > row.clientWidth + 4 && getComputedStyle(row).overflowX !== 'visible';
  if (!over) { if (b) b.hidden = true; return; }
  if (!b) {
    b = document.createElement('button');
    b.type = 'button'; b.className = 'kk-cmore'; b.setAttribute('aria-label', '칩 더 보기'); b.textContent = '›';
    b.addEventListener('click', () => row.scrollBy({ left: Math.max(120, row.clientWidth * 0.7), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }));
    row.append(b);
    row.addEventListener('scroll', () => check(), { passive: true });
    row.addEventListener('wheel', (e) => {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX) || row.scrollWidth <= row.clientWidth + 4) return;
      e.preventDefault(); row.scrollLeft += e.deltaY;
    }, { passive: false });
  }
  b.hidden = row.scrollLeft + row.clientWidth >= row.scrollWidth - 4;
};
let raf = 0;
const check = () => { if (raf) return; raf = requestAnimationFrame(() => { raf = 0; document.querySelectorAll<HTMLElement>(ROWS).forEach(fix); }); };
export function initChipMore() {
  addEventListener('resize', check, { passive: true });
  addEventListener('load', check);
  document.addEventListener('dnkk:swap', check);
  document.addEventListener('click', () => setTimeout(check, 50), { capture: true, passive: true });
  // 칩 줄은 자료를 받은 뒤 그려지기도 해서 처음 몇 초는 몇 번 더 본다
  for (const ms of [300, 1200, 3000]) setTimeout(check, ms);
}
