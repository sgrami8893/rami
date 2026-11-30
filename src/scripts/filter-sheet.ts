// 지도 위 '필터' 버튼 + 필터 시트 동작(FilterSheet.astro). 두 지도 같은 코드.
// - 열기: 폰(1023px 이하)은 아래 시트 + 어두운 바탕, PC는 버튼 바로 아래 판(바탕은 투명, 밖을 누르면 닫힘).
// - 고르는 즉시 지도에 적용(적용 버튼 없음). '지도 보기'·X·Esc·바탕 누르기로 닫고, 닫으면 버튼으로 초점을 돌린다.
// - 배지: 켠 조건 수(전월세 = 가격·면적·1년 변화, 주차장 = 시트 안 조건). 1 이상이면 버튼이 잉크 면.
// - 본문이 바뀌면(soft-nav) 새 버튼·시트에 다시 붙는다(문서 위임).
import { announce } from './copy.ts';

const LG = matchMedia('(min-width: 1024px)');
let openSheet: HTMLElement | null = null;
let opener: HTMLButtonElement | null = null;

const sheetOf = (b: Element) => document.getElementById(b.getAttribute('aria-controls') ?? '');
const dimOf = (s: HTMLElement) => s.previousElementSibling as HTMLElement | null;

async function count(s: HTMLElement): Promise<number> {
  if (s.dataset.fs === 'rent') {
    const { filterCount } = await import('./rent-filter.ts');
    return filterCount() + (document.documentElement.dataset.rc === '1' ? 1 : 0);
  }
  return s.querySelectorAll('.fs-body [aria-pressed="true"]').length;
}

export async function paintBadges() {
  for (const b of document.querySelectorAll<HTMLButtonElement>('#main [data-fs-open]')) {
    const s = sheetOf(b);
    if (!s) continue;
    const n = await count(s);
    const badge = b.querySelector<HTMLElement>('.fs-n')!;
    badge.hidden = !n; badge.textContent = n ? String(n) : '';
    b.classList.toggle('is-on', n > 0);
    b.setAttribute('aria-label', n ? `필터, 조건 ${n}개 켜짐` : '필터');
  }
}

async function fill(s: HTMLElement) {
  if (s.dataset.fs !== 'rent') return;
  const { mountFilterPanel } = await import('./rent-filter.ts');
  // 전세↔월세에 따라 칸이 달라지니 열 때마다 새로 그린다
  for (const [sel, which] of [['[data-fs-p]', 'p'], ['[data-fs-a]', 'a']] as const) {
    const box = s.querySelector<HTMLElement>(sel);
    if (!box) continue;
    box.replaceChildren();
    mountFilterPanel(box, which);
  }
}

const place = () => {
  if (!openSheet || !opener) return;
  if (!LG.matches) { openSheet.style.removeProperty('left'); openSheet.style.removeProperty('top'); openSheet.style.removeProperty('max-height'); return; }
  const r = opener.getBoundingClientRect();
  const W = Math.min(380, innerWidth - 24);
  openSheet.style.left = `${Math.round(Math.max(12, Math.min(r.left, innerWidth - W - 12)))}px`;
  openSheet.style.top = `${Math.round(r.bottom + 8)}px`;
  openSheet.style.maxHeight = `${Math.max(240, innerHeight - r.bottom - 24)}px`;
};

function close(focus = true) {
  if (!openSheet) return;
  openSheet.hidden = true;
  const d = dimOf(openSheet); if (d) d.hidden = true;
  document.documentElement.classList.remove('fs-open');
  opener?.setAttribute('aria-expanded', 'false');
  if (focus) opener?.focus({ preventScroll: true });
  openSheet = null; opener = null;
  removeEventListener('resize', place);
}

async function open(b: HTMLButtonElement) {
  const s = sheetOf(b);
  if (!s) return;
  close(false);
  await fill(s);
  openSheet = s; opener = b;
  s.hidden = false;
  const d = dimOf(s); if (d) d.hidden = false;
  document.documentElement.classList.add('fs-open');
  b.setAttribute('aria-expanded', 'true');
  place();
  addEventListener('resize', place);
  s.querySelector<HTMLElement>('.fs-body button, .fs-body input')?.focus({ preventScroll: true });
}

let started = false;
export function initFilterSheet() {
  void paintBadges();
  if (started) return;
  started = true;
  document.addEventListener('click', async (e) => {
    const t = e.target as Element;
    const ob = t.closest<HTMLButtonElement>('[data-fs-open]');
    if (ob) { if (opener === ob) close(); else await open(ob); return; }
    if (t.closest('[data-fs-close]') || t.closest('[data-fs-dim]')) { close(); return; }
    const rs = t.closest<HTMLElement>('[data-fs-reset]');
    if (rs) {
      const s = rs.closest<HTMLElement>('.v-fsheet')!;
      if (s.dataset.fs === 'rent') {
        const { clearFilters } = await import('./rent-filter.ts');
        clearFilters();
        if (document.documentElement.dataset.rc === '1') s.querySelector<HTMLButtonElement>('[data-rm-c]')?.click();
        await fill(s);
      } else s.querySelectorAll<HTMLButtonElement>('.fs-body [aria-pressed="true"]').forEach((x) => x.click());
      announce('필터 조건을 모두 풀었어요.');
      setTimeout(paintBadges, 0);
      return;
    }
    // 시트 안 스위치를 누르면 배지만 다시(동작은 각 도구 코드가 한다)
    if (t.closest('.v-fsheet')) setTimeout(paintBadges, 0);
  });
  document.addEventListener('keydown', (e) => {
    if (!openSheet) return;
    if (e.key === 'Escape') { e.preventDefault(); close(); return; }
    if (e.key !== 'Tab') return;
    // 시트 안에서만 초점이 돈다
    const f = [...openSheet.querySelectorAll<HTMLElement>('button, input, a[href]')].filter((x) => !x.hidden && x.offsetParent !== null);
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });
  document.addEventListener('rent:mode', () => void paintBadges());
  document.addEventListener('list:filtered', () => void paintBadges());
  document.addEventListener('dnkk:swap', () => { close(false); requestAnimationFrame(() => void paintBadges()); });
  LG.addEventListener('change', place);
}
