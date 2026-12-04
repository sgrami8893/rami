// 목록 정렬·더 보기(2026-11-26 v2). <div data-vlist data-limit="10"> 안의 [data-row] 줄을 다룬다.
// - 정렬: 같은 목록 머리의 <select data-vsort>. n(거래·개수 많은 순) · lo/hi(지금 보는 값 낮은/높은 순, data-v-{rt}{rk} 또는 data-v) · nm(이름순) · as(원래 순서)
// - 더 보기: limit개씩. 값이 없는 줄(data-v... 비어 있음)은 lo/hi 정렬에서 맨 뒤.
import { rentMode } from './v2-rent-mode.ts';
import { priceRange, priceOk } from './rent-filter.ts';
const ko = (a: string, b: string) => a.localeCompare(b, 'ko');
function valOf(r: HTMLElement) {
  const m = rentMode();
  const raw = document.documentElement.dataset.rr === '1' && r.dataset[`r${m.t}${m.k}`] !== undefined ? r.dataset[`r${m.t}${m.k}`] : r.dataset[`v${m.t}${m.k}`] ?? r.dataset.v;
  return raw === undefined || raw === '' ? null : Number(raw);
}
function setup(box: HTMLElement) {
  if (box.dataset.ready) return;
  box.dataset.ready = '1';
  const limit = Number(box.dataset.limit || 10);
  const list = box.querySelector<HTMLElement>('[data-rows]') ?? box;
  const rows = () => [...list.querySelectorAll<HTMLElement>(':scope > [data-row]')];
  const order = new Map(rows().map((r, i) => [r, i]));
  // 정렬: 한 줄 칩(눌린 것 하나). 옛 select도 받는다
  const sel = box.querySelector<HTMLSelectElement>('select[data-vsort]');
  const chips = [...box.querySelectorAll<HTMLButtonElement>('[data-vsort-v]')];
  box.querySelector<HTMLElement>('.v-sortchips')?.removeAttribute('hidden');
  const key = () => chips.find((c) => c.getAttribute('aria-pressed') === 'true')?.dataset.vsortV ?? sel?.value ?? 'as';
  const more = box.querySelector<HTMLButtonElement>('[data-vmore]');
  let shown = limit;
  const clip = () => {
    const rs = rows().filter((r) => !r.hidden);
    rs.forEach((r, i) => { if (i < shown) delete r.dataset.clip; else r.dataset.clip = ''; });
    if (more) { const left = rs.length - shown; more.hidden = left <= 0; more.textContent = `${Math.min(left, limit)}곳 더 보기 (남은 ${left}곳)`; }
  };
  // 지도 가격 필터(2026-11-30, rent-filter.ts)와 같은 조건으로 전월세 동·시군구 줄도 거른다(값이 없거나 범위 밖이면 숨김)
  const count = box.querySelector<HTMLElement>('.v-count');
  const count0 = count?.dataset.c ?? '';
  const filt = () => {
    const rs = rows().filter((r) => r.dataset.vaj !== undefined);
    if (!rs.length) return;
    const on = !!priceRange();
    const m = rentMode();
    let n = 0;
    for (const r of rs) {
      const v = valOf(r), d = r.dataset[`d${m.t}w`];
      const ok = !on || (v !== null && (m.k === 'j' ? priceOk(v, null) : priceOk(d ? Number(d) : 0, v)));
      r.hidden = !ok; if (ok) n++;
    }
    if (count) count.textContent = on ? `${count0.replace(/\d[\d,]*곳/, `${n}곳`)} · 가격 조건` : '';
  };
  const sort = () => {
    const k = key();
    const rs = rows();
    rs.sort((a, b) => {
      if (k === 'n') {
        // 지금 보는 종류·전월세 값이 없는 동('거래 적음')은 아래로(2026-12-03 버그 81: 고양시 빌라 월세 '거래 많은 순' 1등이 '거래 적음')
        const x = valOf(a), y = valOf(b);
        if ((x === null) !== (y === null)) return x === null ? 1 : -1;
        const mm = rentMode(); if (document.documentElement.dataset.rr === '1' && a.dataset[`rn${mm.t}${mm.k}`] !== undefined) return Number(b.dataset[`rn${mm.t}${mm.k}`]) - Number(a.dataset[`rn${mm.t}${mm.k}`]); // 재계약 보기: 재계약 많은 순
        const t = mm.t, f = t === 'a' && a.dataset.na !== undefined ? 'na' : t === 'h' && a.dataset.nh !== undefined ? 'nh' : 'n'; return Number(b.dataset[f]) - Number(a.dataset[f]);
      }
      if (k === 'nm') return ko(a.dataset.nm ?? '', b.dataset.nm ?? '');
      if (k === 'lo' || k === 'hi') {
        const x = valOf(a), y = valOf(b);
        if (x === null || y === null) return x === null ? (y === null ? 0 : 1) : -1;
        return k === 'lo' ? x - y : y - x;
      }
      return (order.get(a) ?? 0) - (order.get(b) ?? 0);
    });
    list.append(...rs);
    filt();
    clip();
  };
  sel?.addEventListener('change', () => { shown = limit; sort(); });
  chips.forEach((c) => c.addEventListener('click', () => { chips.forEach((x) => x.setAttribute('aria-pressed', String(x === c))); shown = limit; sort(); }));
  more?.addEventListener('click', () => { const first = rows().find((r) => r.dataset.clip !== undefined); shown += limit; clip(); first?.querySelector<HTMLElement>('a')?.focus(); });
  document.addEventListener('rent:mode', () => { if (document.contains(box)) sort(); });
  sort();
}
export function initLists() { document.querySelectorAll<HTMLElement>('[data-vlist]').forEach(setup); }
