// 지도 핀 시안: 겹침 정리(2026-12-03). 화면 안 핀을 우선순위대로 하나씩 놓고, 이미 놓인 것과 겹치면 점(.kp-dot)으로 줄인다.
// 우선순위: 고른 것 > 거래 많은 건물(3년 N건)·많이 모인 묶음(N곳) > 나머지. 동네 이름표는 겹치면 뒤의 것을 숨김.
(() => {
  const pane = () => document.querySelector('.leaflet-marker-pane');
  const num = (el) => {
    if (el.querySelector('.is-on, .is-sel') || el.classList.contains('is-active')) return 1e9;
    const t = (el.getAttribute('aria-label') || '') + ' ' + el.textContent;
    const m = t.match(/3년 (\d+)건/) || t.match(/(\d+)곳/) || t.match(/\+(\d+)/);
    return m ? +m[1] : 0;
  };
  const GAP = 3;
  let busy = false;
  const run = () => {
    const p = pane(); if (!p || busy) return; busy = true;
    const pins = [...p.querySelectorAll(':scope > .mv-bpin-wrap, :scope > .map-hit')];
    const lbls = [...p.querySelectorAll(':scope > .mv-lbl-wrap')];
    pins.forEach((e) => e.classList.remove('kp-dot')); lbls.forEach((e) => e.classList.remove('kp-hide'));
    const placed = [];
    const hit = (r) => placed.some((q) => r.left < q.right + GAP && r.right + GAP > q.left && r.top < q.bottom + GAP && r.bottom + GAP > q.top);
    const box = (e) => (e.firstElementChild || e).getBoundingClientRect();
    // 이름표 먼저(넓은 구역이 더 큰 맥락), 그다음 핀
    for (const e of lbls) { const r = box(e); if (hit(r)) e.classList.add('kp-hide'); else placed.push(r); }
    const order = pins.map((e) => [e, num(e)]).sort((a, b) => b[1] - a[1]);
    const dots = [];
    for (const [e] of order) { const r = box(e); if (hit(r)) dots.push(e); else placed.push(r); }
    dots.forEach((e) => e.classList.add('kp-dot'));
    busy = false;
    return { pins: pins.length, dots: dots.length, hidden: lbls.filter((e) => e.classList.contains('kp-hide')).length };
  };
  window.kpDeclutter = run;
  let t = 0;
  const later = () => { clearTimeout(t); t = setTimeout(run, 120); };
  if (window.kkMap) { window.kkMap.on('moveend zoomend', later); }
  const mo = new MutationObserver(later);
  const watch = () => { const p = pane(); if (p) mo.observe(p, { childList: true }); else setTimeout(watch, 300); };
  watch();
  later();
})();
