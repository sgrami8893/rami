// '이 동네 집 구경하기'(2026-12-02 B안): 동네 찾기 동 화면의 카드에서 전월세 동 화면으로 ?home=1 + 내 조건(t·pj/pd/pm)으로 온다.
// - 맨 위에 말하듯 한 문장("망원동에서 전세 2억 안쪽에 계약됐던 빌라예요 · 바꾸기")과 담은 동네 글자 탭.
// - 동 요약·유형 줄·탭(시세/계산)은 숨겨 집 목록 하나만 보이게(html.home-on). '동네 시세 전체 보기'로 원래 화면.
// - 바꾸기 = 동네 찾기로(주소에 있던 동네 찾기 조건 to·by·k·dep·mon·ht·pr 그대로).
import { onPage } from './soft-nav.ts';
import { dv } from './dv.ts';
import { rentMode, T_NAME } from './v2-rent-mode.ts';
import { priceRange } from './rent-filter.ts';
import { easy } from './rent-bld.ts';

const RENT_KEYS = ['t', 'pj', 'pd', 'pm', 'ar', 'home'];
type Row = [string, string, string, string, string, ...unknown[]];
let rowsP: Promise<{ d: Row[] } | null> | null = null;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function budget(): string {
  const k = rentMode().k, r = priceRange(k);
  if (!r) return '';
  const [lo, hi] = r.dep;
  if (k === 'j') return hi === null ? `전세 ${easy(lo)} 넘게` : lo ? `전세 ${easy(lo)}~${easy(hi)}` : `전세 ${easy(hi)} 안쪽`;
  const mh = r.mon[1];
  return `${hi !== null ? `보증금 ${easy(hi)} · ` : ''}${mh !== null ? `월 ${mh}만 ` : '월세 '}안쪽`;
}

function mount(box: HTMLElement) {
  const on = new URLSearchParams(location.search).get('home') === '1';
  document.documentElement.classList.toggle('home-on', on);
  box.hidden = !on;
  if (!on || box.dataset.ready) return;
  box.dataset.ready = '1';
  const code = box.dataset.code ?? '', dong = box.dataset.dong ?? '';
  const P = new URLSearchParams(location.search);
  const kq = new URLSearchParams(P); RENT_KEYS.forEach((k) => kq.delete(k));
  const all = new URLSearchParams(P); all.delete('home');
  const paint = () => {
    const t = rentMode().t, tn = T_NAME[t], b = budget();
    const ye = t === 'o' ? '이에요' : '예요';
    box.querySelector('.home-hello')!.innerHTML = `<b>${esc(dong)}</b>에서 ${b ? `<b>${esc(b)}</b>에 ` : ''}계약됐던 ${esc(tn)}${ye} <a class="home-chg" href="/kok/${kq.toString() ? `?${kq}` : ''}">바꾸기</a>`;
  };
  // 집 종류는 여기서 바로 바꾼다(2026-12-03 사용자 '건물 정보만 자유롭게'). 전세·월세는 예산과 한 묶음이라 '바꾸기'(동네 찾기)에서. 원룸·다가구는 건물별 자료가 없어 뺀다
  // 버튼은 v2-rent-mode.ts가 문서 위임으로 받고(data-rm-t), 누른 상태도 거기서 칠한다
  box.innerHTML = '<p class="home-hello"></p><div class="home-types" role="group" aria-label="집 종류">' + (['v', 'o', 'a'] as const).map((t) => `<button type="button" data-rm-t="${t}" aria-pressed="${rentMode().t === t}">${T_NAME[t]}</button>`).join('') + '</div><nav class="home-tabs" aria-label="담은 동네" hidden></nav>';
  paint();
  const onMode = () => { if (!box.isConnected) { document.removeEventListener('rent:mode', onMode); return; } paint(); };
  document.addEventListener('rent:mode', onMode);
  const full = document.createElement('a'); full.className = 'home-all'; full.href = `${location.pathname}${all.toString() ? `?${all}` : ''}`; full.textContent = '동네 시세 전체 보기';
  box.append(full);
  // 담은 동네(동네 찾기 후보) 글자 탭: 지금 동 + 담은 동 중 전월세 동 화면이 있는 곳
  let cand: string[] = [];
  try { cand = JSON.parse(localStorage.getItem('dnkk:kok:cand:v1') || '[]'); } catch { cand = []; }
  cand = cand.filter((c) => /^\d{8}$/.test(String(c)));
  if (!cand.length || (cand.length === 1 && cand[0] === code)) return;
  rowsP ??= fetch(dv('/geo/rent/compare.json')).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  void rowsP.then((rows) => {
    if (!rows || !box.isConnected) return;
    const by = new Map(rows.d.map((r) => [r[0], r]));
    const codes = cand.includes(code) ? cand : [code, ...cand];
    const nav = box.querySelector<HTMLElement>('.home-tabs')!;
    const links = codes.map((c) => by.get(c)).filter((r): r is Row => !!r && String(r[4]).split('/').filter(Boolean).length === 4);
    if (links.length < 2) return;
    nav.innerHTML = links.map((r) => `<a href="${esc(String(r[4]))}${esc(location.search)}"${r[0] === code ? ' aria-current="page"' : ''}>${esc(r[1])}</a>`).join('');
    nav.hidden = false;
  });
}
export function initHomeHead() {
  onPage(() => { const box = document.querySelector<HTMLElement>('[data-home-head]'); if (box) mount(box); else document.documentElement.classList.remove('home-on'); });
}
