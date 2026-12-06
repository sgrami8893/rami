// 전월세 보기 상태(빌라/오피스텔/아파트 · 전세/월세). 아파트는 주소에도 ?t=apt로 남긴다(공유·새로고침, 2026-11-27 제미나이 13:55) — RentMode.astro. 버튼은 본문이 바뀌어도(soft-nav) 문서 위임으로 동작한다.
import { announce } from './copy.ts';
const KEY = 'dnkk:rm:v1';
export type RentModeState = { t: 'v' | 'o' | 'a' | 'h'; k: 'j' | 'w' };
/** 유형 이름(원룸 = 단독·다가구, 2026-12-01) */
export const T_NAME = { v: '빌라', o: '오피스텔', a: '아파트', h: '원룸·다가구' } as const;
export const rentMode = (): RentModeState => {
  const d = document.documentElement.dataset;
  return { t: d.rt === 'o' ? 'o' : d.rt === 'v' ? 'v' : d.rt === 'h' ? 'h' : 'a', k: d.rk === 'j' ? 'j' : 'w' }; // 기본은 아파트(2026-11-30 사용자)·월세(2026-12-03 사용자: 대상 세입자 대부분이 월세)
};
/** 공공임대 접수 중 보기(2026-12-05 판 한 줄, 2026-12-07 지도 '보기' 칩 [시세|재계약|공공임대]도): [data-rm-p]을 누르면 판이 공고 목록(저장 안 함, 주소 ?pub=1, 집값 지도가 있는 화면 어디서나) */
export const pubOn = () => document.documentElement.dataset.pub === '1';
const paint = () => {
  const m = rentMode();
  const pub = pubOn();
  document.querySelectorAll<HTMLButtonElement>('[data-rm-p]').forEach((b) => b.setAttribute('aria-pressed', String(pub)));
  document.querySelectorAll<HTMLElement>('.v-rentmode').forEach((el) => { el.hidden = false; });
  document.documentElement.dataset.rmt = m.t; // 숫자 정리 묶음 순서(RentSummary)
  document.querySelectorAll<HTMLButtonElement>('[data-rm-t]').forEach((b) => b.setAttribute('aria-pressed', String(!pub && b.dataset.rmT === m.t)));
  // 지도 '매매' 보기(2026-12-04 설계도 5단계): 조건 칩 [전세|월세|매매]. html[data-rs="1"], 이 화면에서만(저장 안 함). 매매를 켜면 전세·월세는 꺼진 모양
  const dd = document.documentElement.dataset;
  if (dd.rs === '1' && !document.querySelector('[data-rm-s]')) delete dd.rs;
  document.querySelectorAll<HTMLButtonElement>('[data-rm-k]').forEach((b) => b.setAttribute('aria-pressed', String(dd.rs !== '1' && b.dataset.rmK === m.k)));
  document.querySelectorAll<HTMLButtonElement>('[data-rm-s]').forEach((b) => b.setAttribute('aria-pressed', String(dd.rs === '1')));
  // 매매일 땐 '시세/재계약'은 쓸 일이 없어 숨긴다(재계약은 빌리는 사람 숫자)
  document.querySelectorAll<HTMLElement>('.v-rentmode [data-l="보기"]').forEach((g) => { g.hidden = dd.rs === '1'; });
  document.querySelectorAll<HTMLElement>('[data-rm-t="h"]').forEach((b) => { b.hidden = dd.rs === '1'; }); // 원룸·다가구는 매매 자료 없음
  // 지도 '1년 변화' 보기(2026-11-30): 이 화면에서만(저장 안 함). html[data-rc="1"]
  document.querySelectorAll<HTMLButtonElement>('[data-rm-c]').forEach((b) => b.setAttribute('aria-pressed', String(document.documentElement.dataset.rc === '1')));
  // 지도 '재계약' 보기(2026-12-04): 전월세 화면에서만(저장 안 함). html[data-rr="1"]. 버튼 없는 화면으로 가면 끈다
  const h = document.documentElement.dataset;
  if (h.rr === '1' && !document.querySelector('[data-rm-r]')) delete h.rr;
  document.querySelectorAll<HTMLButtonElement>('[data-rm-r]').forEach((b) => b.setAttribute('aria-pressed', String(!pubOn() && (h.rr === '1') === (b.dataset.rmR === '1'))));
  // 목록 정렬 칩 '거래 많은 순' ↔ '재계약 많은 순'
  document.querySelectorAll<HTMLButtonElement>('[data-vsort-v="n"]').forEach((b) => { b.dataset.l0 ??= b.textContent ?? ''; b.textContent = h.rr === '1' ? '재계약 많은 순' : b.dataset.l0; });
};
/** 기본(아파트)이 아니면 주소에 ?t=villa|officetel|house, 아파트면 뺀다(쪽 이동 없이 replaceState). 예전 ?t=apt 주소도 그대로 열린다 */
const syncUrl = (m: RentModeState) => {
  const u = new URL(location.href);
  if (m.t === 'a') u.searchParams.delete('t'); else u.searchParams.set('t', ({ v: 'villa', o: 'officetel', h: 'house' } as const)[m.t]);
  if (pubOn() && document.querySelector('.v-rentmode')) u.searchParams.set('pub', '1'); else u.searchParams.delete('pub');
  if (u.href === location.href) return;
  history.replaceState(history.state, '', u.href);
  void import('./soft-nav.ts').then((s) => s.noteUrl());
};
/** 건물을 열면 그 건물 유형으로 탭을 맞춘다(2026-12-01 사용자 '빌라 찾고 들어갔으면 탭이 빌라로 전환돼야지') */
export function setRentType(t: RentModeState['t']) {
  const d = document.documentElement.dataset;
  if (rentMode().t === t) return;
  d.rt = t;
  const m = rentMode();
  try { if (m.t === 'a' && m.k === 'w') localStorage.removeItem(KEY); else localStorage.setItem(KEY, m.t + m.k); } catch { /* 이번 화면에만 */ }
  paint(); syncUrl(m);
  document.dispatchEvent(new CustomEvent('rent:mode', { detail: m }));
}
/** 동 화면에서 고른 유형의 거래가 이 동에 없을 때(2026-12-03 버그 찾기 28번: 전에 고른 빌라가 송도동에 남아 지도가 텅 비고 설명이 없었다).
 *  들어올 때는 거래가 가장 많은 유형으로 바꿔 알리고, 사람이 직접 고른 거면 바꾸지 않고 '없어요'만 알린다 */
function fitType(clicked: boolean) {
  if (pubOn()) return;
  const el = document.querySelector<HTMLElement>('#main [data-rt-n]');
  if (!el?.dataset.rtN) return;
  const order = ['v', 'o', 'a', 'h'] as const, n = el.dataset.rtN.split(',').map(Number), m = rentMode();
  if ((n[order.indexOf(m.t)] ?? 0) > 0) return;
  const has = order.map((t, i) => ({ t, n: n[i] ?? 0 })).filter((x) => x.n > 0 && document.querySelector(`[data-rm-t="${x.t}"]`)).sort((a, b) => b.n - a.n);
  if (!has.length) return;
  const name = el.dataset.dongName ?? '이 동네';
  void import('./ui/toast.ts').then(({ toast }) => {
    if (clicked) { toast(`${name}엔 최근 12개월 ${T_NAME[m.t]} 거래가 없어요. ${has.map((x) => T_NAME[x.t]).join('·')} 거래는 있어요.`); return; }
    setRentType(has[0].t);
    toast(`${name}엔 ${T_NAME[m.t]} 거래가 없어 ${T_NAME[has[0].t]}로 보여 줘요.`);
  });
}
/** 동 화면 '사면 보통' 줄에서 오면(?s=1) 매매 보기로 연다. 주소에서는 지운다(새로고침하면 시세로) */
const fromUrl = () => {
  const u = new URL(location.href);
  // ?t=도 화면을 바꿔 넘어올 때(soft-nav) 다시 읽는다. 첫 열기는 BaseLayout 머리 스크립트가 읽음(2026-12-04: 동 화면 '재계약·사면' 줄을 누르면 종류가 안 맞던 것)
  const t = ({ apt: 'a', villa: 'v', officetel: 'o', house: 'h' } as const)[u.searchParams.get('t') as 'apt'] as RentModeState['t'] | undefined;
  let changed = false;
  if (t && t !== rentMode().t && document.querySelector(`[data-rm-t="${t}"]`)) { const d = document.documentElement.dataset; d.rt = t; changed = true; try { localStorage.setItem(KEY, t + rentMode().k); } catch { /* 이번 화면에만 */ } }
  if (u.searchParams.get('s') !== '1') return changed;
  const ok = !!document.querySelector('[data-rm-s]');
  if (ok) { const h = document.documentElement.dataset; h.rs = '1'; delete h.rr; delete h.rc; }
  u.searchParams.delete('s'); history.replaceState(history.state, '', u.href);
  return ok || changed;
};
let started = false;
const setPub = (on: boolean) => {
  const d = document.documentElement.dataset;
  if (on === pubOn()) return;
  if (on) d.pub = '1'; else delete d.pub;
  paint(); syncUrl(rentMode());
  document.dispatchEvent(new CustomEvent('rent:pub', { detail: on }));
};
export function initRentMode() {
  if (new URL(location.href).searchParams.get('pub') === '1' && document.querySelector('.v-rentmode')) document.documentElement.dataset.pub = '1';
  // 이 스크립트가 늦게 받아지면 건물 목록·지도가 먼저 옛 종류로 그려질 수 있어, 주소로 바뀐 게 있으면 알린다
  if (fromUrl()) { paint(); document.dispatchEvent(new CustomEvent('rent:mode', { detail: rentMode() })); }
  paint();
  if (started) return;
  started = true;
  requestAnimationFrame(() => fitType(false));
  document.addEventListener('dnkk:swap', () => requestAnimationFrame(() => { const s = fromUrl(); paint(); if (s) document.dispatchEvent(new CustomEvent('rent:mode', { detail: rentMode() })); syncUrl(rentMode()); fitType(false); }));
  document.addEventListener('click', (e) => {
    const r = (e.target as Element).closest<HTMLButtonElement>('[data-rm-r]');
    if (r) {
      const h = document.documentElement.dataset;
      const wasPub = pubOn(); if (wasPub) setPub(false); // 공공임대 층에서 시세·재계약으로
      if ((h.rr === '1') === (r.dataset.rmR === '1')) { if (wasPub) announce(h.rr === '1' ? '지도 숫자를 재계약하면 오른 폭으로 바꿨어요.' : '지도 숫자를 시세로 바꿨어요.'); return; }
      if (r.dataset.rmR === '1') { h.rr = '1'; delete h.rc; delete h.rs; } else delete h.rr;
      paint();
      document.dispatchEvent(new CustomEvent('rent:mode', { detail: rentMode() }));
      announce(h.rr === '1' ? '지도 숫자를 재계약하면 오른 폭으로 바꿨어요.' : '지도 숫자를 시세로 바꿨어요.');
      return;
    }
    const sb = (e.target as Element).closest<HTMLButtonElement>('[data-rm-s]');
    if (sb) {
      const h = document.documentElement.dataset;
      if (h.rs === '1') return;
      h.rs = '1'; delete h.rr; delete h.rc;
      if (rentMode().t === 'h') { setRentType('a'); return void announce('원룸·다가구는 매매 자료가 없어 아파트 매매로 보여 드려요.'); }
      paint();
      document.dispatchEvent(new CustomEvent('rent:mode', { detail: rentMode() }));
      announce(`지도 숫자를 ${T_NAME[rentMode().t]} 매매가로 바꿨어요.`);
      return;
    }
    const c = (e.target as Element).closest<HTMLButtonElement>('[data-rm-c]');
    if (c) {
      if (document.documentElement.dataset.rr === '1') delete document.documentElement.dataset.rr;
      const h = document.documentElement.dataset;
      if (h.rc === '1') delete h.rc; else h.rc = '1';
      paint();
      document.dispatchEvent(new CustomEvent('rent:mode', { detail: rentMode() }));
      announce(h.rc === '1' ? '지도 카드를 1년 전보다 바뀐 정도로 바꿨어요.' : '지도 카드를 지금 시세로 바꿨어요.');
      return;
    }
    if ((e.target as Element).closest('[data-rm-p], [data-pub-back]')) {
      setPub(!pubOn());
      announce(pubOn() ? '공공임대 접수 중 공고 목록을 보여 줘요.' : '집값으로 돌아왔어요.');
      return;
    }
    const b = (e.target as Element).closest<HTMLButtonElement>('[data-rm-t], [data-rm-k]');
    if (!b) return;
    if (b.dataset.rmT && pubOn()) setPub(false); // 시세 유형을 고르면 공공임대 보기는 끈다
    const d = document.documentElement.dataset;
    // 원룸·다가구로 바꾸면 월세로(원룸 거래의 약 84%가 월세, 2026-12-01). 그 뒤 전세를 누르면 그대로 둔다
    if (b.dataset.rmT) { if (b.dataset.rmT === 'h' && d.rt !== 'h' && d.rs !== '1') d.rk = 'w'; d.rt = b.dataset.rmT; } else if (b.dataset.rmK) { d.rk = b.dataset.rmK; delete d.rs; }
    const m = rentMode();
    try { if (m.t === 'a' && m.k === 'w') localStorage.removeItem(KEY); else localStorage.setItem(KEY, m.t + m.k); } catch { /* 이번 화면에만 */ }
    paint();
    syncUrl(m);
    document.dispatchEvent(new CustomEvent('rent:mode', { detail: m }));
    announce(`${T_NAME[m.t]} ${d.rs === '1' ? '매매' : m.k === 'j' ? '전세' : '월세'} 기준으로 바꿨어요.`);
    if (b.dataset.rmT) fitType(true);
  });
}
