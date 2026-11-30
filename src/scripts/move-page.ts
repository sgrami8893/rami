// 이사 준비(/rent/move/, 2026-11-30): 체크 표시는 localStorage에만. ?d=법정동코드면 그 동 주차장·발급기·동네 화면으로 링크를 바꾼다.
import { dv } from './dv.ts';
import { onPage } from './soft-nav.ts';
import { readCmp } from './compare-store.ts';

const KEY = 'dnkk:move:v1';
const read = (): Record<string, 1> => { try { const v = JSON.parse(localStorage.getItem(KEY) || '{}'); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; } catch { return {}; } };
const write = (v: Record<string, 1>) => { try { if (Object.keys(v).length) localStorage.setItem(KEY, JSON.stringify(v)); else localStorage.removeItem(KEY); } catch { /* 이번 화면에만 */ } };

type Row = [string, string, string, string, string, unknown, unknown, [number, number, string | null], [number, number, string | null]];

function mount() {
  const root = document.getElementById('move');
  if (!root || root.dataset.ready) return;
  root.dataset.ready = '1';
  const boxes = [...root.querySelectorAll<HTMLInputElement>('input[data-item]')];
  const count = document.querySelector<HTMLElement>('.mv-count');
  const paint = () => { if (count) count.textContent = `${boxes.filter((b) => b.checked).length}/${boxes.length} 했어요`; };
  const saved = read();
  boxes.forEach((b) => { b.checked = !!saved[b.dataset.item!]; });
  paint();
  root.addEventListener('change', (e) => {
    const b = (e.target as Element).closest<HTMLInputElement>('input[data-item]');
    if (!b) return;
    const v = read();
    if (b.checked) v[b.dataset.item!] = 1; else delete v[b.dataset.item!];
    write(v); paint();
  });
  // 계산기 링크: 접힘을 열고 그리로
  root.querySelectorAll<HTMLAnchorElement>('a[href="#move-calc"]').forEach((a) => a.addEventListener('click', (e) => {
    const d = document.getElementById('move-calc') as HTMLDetailsElement | null;
    if (!d) return;
    e.preventDefault(); d.open = true; d.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    d.querySelector('summary')?.focus({ preventScroll: true });
  }));
  // 담아 둔 동네가 있으면 '동네 비교' 링크에 바로 싣는다
  const tray = readCmp();
  const cmp = root.querySelector<HTMLAnchorElement>('a[data-slot="compare"]');
  if (cmp && tray.length) { cmp.href = `/rent/compare/?d=${tray.map((x) => x.c).join(',')}`; cmp.querySelector('span')!.textContent = `담은 동네 ${tray.length}곳 비교`; }

  const code = new URLSearchParams(location.search).get('d');
  if (!code || !/^\d{8}$/.test(code)) return;
  fetch(dv(root.dataset.src!)).then((r) => (r.ok ? r.json() : null)).then((x: { d: Row[] } | null) => {
    const r = x?.d.find((y) => y[0] === code);
    if (!r || document.getElementById('move') !== root) return;
    const ctx = document.querySelector<HTMLElement>('.mv-ctx');
    if (ctx) { ctx.textContent = `${r[2]} ${r[3]} ${r[1]}으로 이사할 때`.replace(/([가-힣])으로/, (m, ch: string) => ((ch.charCodeAt(0) - 0xac00) % 28 === 0 || (ch.charCodeAt(0) - 0xac00) % 28 === 8 ? `${ch}로` : m)); ctx.hidden = false; }
    const set = (slot: string, href: string | null, label: string) => root.querySelectorAll<HTMLAnchorElement>(`a[data-slot="${slot}"]`).forEach((a) => { if (!href) return; a.href = href; a.querySelector('span')!.textContent = label; });
    set('dong', r[4], `${r[1]} 시세·건물별 거래`);
    set('parking', r[7][2], r[7][0] ? `${r[1]} 공영주차장 ${r[7][0]}곳` : `${r[3]} 공영주차장`);
    set('muin', r[8][2], r[8][0] ? `${r[1]} 무인발급기 ${r[8][0]}곳` : `${r[3]} 무인발급기`);
  }).catch(() => { /* 동 정보 없이도 체크리스트는 그대로 */ });
}

export function initMovePage() { onPage(mount); }
