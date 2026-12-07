// 동네 콕보기 화면(/kok/). 설계 메모는 src/pages/kok/index.astro 머리말.
// 상태는 모두 주소(?by=&to=&k=&dep=&mon=&ht=&sort=)와 이 브라우저에만. 출퇴근 곳은 서버·분석으로 보내지 않는다.
import { dv } from './dv.ts';
import { onPage, noteUrl } from './soft-nav.ts';
import { announce, copyText } from './copy.ts';
import { toast } from './ui/toast.ts';
import { countIn, pyIn, budgetShare, type KokHist, type KokType, type KokMore } from '../../scripts/lib/kok-hist.ts';
import { ICONS } from '../lib/icons.ts';
import { NICK } from '../lib/station-nick.ts';
import { jusoFind, geocode, roadShort, OURS, type Juso } from './addr-search.ts';
import { loadSubway, loadLate, lastFrom, fromPlace, carMin, km, routeLinks, type Subway, type Late } from './kok-commute.ts';
import { loadBus, fromPlaceTransit, modeLabel, legText, type Bus } from './kok-transit.ts';
import { PRI, PRI_MAX, parsePri, type PriKey } from '../../scripts/lib/kok-pri.ts';
import { funnel } from './funnel.ts';
import { clock } from '../lib/clock.ts';
import { m2Of } from '../lib/pyeong.ts';

type Med = [number | null, number, number | null, number | null, number];
type Row = [string, string, string, string, string, [Med, Med, Med, Med?], (number | null)[], [number, number, string | null], [number, number, string | null], [number, number] | null];
type Hist = { from: string; to: string; d: Record<string, Partial<Record<KokType, KokHist>>> };
type Place = { n: string; sub: string; ll: [number, number]; id: string; k?: string };
type Commute = { txt: string; sort: number; aria: string };
type CmpD = { y: number | null; k: number | null; lt: [number, string, string, string, (number | null)?, (string | null)?] | null; nt: [string, number, string | null, number, number] | null; g: [string, number, number, number] | null; cv: (number | null)[] };

const MAX = 3, PAGE = 20, TOP = 3, TOP_MIN = 5, KOK_Z = 13, /* 동 카드가 보이는 확대(base.ts DONG_CARD_Z와 같게) */ CAND_KEY = 'dnkk:kok:cand:v1';
const TN: Record<KokType, string> = { v: '빌라', o: '오피스텔', a: '아파트', h: '원룸·다가구' };
const TI: Record<KokType, number> = { v: 0, o: 1, a: 2, h: 3 };
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
const choOf = (t: string) => [...t].map((c) => { const k = c.charCodeAt(0) - 0xac00; return k >= 0 && k < 11172 ? CHO[Math.floor(k / 588)] : c; }).join('');
import { wonOr } from '../lib/money.ts';
const won = (v: number | null) => wonOr(v); // '만' 빠지면 '1억 500원'으로 읽힘(2026-12-03 버그 찾기 32번)
const josa = (w: string) => { const ch = w.charCodeAt(w.length - 1) - 0xac00; return ch >= 0 && ch <= 11171 && ch % 28 ? '은' : '는'; };
const eun = (w: string) => { const ch = w.charCodeAt(w.length - 1) - 0xac00; return ch >= 0 && ch <= 11171 && ch % 28 ? `${w}을` : `${w}를`; };
const star = `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS.star}</svg>`;
// 예산 안 거래의 몫을 '10건 중 N건'으로(2026-12-01 '그저 데이터' 빼기: 큰 동일수록 커지는 건수 대신 동끼리 견줄 수 있는 몫)
// 기간을 같이(2026-12-07 전체 점검 C-1: '10건 중 7건 예산 안'에 언제 거래인지 없었다). 거래 몫은 최근 12개월 실거래
const share = (h: number, all: number) => { const t = budgetShare(h, all); return t.includes('건 중') ? `최근 1년 ${t}` : t; };
const kokHref = (r: Row) => { const p = r[4].split('/').filter(Boolean); return p.length === 4 ? `/kok/${p.slice(1).join('/')}/` : null; };

let rowsP: Promise<{ period: string; d: Row[] }> | null = null;
let histP: Promise<Hist | null> | null = null;
let moreP: Promise<KokMore | null> | null = null;
const getJSON = <T,>(u: string) => fetch(dv(u)).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json() as Promise<T>; });

const html = document.documentElement.dataset;
// 지도가 나중에 뜰 때(공유 링크) 읽어 가는 마지막 상태
const last = () => ((window as unknown as { __kok?: { hit: Record<string, number> | null; info: unknown } }).__kok ??= { hit: null, info: null });
const setMap = (hit: Record<string, number> | null, pick: string[]) => {
  html.kok = '1'; html.kokPick = pick.join(','); last().hit = hit;
  document.dispatchEvent(new CustomEvent('kok:counts', { detail: hit }));
};
let prevMode: { rt?: string; rk?: string } | null = null; // 콕보기에 들어오기 전 전월세 보기(나가면 되돌림)
const clearMap = () => {
  if (html.kok !== '1') return;
  delete html.kok; delete html.kokPick; delete html.kokAt;
  last().hit = null; last().info = null; document.dispatchEvent(new CustomEvent('kok:info', { detail: null }));
  if (prevMode) { for (const k of ['rt', 'rk'] as const) { if (prevMode[k] === undefined) delete html[k]; else html[k] = prevMode[k]; } prevMode = null; document.dispatchEvent(new CustomEvent('rent:mode')); }
  document.dispatchEvent(new CustomEvent('kok:counts', { detail: null }));
};

function mount(root: HTMLElement) {
  root.dataset.ready = '1';
  const $ = <T extends Element = HTMLElement>(s: string) => root.querySelector<T>(s)!;
  const $$ = <T extends Element = HTMLElement>(s: string) => [...root.querySelectorAll<T>(s)];
  const P = new URLSearchParams(location.search);
  const st = {
    step: 'to' as 'pri' | 'to' | 'price' | 'list' | 'cand', // 첫 화면 = 오가는 곳(2026-12-07 사용자 A안)
    pr: parsePri(P.get('pr')),
    ar: (P.get('ar') ?? '').split(',').filter((x) => /^[a-z]+\.[a-z0-9-]+$/.test(x)).slice(0, 3),
    by: (P.get('by') === 'c' ? 'c' : 's') as 's' | 'c',
    to: P.get('to') ?? '',
    to2: P.get('to2') ?? '', // 둘이 살아요: 함께 사는 사람이 자주 오가는 곳(2026-12-03)
    k: (P.get('k') === 'j' ? 'j' : 'w') as 'j' | 'w', // 기본 월세(2026-12-03)
    dep: Number(P.get('dep')) || 0,
    mon: Number(P.get('mon')) || 0,
    t: (['v', 'o', 'a'].includes(P.get('ht') ?? '') || (P.get('ht') === 'h' && document.querySelector('#kok [data-t="h"], [data-t="h"]')) ? P.get('ht') : 'v') as KokType, // 원룸 버튼이 없으면(2026-12-01 참고 한 줄로) h는 빌라로
    sort: (['many', 'wide', 'near', 'pri'].includes(P.get('sort') ?? '') ? P.get('sort') : parsePri(P.get('pr')).length ? 'pri' : 'near') as 'near' | 'many' | 'wide' | 'pri',
    shown: PAGE,
    focus: '',
  };
  // 방문 통계(2026-12-02 사용자: 어디서 멈추는지): 처음부터 시작했을 때만 단계마다 한 번 센다. 고른 값은 보내지 않는다(src/scripts/funnel.ts)
  const ev = funnel();
  const fresh = !['pr', 'to', 'dep', 'd'].some((k) => P.get(k)) && location.hash !== '#cand' && location.hash !== '#cand-m';
  ev(fresh ? 'open' : 'link');
  let cand: string[] = [];
  try { cand = (P.get('d') ?? '').split(',').filter((c) => /^\d{8}$/.test(c)); if (!cand.length) cand = JSON.parse(localStorage.getItem(CAND_KEY) || '[]'); } catch { cand = []; }
  cand = cand.slice(0, MAX);
  let more: KokMore | null = null;
  let rows: Row[] = [], byCode = new Map<string, Row>(), hist: Hist | null = null, sub: Subway | null = null, bus: Bus | null = null;
  let places: Place[] = [];
  let place: Place | null = null;
  let place2: Place | null = null, slot: 1 | 2 = 1;
  let commuteOf: ((r: Row) => Commute | null) = () => null;
  let flownTo = '';
  let sortPicked = P.has('sort'); // 사람이 정렬 칸을 직접 눌렀는지(공유 링크의 sort도 그대로 존중)

  const save = () => { try { localStorage.setItem(CAND_KEY, JSON.stringify(cand)); } catch { /* 저장 못 해도 화면은 그대로 */ } };
  const setUrl = () => {
    const u = new URL(location.href);
    const q = u.searchParams;
    for (const k of ['pr', 'ar', 'by', 'to', 'to2', 'who', 'k', 'dep', 'mon', 'ht', 'sort', 'd']) q.delete(k);
    if (root.dataset.who === 'duo') q.set('who', '2'); // 둘이를 골랐다는 표시(2026-12-03 버그 5)
    if (st.pr.length) q.set('pr', st.pr.join(','));
    if (st.ar.length && !st.to) q.set('ar', st.ar.join(','));
    if (st.to) { q.set('by', st.by); q.set('to', st.to); if (st.to2) q.set('to2', st.to2); }
    if (st.dep) { q.set('k', st.k); q.set('dep', String(st.dep)); if (st.k === 'w') q.set('mon', String(st.mon)); }
    if (st.t !== 'v') q.set('ht', st.t);
    if (st.sort !== (st.pr.length ? 'pri' : 'near')) q.set('sort', st.sort);
    // 담은 동네 나란히는 주소 끝 #cand(같은 쪽이라 soft-nav가 새 화면으로 보지 않음). 공유 링크만 ?d=코드를 붙인다(링크 복사)
    if (st.step !== 'cand' && (u.hash === '#cand' || u.hash === '#cand-m')) u.hash = '';
    history.replaceState(history.state, '', u.href.replace(/%2C/gi, ','));
    noteUrl();
    // 고른 집 종류·전세/월세를 전월세 화면이 이어 받는다(2026-12-03 버그 찾기 98번: '아파트 전세'로 찾고 전월세 탭을 누르면 '빌라 월세'로 열렸다)
    if (st.dep) {
      const d = document.documentElement.dataset; d.rt = st.t; d.rk = st.k;
      try { localStorage.setItem('dnkk:rm:v1', st.t + st.k); } catch { /* 이번 화면만 */ }
    }
  };

  // ── 단계 바꾸기 ──
  // 폰 긴 상세 = 전체 화면 공용 틀(html.m-full + .bld-top 머리, 다른 화면과 같게 · 2026-12-01 사용자 '다른 스레드 상세 전환이랑 맞춰서').
  // 열 때 주소에 #cand를 한 칸 쌓아 휴대폰 '뒤로'가 결과 지도로 돌아오게. PC는 그대로 판 안에서 바뀐다(주소 한 칸은 같이 쌓음)
  let pushed = false;
  const openFull = () => {
    if (document.documentElement.classList.contains('msheet')) document.documentElement.classList.add('m-full');
    if (location.hash !== '#cand') { history.pushState(history.state, '', `${location.pathname}${location.search}#cand`); pushed = true; }
  };
  const closeFull = () => document.documentElement.classList.remove('m-full');
  const leaveCand = () => { if (pushed) { pushed = false; history.back(); } else { closeFull(); flownTo = ''; go(st.dep ? 'list' : 'to'); } };
  const onPop = () => {
    if (document.getElementById('kok') !== root) { removeEventListener('popstate', onPop); closeFull(); return; }
    if (st.step === 'cand' && location.hash === '#cand' && cardOn) { hideCard(); return; } // 폰 지도 카드 → 표
    if (st.step === 'cand' && location.hash !== '#cand' && location.hash !== '#cand-m') { hideCard(); pushed = false; closeFull(); flownTo = ''; go(st.dep ? 'list' : 'to'); } // 지도도 결과 자리(출퇴근 곳 둘레)로
  };
  addEventListener('popstate', onPop);
  root.addEventListener('click', (e) => { if ((e.target as Element).closest('[data-cand-back]')) leaveCand(); });
  // 회사를 고르면 바로 지도에(2026-12-02 사용자 '추천으로' 2 A안): 예산을 고르기 전에도 그 둘레로 가서 동마다 출퇴근 N분.
  // 예산을 고르면 목록 단계가 예산 안 거래 없는 동을 지우고 번호를 붙인다(지금과 같음)
  const PREVIEW_MAX = 60;
  const previewMap = () => {
    if (!place) return;
    const lab: Record<string, string> = {}, on: Record<string, number> = {};
    for (const r of rows) {
      const c = commuteOf(r);
      if (!c || c.sort > PREVIEW_MAX) continue;
      lab[r[0]] = labOf(c);
      on[r[0]] = 1;
    }
    setMap(on, cand);
    last().info = { lab, top: [], dest: { ll: place.ll, n: place.n }, dest2: place2 ? { ll: place2.ll, n: place2.n } : null, pts: {} };
    document.dispatchEvent(new CustomEvent('kok:info', { detail: last().info }));
    if (place2) { const k = `${place.id}|${place2.id}`; if (flownTo !== k) { flownTo = k; document.dispatchEvent(new CustomEvent('kok:fit', { detail: [place.ll, place2.ll] })); } } // 둘이: 두 곳이 다 보이게(버그 83)
    else if (flownTo !== place.id) { flownTo = place.id; html.kokAt = `${place.ll[0]},${place.ll[1]},${KOK_Z}`; document.dispatchEvent(new CustomEvent('kok:go', { detail: { ll: place.ll, z: KOK_Z } })); }
  };
  const go = (step: typeof st.step) => {
    if (step !== 'cand') { closeFull(); if (cardOn) { cardOn = false; delete html.kokCmap; card().hidden = true; } }
    // 정렬을 직접 고르지 않았으면 결과 때마다 다시 정한다(2026-12-07: 중요한 것 없이 '다음' → 회사 고름 → '예산 안 많은 순'이 눌린 채였다. 제목은 '출퇴근이 가장 짧은 3곳')
    if (step === 'list' && !sortPicked) st.sort = st.pr.length ? 'pri' : place ? 'near' : 'many';
    st.step = step; root.dataset.step = step;
    setUrl(); // 목록의 '동네 보기' 링크가 주소(?k=&dep=&mon=)를 그대로 붙이므로 그리기 전에(2026-12-03 버그 10: 동 화면에서 예산이 사라졌다)
    if (fresh && step !== 'pri' && step !== 'to') ev(step); // 'to'는 오가는 곳(또는 관심 지역)을 고른 순간에 센다(toList)
    $$<HTMLElement>('.kok-step').forEach((s) => { s.hidden = s.dataset.step !== step; });
    if (step === 'list') {
      paintMap(); renderList();
      // 처음 목록을 열면 지도를 출퇴근 곳 둘레(동이 보이는 단계)로: 목록은 지도 범위를 따라온다
      // 지도가 아직 안 떠 있으면(공유 링크로 바로 결과를 열 때) 지도가 뜨면서 html[data-kok-at]을 읽어 간다
      // 둘이: 두 곳과 맨 위 3곳이 다 보이게(버그 83, 판교 줌 그대로라 1~3등·'함께' 핀이 화면 밖이었다)
      if (place && place2) { const pts = [place.ll, place2.ll, ...Object.values((last().info as { pts?: Record<string, [number, number, string]> } | null)?.pts ?? {}).map((x) => [x[0], x[1]] as [number, number])]; const k = `${place.id}|${place2.id}|list`; if (flownTo !== k) { flownTo = k; document.dispatchEvent(new CustomEvent('kok:fit', { detail: pts })); } }
      else if (place && flownTo !== place.id && !(priOn()[0] === 'l' && flownTo.startsWith('l|'))) { flownTo = place.id; html.kokAt = `${place.ll[0]},${place.ll[1]},${KOK_Z}`; document.dispatchEvent(new CustomEvent('kok:go', { detail: { ll: place.ll, z: KOK_Z } })); }
      else if (!place) {
        // 출퇴근 곳이 없으면(중요한 것만 고름) 결과 3곳이 한 화면에 다 보이게
        const pts = Object.values((last().info as { pts?: Record<string, [number, number, string]> } | null)?.pts ?? {}).map((x) => [x[0], x[1]] as [number, number]);
        if (pts.length) { (html.kokFit = JSON.stringify(pts), document.dispatchEvent(new CustomEvent('kok:fit', { detail: pts }))); }
      }
      else document.dispatchEvent(new CustomEvent('kok:ask'));
    }
    else if (step === 'cand') { openFull(); renderCand(); }
    else if (step === 'price' && place) previewMap();
    else { setMap(null, cand); last().info = null; document.dispatchEvent(new CustomEvent('kok:info', { detail: null })); }
    if (step === 'pri') paintPri(); else priHint();
    if (step === 'to') showKeep();
    // 집값·중요한 것은 결과 위 칸에서 연다(2026-12-07 A안) → 뒤로는 결과로
    if (step === 'price') { const b = $<HTMLButtonElement>('[data-price-back]'); b.dataset.go = st.dep ? 'list' : needTo() ? 'to' : 'list'; b.querySelector('.kok-back-t')!.textContent = st.dep ? '결과' : '출퇴근'; }
    if (step === 'pri') $('[data-pri-back]').hidden = !st.dep;
    if (step === 'price') { press('[data-t]', (b) => b.dataset.t === st.t); setK(st.k); pressBudget(); }
    setUrl();
    const h = $(`.kok-step[data-step="${step}"]`).querySelector<HTMLElement>('h1, h2:not(.sr-only), .kok-sum-t');
    h?.setAttribute('tabindex', '-1'); h?.focus({ preventScroll: true });
    root.closest('.v-sheet, [data-sheet]')?.scrollTo?.({ top: 0 });
  };

  // ── ⓪ 중요한 것(2026-12-02 사용자 A안) ──
  // 출퇴근을 고르지 않으면 회사 질문은 건너뛴다(아무것도 안 고르면 지금처럼 출퇴근부터)
  // 회사·학교는 중요한 것과 상관없이 늘 묻는다(2026-12-02 사용자 '회사나 학교 안 적게 진행되는데?'). '출퇴근 없이 보기'를 누른 뒤에만 건너뛴다
  let skipTo = false;
  const needTo = () => !skipTo;
  const afterPri = (): typeof st.step => (needTo() && !place ? 'to' : 'list');
  // 예산을 아직 안 골랐으면 집값 화면에 눌려 있던 기본값(월세 1천만/60만, 같이 사는 사람 곳이 있으면 2천만/80만)으로 바로 결과(2026-12-07 사용자 A안)
  const fillBudget = () => {
    if (st.dep) return;
    const two = root.dataset.who === 'duo';
    if (st.k === 'j') st.dep = two ? 30000 : 20000; else { st.dep = two ? 2000 : 1000; st.mon = two ? 80 : 60; }
  };
  const toList = () => { if (fresh) ev('to'); fillBudget(); st.shown = PAGE; go('list'); };
  const paintPri = () => {
    $$<HTMLButtonElement>('[data-pk]').forEach((b) => {
      const i = st.pr.indexOf(b.dataset.pk as PriKey);
      b.setAttribute('aria-pressed', String(i >= 0));
      b.querySelector('.kok-pri-n')!.textContent = i >= 0 ? String(i + 1) : '';
    });
    $('[data-pri-go]').textContent = afterPri() === 'list' ? '이대로 보기' : '다음';
    priHint();
  };
  // 지도에 '고른 것이 두드러진 동' 이름표(map/kok-hint.ts): 결과 목록 전 단계에서만
  function priHint() {
    const detail = { keys: st.pr, ask: st.step === 'pri' || st.step === 'to' || (st.step === 'price' && !place) };
    (window as unknown as { __kokPri?: typeof detail }).__kokPri = detail; // 지도가 늦게 뜨면(주소로 바로 연 경우) 마지막 값을 읽어 간다
    document.dispatchEvent(new CustomEvent('kok:pri', { detail }));
  }
  root.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLButtonElement>('[data-pk]');
    if (!b) return;
    const k = b.dataset.pk as PriKey, n = PRI.find((p) => p.k === k)!.n;
    if (st.pr.includes(k)) { st.pr = st.pr.filter((x) => x !== k); announce(`${n} 뺐어요.`); }
    else if (st.pr.length >= PRI_MAX) { toast(`${PRI_MAX}개까지 고를 수 있어요. 하나를 다시 눌러 빼고 골라 주세요.`); return; }
    else { st.pr = [...st.pr, k]; announce(`${st.pr.length}번째로 ${n}.`); }
    paintPri(); setUrl();
  });
  // 같이 사는 사람 곳(2026-12-03 A안, 혼자/둘이 칩 대신): '＋ 같이 사는 사람 회사·학교도 넣기'를 누르면 duo. 이 기기에 기억(예전 '둘이' 저장값 그대로 이어짐)
  const WHO_KEY = 'dnkk:home:mode:v1';
  let duoHook: (() => void) | null = null; // 둘이 칸 다시 그리기(아래에서 정한다)
  const paintWho = (w: string) => { root.dataset.who = w; if (w !== 'duo' && place2) { place2 = null; st.to2 = ''; setCommute(); } duoHook?.(); root.querySelectorAll<HTMLButtonElement>('[data-who]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.who === w))); };
  paintWho(P.get('who') === '2' ? 'duo' : (() => { try { return localStorage.getItem(WHO_KEY) === 'duo' ? 'duo' : 'solo'; } catch { return 'solo'; } })());
  const setWho = (w: string) => { paintWho(w); try { localStorage.setItem(WHO_KEY, w); } catch { /* 그대로 */ } pressBudget(); setUrl(); };
  $('[data-pri-go]').addEventListener('click', () => {
    st.sort = st.pr.length ? 'pri' : place ? 'near' : 'many'; st.shown = PAGE;
    // 출퇴근을 뺐어도 이미 넣은 회사는 그대로 둔다(카드에 회색 한 줄로)
    const n = afterPri(); if (n === 'list') fillBudget(); go(n);
  });

  // ── ① 출퇴근 ──
  const press = (sel: string, on: (b: HTMLButtonElement) => boolean) => $$<HTMLButtonElement>(sel).forEach((b) => b.setAttribute('aria-pressed', String(on(b))));
  const q = $<HTMLInputElement>('#kok-q'), hits = $('#kok-hits');
  press('[data-by]', (b) => b.dataset.by === st.by);
  root.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLButtonElement>('[data-by]');
    if (b) { st.by = b.dataset.by as 's' | 'c'; press('[data-by]', (x) => x === b); if (place) { setCommute(); showKeep(); } }
  });
  // 회사·학교는 건물 이름·도로명·지번으로도(2026-12-01 사용자 '정확한 건물명이 낫지 않을까'): 역·동은 바로, 건물·주소는 행안부 주소 검색(검색 창과 같은 것).
  // 고르면 그때만 브이월드로 좌표를 한 번 받아(못 받으면 그 동 가운데) 브라우저 안에서 출퇴근을 계산한다. 주소에는 100m 단위로 줄인 좌표만 남긴다.
  let addrs: Juso[] = [], aTimer = 0, aSeq = 0;
  // 건물 이름이 'J'처럼 한 글자거나 숫자로 시작하면 도로명으로(2026-12-03 버그 38)
  const bdName = (a: Juso) => (a.bdNm && a.bdNm.trim().length >= 2 && !/^\d/.test(a.bdNm) ? a.bdNm.trim() : roadShort(a));
  const addrRow = (a: Juso, i: number) => `<button type="button" data-addr="${i}"><b>${esc(bdName(a))}</b><span>${esc(`${a.sggNm} ${roadShort(a)}`)}</span><i class="kok-hit-tag">건물</i></button>`;
  const find = () => {
    const raw = q.value.trim();
    const s = raw.replace(/\s+/g, '').replace(/역$/, '');
    clearTimeout(aTimer); const my = ++aSeq;
    if (!s) { hits.hidden = true; hits.innerHTML = ''; addrs = []; return; }
    if (!places.length) { hits.hidden = false; hits.innerHTML = '<p>찾을 곳을 불러오는 중이에요.</p>'; return; }
    // 초성(ㅁㅇ)도 머리말 찾기처럼(2026-12-07 C-10 검색 표: 머리말 찾기는 되고 회사 칸은 없음)
    const ch = /^[ㄱ-ㅎ]+$/.test(s);
    const f = places.filter((p) => ch ? choOf(p.n.replace(/\s/g, '')).includes(s) : p.n.includes(s) || `${p.sub}${p.n}`.replace(/\s/g, '').includes(s) || !!p.k?.includes(s))
      .sort((a, b) => Number(!a.n.startsWith(s)) - Number(!b.n.startsWith(s)) || Number(a.id[0] !== 's') - Number(b.id[0] !== 's')).slice(0, /\d/.test(raw) ? 3 : 6);
    const local = f.map((p) => `<button type="button" data-id="${esc(p.id)}"><b>${esc(p.n)}</b><span>${esc(p.sub)}</span></button>`).join('');
    const paint = (more: string, msg = '') => { hits.hidden = false; hits.innerHTML = local + more || `<p>${msg || '찾는 곳이 없어요. 회사 이름은 그 회사 건물(사옥)일 때만 나와요. 회사가 있는 건물 이름, 가까운 역, 도로명 주소(예: 테헤란로 152)로 찾아 주세요.'}</p>`; };
    paint('', '찾는 중이에요.');
    if (raw.length < 2 || !document.getElementById('v-sheet')?.dataset.juso) { if (!local) paint(''); return; }
    aTimer = window.setTimeout(async () => {
      const got = await jusoFind(raw.replace(/[%=><[\]]/g, ''));
      if (my !== aSeq) return;
      // 같은 건물 이름·도로명이 여러 줄이면 한 줄만(버그 102: '삼성전자(주) 평택캠퍼스'가 네 줄)
      const seen = new Set<string>();
      addrs = got.list.filter((a) => OURS.test(a.siNm)).filter((a) => { const k = `${bdName(a)}|${a.sggNm}`; if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 6);
      paint(addrs.map(addrRow).join(''), got.err === 'net' ? '주소 검색 서버에 연결하지 못했어요. 역이나 동 이름으로 찾아 주세요.' : '');
    }, 350);
  };
  q.addEventListener('input', find);
  hits.addEventListener('click', async (e) => {
    const b = (e.target as Element).closest<HTMLButtonElement>('button[data-addr]');
    const a = b && addrs[Number(b.dataset.addr)];
    if (!a || !b) return;
    const name = bdName(a);
    b.querySelector('span')!.textContent = '위치 찾는 중…';
    let ll = await geocode(a.jibunAddr);
    if (!ll) {
      const d = rows.find((r) => r[1] === a.emdNm && r[9] && a.sggNm.includes(r[3].split(' ').pop()!));
      if (d) { ll = d[9]; toast(`${name}의 정확한 위치를 찾지 못해 ${a.emdNm} 가운데로 계산할게요.`); }
    }
    if (!ll) { toast('이 주소의 위치를 찾지 못했어요. 가까운 역이나 동 이름으로 찾아 주세요.'); find(); return; }
    const p: Place = { n: name, sub: `${a.sggNm} ${roadShort(a)}`, ll: [Math.round(ll[0] * 1000) / 1000, Math.round(ll[1] * 1000) / 1000], id: '' };
    p.id = `a${p.ll[0].toFixed(3)},${p.ll[1].toFixed(3)},${name}`;
    choose(p);
  });
  hits.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLButtonElement>('button[data-id]');
    const p = b && places.find((x) => x.id === b.dataset.id);
    if (!p) return;
    choose(p);
  });
  // 바로 고르기(업무 지역 역)·지금 고른 곳 그대로
  // 둘이 살아요면 두 칸(나 · 함께 사는 사람). 찾기 칸은 눌린 칸을 채운다. 첫 곳을 넣으면 둘째 칸으로 넘어가 한 번 더 묻는다(넣지 않고 '이대로 다음'도 된다)
  const duo = () => root.dataset.who === 'duo';
  const paintDuo = () => {
    const box = $('.kok-duo'); box.hidden = !duo();
    if (!duo()) { slot = 1; return; }
    const one = (n: 1 | 2, p: Place | null, empty: string) => { const b = $(`[data-slot="${n}"]`); b.setAttribute('aria-pressed', String(slot === n)); b.querySelector('.kok-duo-n')!.textContent = p ? p.n : empty; };
    one(1, place, '아직 안 넣었어요'); one(2, place2, '넣어 주세요');
    $('[data-slot-x]').textContent = place2 ? '빼기' : '접기';
    q.placeholder = slot === 2 ? '같이 사는 사람이 자주 오가는 곳' : '건물 이름·주소·역·동 (예: 강남역, 영통동)';
  };
  duoHook = paintDuo;
  const choose = (p: Place) => {
    const second = duo() && slot === 2;
    if (second) { place2 = p; st.to2 = p.id; } else { place = p; st.to = p.id; }
    skipTo = false; st.ar = []; q.value = ''; find(); setCommute();
    announce(second ? `같이 사는 사람이 오가는 곳을 ${eun(p.n)}로 정했어요.` : `${eun(p.n)} 출퇴근하는 곳으로 정했어요.`);
    if (duo() && !second && !place2 && st.step === 'to') { slot = 2; paintDuo(); showKeep(); setUrl(); q.focus(); return; }
    slot = 1; paintDuo();
    toList();
  };
  const showKeep = () => {
    const b = $<HTMLButtonElement>('[data-keep]');
    b.hidden = !place;
    if (place) b.innerHTML = `<span><b>${esc(place.n)}</b>${place2 ? ` · <b>${esc(place2.n)}</b>` : ''} ${st.by === 'c' ? '자차' : '대중교통'}</span><span class="kok-cur-go">${duo() && !place2 ? '한 곳만 넣고 다음' : '이대로 다음'}</span>`;
    paintDuo();
  };
  $('[data-keep]').addEventListener('click', () => { if (!place) return; slot = 1; skipTo = false; setCommute(); toList(); });
  root.addEventListener('click', (e) => {
    const t = e.target as Element;
    const sb = t.closest<HTMLButtonElement>('[data-slot]'); if (sb) { slot = Number(sb.dataset.slot) as 1 | 2; paintDuo(); q.focus(); return; }
    if (t.closest('[data-duo-add]')) { slot = place ? 2 : 1; setWho('duo'); showKeep(); q.focus(); return; }
    // 빼기: 둘째 곳이 있으면 그것만, 없으면 두 칸을 접고 한 칸으로(예전 '혼자'로)
    if (t.closest('[data-slot-x]')) { if (!place2) { slot = 1; setWho('solo'); showKeep(); $<HTMLButtonElement>('[data-duo-add]').focus(); return; } place2 = null; st.to2 = ''; slot = 2; setCommute(); showKeep(); setUrl(); announce('같이 사는 사람이 오가는 곳을 뺐어요.'); }
  });
  root.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLButtonElement>('[data-quick]');
    if (!b) return;
    const p = places.find((x) => x.n === b.dataset.quick);
    if (p) choose(p); else toast('역 자료를 불러오는 중이에요. 잠시 뒤 다시 눌러 주세요.');
  });
  // ── 관심 지역(회사·학교 없이) ──
  const areaKey = (r: Row) => { const p = r[4].split('/'); return `${p[2]}.${p[3]}`; };
  const inArea = (r: Row) => !st.ar.length || st.ar.includes(areaKey(r));
  let asd = 'seoul';
  const areaNames = () => st.ar.map((k) => rows.find((r) => areaKey(r) === k)?.[3] ?? '').filter(Boolean);
  const paintArea = () => {
    press('[data-asd]', (b) => b.dataset.asd === asd);
    const seen = new Map<string, string>();
    for (const r of rows) if (r[4].split('/')[2] === asd && !seen.has(areaKey(r))) seen.set(areaKey(r), r[3]);
    $('.kok-area-l').innerHTML = [...seen].sort((a, b) => a[1].localeCompare(b[1], 'ko')).map(([k, n]) => `<button type="button" data-ar="${esc(k)}" aria-pressed="${st.ar.includes(k)}">${esc(n)}</button>`).join('') || '<p class="kok-note">불러오는 중이에요.</p>';
    $('[data-area-go]').textContent = st.ar.length ? `${areaNames().join('·')}에서 보기` : '지역 없이 수도권 전체로 보기';
  };
  $('[data-area-open]').addEventListener('click', (e) => {
    const box = $('#kok-area'), b = e.currentTarget as HTMLButtonElement;
    box.hidden = !box.hidden; b.setAttribute('aria-expanded', String(!box.hidden));
    if (!box.hidden) { const first = st.ar[0]; if (first) asd = first.split('.')[0]; paintArea(); }
  });
  root.addEventListener('click', (e) => {
    const t = e.target as Element;
    const sd = t.closest<HTMLButtonElement>('[data-asd]'); if (sd) { asd = sd.dataset.asd!; paintArea(); return; }
    const a = t.closest<HTMLButtonElement>('[data-ar]'); if (!a) return;
    const k = a.dataset.ar!;
    if (st.ar.includes(k)) st.ar = st.ar.filter((x) => x !== k);
    else if (st.ar.length >= 3) { toast('관심 지역은 3곳까지 고를 수 있어요. 하나를 다시 눌러 빼고 골라 주세요.'); return; }
    else st.ar = [...st.ar, k];
    paintArea();
  });
  $('[data-area-go]').addEventListener('click', () => { skipTo = true; place = null; st.to = ''; place2 = null; st.to2 = ''; st.pr = st.pr.filter((x) => x !== 'c' && x !== 'l'); if (st.sort === 'near') st.sort = st.pr.length ? 'pri' : 'many'; setCommute(); toList(); });

  // 출퇴근 곳이 그 동이면 '걸어서 0분' 대신 '이 동네 안'(2026-12-03 버그 29). 걸어서는 적어도 1분
  // 둘이 살아요(2026-12-03 버그 5): 함께 사는 사람의 곳(place2)도 넣으면 두 시간을 같이 적고, 줄 세우기는 두 사람 중 더 오래 걸리는 쪽으로
  const one = (p: Place) => {
    const base = mkCommute(p.ll), self = p.id[0] === 'd' ? p.id.slice(1) : '';
    return (r: Row): Commute | null => {
      if (self && r[0] === self) return { txt: '이 동네 안', sort: 0, aria: `${p.n}가 있는 동네` };
      const c = base(r);
      return c && /^걸어서 0분/.test(c.txt) ? { ...c, txt: c.txt.replace('0분', '1분'), sort: 1 } : c;
    };
  };
  const setCommute = () => {
    if (!place) { commuteOf = () => null; return; }
    const f1 = one(place), f2 = place2 ? one(place2) : null;
    if (!f2) { commuteOf = f1; return; }
    const memo = new Map<string, Commute | null>();
    commuteOf = (r) => {
      if (memo.has(r[0])) return memo.get(r[0])!;
      const a = f1(r), b = f2(r);
      const c = a && b ? { txt: `${a.txt} · ${b.txt}`, sort: Math.max(a.sort, b.sort), aria: `${place!.n}까지 ${a.aria}, ${place2!.n}까지 ${b.aria}` } : a ?? b;
      memo.set(r[0], c);
      return c;
    };
  };
  // 지도 동 칸에 붙는 짧은 출퇴근(두 사람이면 '25분 · 31분')
  const labOf = (c: Commute) => c.txt.replace(/(지하철|버스\+지하철|버스|자차) /g, '').replace(/걸어서 /g, '걸어 ');
  const mkCommute = (to: [number, number]): ((r: Row) => Commute | null) => {
    if (st.by === 'c') {
      return (r) => { if (!r[9]) return null; const [a, b] = carMin(r[9], to); return a === b ? { txt: `자차 약 ${a}분`, sort: a, aria: `자차로 약 ${a}분` } : { txt: `자차 ${a}~${b}분`, sort: a, aria: `자차로 약 ${a}분에서 ${b}분` }; }; // '자차 1~1분' 막기(버그 73)
    }
    if (!sub) return () => ({ txt: '대중교통 계산 중', sort: 1e9, aria: '' });
    const memo = new Map<string, Commute | null>();
    // 버스 자료가 오면 버스+지하철(kok-transit.ts), 못 오면 지하철만(kok-commute.ts)
    if (bus) {
      const f = fromPlaceTransit(sub, bus, to);
      return (r) => {
        if (!r[9]) return null;
        if (memo.has(r[0])) return memo.get(r[0])!;
        const x = f(r[9]);
        const c: Commute = x.min === null
          ? { txt: `가까운 정류장 ${x.near}km`, sort: 1e8 + x.near, aria: `가장 가까운 정류장까지 ${x.near}킬로미터` }
          : { txt: `${modeLabel(x.mode)} ${x.min}분`, sort: x.min, aria: `${modeLabel(x.mode)}로 약 ${x.min}분${x.legs.length ? `, ${legText(x.legs)}` : ''}` };
        memo.set(r[0], c);
        return c;
      };
    }
    const f = fromPlace(sub, to);
    return (r) => {
      if (!r[9]) return null;
      if (memo.has(r[0])) return memo.get(r[0])!;
      const x = f(r[9]);
      const c: Commute = x.min === null
        ? { txt: `가까운 역 ${x.near}km`, sort: 1e8 + x.near, aria: `가장 가까운 역까지 ${x.near}킬로미터` }
        : x.walk ? { txt: `걸어서 ${x.min}분`, sort: x.min, aria: `걸어서 약 ${x.min}분` }
          : { txt: `지하철 ${x.min}분`, sort: x.min, aria: `지하철로 약 ${x.min}분, ${x.st}역에서` };
      memo.set(r[0], c);
      return c;
    };
  };

  // ── ② 집값 ──
  const setK = (k: 'j' | 'w') => {
    st.k = k; press('[data-k]', (b) => b.dataset.k === k);
    $('.kok-j').hidden = k !== 'j'; $('.kok-w').hidden = k !== 'w'; $('.kok-custom').hidden = true;
  };
  setK(st.k);
  root.addEventListener('click', (e) => {
    const t = e.target as Element;
    const k = t.closest<HTMLButtonElement>('[data-k]'); if (k) { setK(k.dataset.k as 'j' | 'w'); return; }
    // 전세도 월세처럼 금액을 고른 뒤 '이 조건으로 보기'(2026-12-03 버그 8: 전세를 누르면 보기 버튼이 사라져 금액을 눌러야 넘어가는 줄 몰랐다)
    const d = t.closest<HTMLButtonElement>('[data-dep]'); if (d) { press('[data-dep]', (x) => x === d); $('.kok-custom').hidden = true; return; }
    if (t.closest('[data-dep-more]')) { press('[data-dep]', () => false); $('.kok-custom').hidden = false; $<HTMLInputElement>('#kok-dep').focus(); return; }
    const wd = t.closest<HTMLButtonElement>('[data-wdep]'); if (wd) { press('[data-wdep]', (x) => x === wd); return; }
    const wm = t.closest<HTMLButtonElement>('[data-mon]'); if (wm) { press('[data-mon]', (x) => x === wm); return; }
    const g = t.closest<HTMLElement>('[data-go]'); if (g) { go(g.dataset.go as typeof st.step); return; }
  });
  // 월세: 보증금·월세 기본값(보통 많이 고르는 1천만/60만, 둘이면 2천만/80만 · 2026-12-03 버그 5)을 눌린 채로 두어 한 번에 '보기'
  function pressBudget() {
    const two = root.dataset.who === 'duo';
    press('[data-wdep]', (b) => Number(b.dataset.wdep) === (st.k === 'w' && st.dep ? st.dep : two ? 2000 : 1000));
    press('[data-mon]', (b) => Number(b.dataset.mon) === (st.k === 'w' && st.mon ? st.mon : two ? 80 : 60));
    press('[data-dep]', (b) => Number(b.dataset.dep) === (st.k === 'j' && st.dep ? st.dep : two ? 30000 : 20000));
  }
  pressBudget();
  $('[data-w-go]').addEventListener('click', () => {
    st.k = 'w';
    st.dep = Number($('[data-wdep][aria-pressed="true"]').dataset.wdep);
    st.mon = Number($('[data-mon][aria-pressed="true"]').dataset.mon);
    st.shown = PAGE; go('list');
  });
  $('[data-j-go]').addEventListener('click', () => {
    const d = $<HTMLButtonElement>('[data-dep][aria-pressed="true"]');
    if (!d) { $('.kok-custom').hidden = false; $<HTMLInputElement>('#kok-dep').focus(); return; }
    st.k = 'j'; st.dep = Number(d.dataset.dep); st.shown = PAGE; go('list');
  });
  $('[data-custom-go]').addEventListener('click', () => {
    const v = Math.round(Number($<HTMLInputElement>('#kok-dep').value));
    if (!(v > 0)) { toast('보증금을 만 원 단위 숫자로 넣어 주세요. 예: 2억이면 20000'); return; }
    st.k = 'j'; st.dep = v; st.shown = PAGE; go('list');
  });

  // ── 결과 ──
  const counts = () => {
    const out: Record<string, number> = {};
    if (!hist) return out;
    for (const r of rows) out[r[0]] = countIn(hist.d[r[0]]?.[st.t], st.k, st.dep, st.mon)[0];
    return out;
  };
  let hit: Record<string, number> = {};
  // 지도 이름표·범례도 같은 집 종류·전세/월세로(지도는 html[data-rt|rk]를 읽는다)
  const paintMap = () => {
    hit = counts();
    const h = document.documentElement.dataset;
    prevMode ??= { rt: h.rt, rk: h.rk };
    if (h.rt !== st.t || h.rk !== st.k) { h.rt = st.t; h.rk = st.k; document.dispatchEvent(new CustomEvent('rent:mode', { detail: { t: st.t, k: st.k } })); }
    setMap(hit, cand);
  };
  // 같은 예산이면 넓이(2026-12-01 사용자 '넓은 걸 선택하고 멀지만 싼 집… 고민'): 예산 안 거래 넓이 가운데 값(평), 비교할 때 받는 /geo/kok-more.json
  const pyOf = (r: Row) => pyIn(more, r[0], st.t, st.k, st.dep, st.mon);
  const pyTxt = (r: Row, long = false) => { const p = pyOf(r); if (!p) return ''; return `약 ${p.py}평${long ? ` <small class="kk-m2">(${m2Of(p.py)}㎡)</small>` : ''}`; };
  // 동 가운데에서 가장 가까운 역까지 걸어서(직선 × 1.3 ÷ 4.5km/h, 어림)
  // 걸어서 30분이 넘으면 분 대신 거리(2026-12-02 사용자 제보 '야목역 걸어서 174분')
  const WALK_ST_MAX = 30;
  const stOf = (r: Row): { n: string; min: number; km: number } | null => {
    if (!sub || !r[9]) return null;
    let best = Infinity, n = '';
    for (const s of sub.s) { const d = km(r[9], [s[2], s[3]]); if (d < best) { best = d; n = s[0]; } }
    return { n: `${n}역`, min: Math.max(1, Math.round(((best * 1.3) / 4.5) * 60)), km: Math.round(best * 10) / 10 };
  };
  const budgetTxt = () => (st.k === 'j' ? `전세 ${won(st.dep)}까지` : `월세 ${won(st.dep)} / ${st.mon}만까지`);
  // ── 중요한 것: 동마다 사실 숫자 하나씩(kok-more.json l, src/lib/kok-more.ts) ──
  // 줄 세우기는 ①의 '칸'(출퇴근 10분, 걸어서 5분, 오르막 5·10·20·30m, 넓이 2평, 지은 해 5년)이 같을 때만 ②, 그다음 ③을 본다.
  // 점수를 더하지 않는다(가중치 = 판정처럼 읽힘). 자료가 없는 동은 그 기준에서 맨 뒤.
  const lifeOf = (r: Row) => more?.d[r[0]]?.l ?? null;
  const shopTxt = (l: NonNullable<ReturnType<typeof lifeOf>>) => [['편의점', l[1]], ['마트', l[2]], ['빨래방', l[3]]].filter(([, m]) => m).map(([n, m]) => `${n} <b>${m}분</b>`).join(' · ');
  const NO = 1e6;
  // 막차 늦게: 회사 쪽 역에서 이 동 길에 타는 역까지 열차로 오는 가장 늦은 평일 출발(동 화면 '돌아오는 막차'와 같은 계산, lastFrom).
  // undefined = 자료 받는 중, null = 지하철 길 없음/자차
  let lateAsk = false, late: Late | null = null, lateKey = '', lateMap: Map<number, { min: number; st: string }> | null = null, lateRoute: ReturnType<typeof fromPlace> | null = null;
  const lateOf = (r: Row): { min: number; st: string } | null | undefined => {
    if (!place || st.by === 'c') return null;
    if (!sub || !late) { if (sub && !late && !lateAsk) lateAsk = true, void loadLate().then((x) => { late = x; if (document.getElementById('kok') !== root) return; if (st.step === 'list') renderList(); else if (st.step === 'cand') renderCand(); }).catch(() => {}); return undefined; }
    const key = place.ll.join(',');
    if (key !== lateKey) { lateKey = key; lateMap = lastFrom(sub, late, place.ll); lateRoute = fromPlace(sub, place.ll); }
    if (!r[9]) return null;
    const x = lateRoute!(r[9]);
    if (x.min === null || x.walk || x.si === undefined) return null;
    return lateMap!.get(x.si) ?? null;
  };
  type Fact = { sort: [number, number] | null; txt: string };
  // 한 번 그릴 때 같은 값을 여러 번 계산하지 않게(줄 세우기에서 수천 번 부른다). renderList 때마다 비운다
  let factMemo = new Map<string, Fact>();
  const fact = (k: PriKey, r: Row): Fact => {
    const id = `${k}${r[0]}`; let f = factMemo.get(id);
    if (!f) { f = fact0(k, r); factMemo.set(id, f); }
    return f;
  };
  const fact0 = (k: PriKey, r: Row): Fact => {
    const l = lifeOf(r);
    switch (k) {
      case 'c': { const c = commuteOf(r); if (!place) return { sort: null, txt: '' }; return c ? { sort: [Math.floor(c.sort / 10), c.sort], txt: esc(c.txt).replace(/(\d+(?:~\d+)?분)/, '<b>$1</b>') } : { sort: [NO, NO], txt: '출퇴근 계산 못 함' }; }
      case 'l': { if (!place) return { sort: null, txt: '' }; const x = lateOf(r); if (x === undefined) return { sort: [NO, NO], txt: '막차 계산 중' }; return x ? { sort: [-Math.floor(x.min / 30), -x.min], txt: `${esc(x.st)}역에서 <b>${clock(x.min)}</b>까지 타면 와요` } : { sort: [NO, NO], txt: st.by === 'c' ? '자차라 막차는 안 셌어요' : '지하철로 오는 길이 없어요' }; }
      case 'n': { const [h, all] = countIn(hist?.d[r[0]]?.[st.t], st.k, st.dep, st.mon); const v = all ? h / all : 0; return { sort: all >= TOP_MIN ? [-Math.round(v * 10), -h] : [NO, -h], txt: share(h, all) }; }
      case 'w': { const p = pyOf(r); return p ? { sort: [-Math.floor(p.py / 2), -p.py], txt: `같은 예산 넓이 <b>약 ${p.py}평</b>` } : { sort: [NO, NO], txt: more ? '거래가 적어 넓이는 알 수 없어요' : '넓이 계산 중' }; }
      case 'f': { const up = l?.[0]; if (up == null) return { sort: [NO, NO], txt: more ? '역까지 오르막 자료 없음' : '오르막 계산 중' }; const b = up < 5 ? 0 : up <= 10 ? 1 : up <= 20 ? 2 : up <= 30 ? 3 : 4; return { sort: [b, up], txt: up < 5 ? '역에서 오르막 <b>거의 없음</b>' : `역에서 오르막 <b>약 ${up}m</b>` }; }
      case 't': { const x = stOf(r); return x ? { sort: [Math.floor((x.min - 1) / 5), x.min], txt: x.min > WALK_ST_MAX ? `가까운 역(${esc(x.n)})까지 <b>${x.km}km</b>` : `${esc(x.n)} <b>걸어서 ${x.min}분</b>` } : { sort: [NO, NO], txt: '역 계산 중' }; }
      case 's': { if (!l) return { sort: [NO, NO], txt: more ? '생활 가게 자료 없음' : '계산 중' }; const ms = [l[1], l[2], l[3]].map((m) => m || 16); const mx = Math.max(...ms); return { sort: [Math.floor((mx - 1) / 5), ms.reduce((a, b) => a + b, 0)], txt: shopTxt(l) ? `걸어서 ${shopTxt(l)}` : '걸어서 15분 안 편의점·마트·빨래방 없음' }; }
      case 'g': { if (!l) return { sort: [NO, NO], txt: more ? '천·공원 자료 없음' : '계산 중' }; return l[6] ? { sort: [Math.floor((l[6] - 1) / 5), l[6]], txt: `${esc(l[5])} <b>걸어서 ${l[6]}분</b>` } : { sort: [NO, NO], txt: '걸어서 15분 안 천·공원 없음' }; }
      case 'y': { const y = more?.d[r[0]]?.y[CT()]; return y ? { sort: [-Math.floor(y / 5), -y], txt: `거래된 건물 지은 해 가운데 <b>${y}년</b>` } : { sort: [NO, NO], txt: more ? '지은 해 자료 없음' : '계산 중' }; }
      case 'k': { if (!l) return { sort: [NO, NO], txt: more ? '소아과 자료 없음' : '계산 중' }; return l[4] ? { sort: [Math.floor((l[4] - 1) / 5), l[4]], txt: `소아과 <b>걸어서 ${l[4]}분</b>` } : { sort: [NO, NO], txt: '걸어서 15분 안 소아과 없음' }; }
    }
  };
  const priOn = () => st.pr.filter((k) => (k !== 'c' && k !== 'l') || place);
  /** 고른 순서대로 비교: ①칸 → ②칸 → ③칸 → ①값 → 예산 안 거래 많은 순 */
  const priCmp = (a: Row, b: Row) => {
    const ks = priOn();
    if (place && !ks.includes('c')) { const far = (r: Row) => Number((commuteOf(r)?.sort ?? 1e12) > 60); const d = far(a) - far(b); if (d) return d; } // 출퇴근 1시간 넘는 동네는 뒤로
    const fa = ks.map((k) => fact(k, a).sort ?? [NO, NO]), fb = ks.map((k) => fact(k, b).sort ?? [NO, NO]);
    // ①은 묶음으로, 같은 묶음 안에서는 ②·③을 실제 값 순서로(2026-12-03 버그 91: 같은 묶음인데 역 4분이 3분보다 위였다)
    if (ks.length && fa[0][0] !== fb[0][0]) return fa[0][0] - fb[0][0];
    for (let i = 1; i < ks.length; i++) if (fa[i][1] !== fb[i][1]) return fa[i][1] - fb[i][1];
    if (ks.length && fa[0][1] !== fb[0][1]) return fa[0][1] - fb[0][1];
    return (hit[b[0]] ?? 0) - (hit[a[0]] ?? 0);
  };
  const priLine = () => priOn().map((k, i) => `${'①②③'[i]} ${PRI.find((p) => p.k === k)!.short}`).join(' → ');
  // ①을 몇 단위로 묶어 보는지 화면에 적는다(2026-12-03 버그 9: 10분 동네가 19분 동네보다 아래에 있어 순서가 틀려 보였다)
  const UNIT: Record<PriKey, string> = { c: '10분', l: '30분', n: '10건 중 1건', w: '2평', f: '오르막 높이(5·10·20·30m)', t: '5분', s: '5분', g: '5분', y: '5년', k: '5분' };
  const priUnit = () => { const ks = priOn(); return ks.length > 1 ? ` ①은 ${UNIT[ks[0]]}${ks[0] === 'f' ? '로 나눠 묶고' : ' 단위로 묶고'}, 같은 묶음 안에서는 ② 순서예요.` : ''; };
  /** 카드 숫자: 고른 것 ①②③ 먼저, 나머지(출퇴근·예산 안·넓이)는 회색 한 줄 */
  const facts = (r: Row) => {
    const ks = priOn();
    const top = ks.map((k, i) => { const f = fact(k, r); return f.txt ? `<p><em>${'①②③'[i]}</em><span>${f.txt}</span></p>` : ''; }).join('');
    const c = commuteOf(r), [h, all] = countIn(hist?.d[r[0]]?.[st.t], st.k, st.dep, st.mon);
    const rest = [!ks.includes('c') && c ? esc(c.txt) : '', !ks.includes('n') ? share(h, all) : '', !ks.includes('w') && pyOf(r) ? pyTxt(r) : ''].filter(Boolean).join(' · ');
    return `<div class="kok-fx">${top}${rest ? `<p class="o">${rest}</p>` : ''}</div>`;
  };
  // 맨 위 '조건에 맞는 동네 3곳'(2026-12-01 사용자 '여러 지역 고를 필요 없게', '지역 추천해 주고').
  // 지도를 옮기지 않아도 수도권 전체에서 고른다. 좋고 나쁨 판정 없이, 고른 기준을 화면에 그대로 적는다:
  // 출퇴근 곳이 있으면 '예산 안 거래 TOP_MIN건 이상' 중 출퇴근 짧은 순, 없으면 예산 안 거래 많은 순.
  // 맨 위 3곳은 예산 안 거래가 TOP_MIN건 이상이고 '10건 중 1건' 이상인 동네에서만(2026-12-03 사용자 '둘 다 방안대로': 1등이 '예산 안 집이 드물어요'였다)
  const roomy = (r: Row) => { const [h, all] = countIn(hist?.d[r[0]]?.[st.t], st.k, st.dep, st.mon); return h >= TOP_MIN && Math.round((h / all) * 10) >= 1; };
  const ROOMY = `예산 안 거래가 ${TOP_MIN}건 이상이고 10건 중 1건 넘는 동네를`;
  const topOf = (ok: Row[]) => {
    const many = (r: Row) => hit[r[0]] ?? 0;
    if (priOn().length) {
      // 회사를 넣었는데 출퇴근을 고르지 않았으면 1시간 안 동네에서만(넓은 순과 같은 기준, 수도권 끝 동네가 맨 위로 오지 않게)
      const near = place && !priOn().includes('c') ? ok.filter((r) => (commuteOf(r)?.sort ?? 1e12) <= 60) : ok;
      const enough = near.filter(roomy);
      const pool = enough.length >= TOP ? enough : near.length >= TOP ? near : ok;
      return { why: `${near !== ok && pool !== ok ? '출퇴근 1시간 안, ' : ''}${pool === enough ? ROOMY : '예산 안 거래가 있는 동네를'} ${priLine()} 순으로 줄 세웠어요.${priUnit()}`, top: [...pool].sort(priCmp).slice(0, TOP) };
    }
    if (!place) return { why: `예산 안 거래가 가장 많은 ${TOP}곳이에요.`, top: [...ok].sort((a, b) => many(b) - many(a)).slice(0, TOP) };
    const t = (r: Row) => commuteOf(r)?.sort ?? 1e12;
    const enough = ok.filter(roomy).sort((a, b) => t(a) - t(b) || many(b) - many(a));
    if (enough.length >= TOP) return { why: `${ROOMY.replace(/를$/, '')} 중 출퇴근이 가장 짧은 ${TOP}곳이에요.`, top: enough.slice(0, TOP) };
    const rest = ok.filter((r) => !enough.includes(r)).sort((a, b) => t(a) - t(b));
    return { why: `예산 안 거래가 있는 동네 중 출퇴근이 짧은 ${TOP}곳이에요.`, top: [...enough, ...rest].slice(0, TOP) };
  };
  // 3곳과 나머지 목록이 같은 모양(2026-12-01 다듬기: 버튼 순서·이름이 달라 헷갈렸다). 이름 누르면 지도, '동네 보기'는 동 페이지, ☆는 담기
  const item = (r: Row, rank = 0) => {
    const [h, all] = countIn(hist?.d[r[0]]?.[st.t], st.k, st.dep, st.mon);
    const c = commuteOf(r), on = cand.includes(r[0]), href = kokHref(r);
    return `<li class="kok-it${rank ? ' kok-it-top' : ''}${st.focus === r[0] ? ' is-focus' : ''}" data-c="${r[0]}">
      <button type="button" class="kok-it-go" data-fly="${r[0]}" aria-label="${esc(r[1])} 지도에서 보기"><b>${esc(r[1])}</b><span>${esc(r[3])}</span></button>
      ${priOn().length ? facts(r) : `<p class="kok-it-f">${c ? `<span class="kok-time" aria-label="${esc(c.aria)}">${esc(c.txt)}</span>` : ''}${pyOf(r) ? `<span class="kok-py" aria-label="같은 예산 거래 넓이 가운데 ${pyTxt(r)}">${pyTxt(r)}</span>` : ''}<span class="kok-n">${share(h, all)}</span></p>`}
      <div class="kok-it-a">
        ${href ? `<a class="kok-open" href="${esc(href)}${location.search}">동네 보기</a>` : ''}
        <button type="button" class="kok-add" data-add="${r[0]}" aria-pressed="${on}" aria-label="${esc(r[1])} 후보에 담기">${star}</button>
      </div>
    </li>`;
  };
  const renderList = () => {
    if (!rows.length || !hist) return;
    factMemo = new Map();
    $('.kok-sum-tok').textContent = !place && st.ar.length ? '관심 지역' : '출퇴근';
    $('.kok-sum-to').innerHTML = place ? `<b>${esc(place.n)}</b>${place2 ? ` · <b>${esc(place2.n)}</b>` : ''} ${st.by === 'c' ? '자차' : '대중교통'}` : st.ar.length ? `<b>${esc(areaNames().join('·'))}</b>` : '<b>수도권 전체</b>';
    $('.kok-sum-pr').innerHTML = `<b>${esc(budgetTxt())}</b> ${TN[st.t]}`;
    $('.kok-sum-pri').innerHTML = st.pr.length ? st.pr.map((k, i) => `<b>${'①②③'[i]} ${esc(PRI.find((p) => p.k === k)!.short)}</b>`).join('') : '<b>아직 안 골랐어요</b> · 눌러서 골라요';
    $('.kok-top-h').textContent = priOn().length ? '고른 순서대로 본 동네' : '조건에 맞는 동네 3곳';
    $<HTMLButtonElement>('[data-sort="pri"]').hidden = !priOn().length; if (!priOn().length && st.sort === 'pri') st.sort = place ? 'near' : 'many';
    press('[data-sort]', (b) => b.dataset.sort === st.sort);
    press('[data-t]', (b) => b.dataset.t === st.t);
    // 출퇴근 곳이 없으면 정렬은 하나뿐 → 고르는 칸을 숨긴다(눌리지 않는 회색 버튼 대신)
    $('[data-sort="near"]').hidden = !place; if (!place && st.sort === 'near') st.sort = 'many';
    press('[data-sort]', (b) => b.dataset.sort === st.sort);
    const okAll = rows.filter((r) => (hit[r[0]] ?? 0) > 0 && (place || inArea(r)));
    const { why, top } = topOf(okAll);
    $('.kok-top').hidden = !top.length;
    $('.kok-top-why').textContent = (!place && st.ar.length ? `${areaNames().join('·')} 안에서 ${why}` : why) + (place2 ? ' 출퇴근은 두 사람 중 더 오래 걸리는 쪽으로 견줘요.' : '');
    $('.kok-top-l').innerHTML = top.map((r, i) => item(r, i + 1)).join('');
    // 넓은 순은 '출퇴근 1시간 안·예산 안 거래 5건 이상'에서만(먼 시골 동네가 맨 위로 오지 않게, 화면에 기준을 적음)
    const wideOk = (r: Row) => (hit[r[0]] ?? 0) >= TOP_MIN && (!place || (commuteOf(r)?.sort ?? 1e12) <= 60);
    const ok = okAll.filter((r) => !top.includes(r) && (st.sort !== 'wide' || wideOk(r)));
    $('.kok-sort-why').textContent = st.sort === 'wide' ? `${place ? '출퇴근 1시간 안, ' : ''}예산 안 거래 ${TOP_MIN}건 이상인 동네를 같은 예산 넓이(가운데 값)가 넓은 순으로 보여 줘요.` : '';
    const key = st.sort === 'near' ? (r: Row) => commuteOf(r)?.sort ?? 1e12 : st.sort === 'wide' ? (r: Row) => -(pyOf(r)?.py ?? 0) : (r: Row) => -(hit[r[0]] ?? 0);
    if (st.sort === 'pri') ok.sort(priCmp); else ok.sort((a, b) => key(a) - key(b) || (hit[b[0]] ?? 0) - (hit[a[0]] ?? 0));
    if (st.focus) { const i = ok.findIndex((r) => r[0] === st.focus); if (i > 0) ok.unshift(...ok.splice(i, 1)); }
    $('.kok-scope').textContent = okAll.length
      ? `서울·경기·인천에서 예산 안 거래가 있는 동네 ${okAll.length.toLocaleString('ko-KR')}곳`
      : '';
    $('.kok-list').innerHTML = ok.slice(0, st.shown).map((r) => item(r)).join('')
      || (okAll.length ? '' : `<li class="kok-empty">서울·경기·인천에 ${esc(budgetTxt())} ${TN[st.t]} 거래가 최근 12개월에 없어요. 예산이나 집 종류를 바꿔 보세요.</li>`);
    const more = $<HTMLButtonElement>('.kok-morebtn');
    more.hidden = ok.length <= st.shown; more.textContent = '더 보기';
    $('.kok-rest-h').hidden = !ok.length;
    // 지도: 3곳에 번호, 동 카드엔 출퇴근 시간(출퇴근 곳이 없으면 그대로 가격), 출퇴근 곳 핀
    const lab: Record<string, string> = {};
    // ①이 막차 늦게면 지도 이름표도 막차 시각(2026-12-03 사용자 '지도 이름표도 막차 시각으로'), 아니면 출퇴근 분
    const byLate = priOn()[0] === 'l';
    if (place) for (const r of okAll) { if (byLate) { const x = lateOf(r); if (x) lab[r[0]] = `막차 ${clock(x.min)}`; continue; } const c = commuteOf(r); if (c) lab[r[0]] = labOf(c); }
    last().info = { lab: place ? lab : null, top: top.map((r) => r[0]), dest: place ? { ll: place.ll, n: place.n } : null, dest2: place2 ? { ll: place2.ll, n: place2.n } : null, pts: Object.fromEntries(top.filter((r) => r[9]).map((r) => [r[0], [r[9]![0], r[9]![1], r[1]]])) };
    document.dispatchEvent(new CustomEvent('kok:info', { detail: last().info }));
    // 막차 늦게가 ①이면 1~3등이 회사에서 멀 수 있다: 회사와 1~3등이 다 보이게(한 번만)
    if (byLate && place && late && top.length) { const pts = [place.ll, ...top.filter((r) => r[9]).map((r) => r[9]!)]; const k = `l|${pts.map((x) => x.join(',')).join('|')}`; if (flownTo !== k) { flownTo = k; delete html.kokAt; html.kokFit = JSON.stringify(pts); document.dispatchEvent(new CustomEvent('kok:fit', { detail: pts })); } }
    const cb = $<HTMLButtonElement>('.kok-cand-btn');
    cb.hidden = !cand.length; cb.innerHTML = `${star}담은 동네 ${cand.length}곳`; cb.setAttribute('aria-label', `내가 담은 동네 ${cand.length}곳 나란히 보기`);
  };
  $('.kok-morebtn').addEventListener('click', () => { st.shown += PAGE; renderList(); });
  root.addEventListener('click', (e) => {
    const t = e.target as Element;
    if (fresh && t.closest('a.kok-open, .kok-ax a[href^="/kok/"]')) ev('dong');
    const s = t.closest<HTMLButtonElement>('[data-sort]'); if (s && !s.disabled) { sortPicked = true; st.sort = s.dataset.sort as 'near' | 'many' | 'wide'; st.shown = PAGE; setUrl(); renderList(); return; }
    const ty = t.closest<HTMLButtonElement>('[data-t]'); if (ty) { st.t = ty.dataset.t as KokType; st.shown = PAGE; press('[data-t]', (b) => b.dataset.t === st.t); setUrl(); if (st.step === 'list') { paintMap(); renderList(); } announce(`${TN[st.t]}로 바꿨어요.`); return; }
    const f = t.closest<HTMLButtonElement>('[data-fly]'); if (f) { const r = byCode.get(f.dataset.fly!); if (r?.[9]) { st.focus = r[0]; document.dispatchEvent(new CustomEvent('sheet:to', { detail: 'peek' })); document.dispatchEvent(new CustomEvent('kok:go', { detail: r[9] })); /* 폰 목록 화면이면 지도 화면으로 바꾼 뒤 그 동으로 */ } return; }
    const a = t.closest<HTMLButtonElement>('[data-add]'); if (a) { toggle(a.dataset.add!); return; }
    const x = t.closest<HTMLButtonElement>('[data-del]'); if (x) { toggle(x.dataset.del!); renderCand(); return; }
  });
  const toggle = (c: string) => {
    const r = byCode.get(c); if (!r) return;
    if (cand.includes(c)) { cand = cand.filter((x) => x !== c); announce(`${eun(r[1])} 후보에서 뺐어요.`); }
    else if (cand.length >= MAX) { toast(`담은 동네는 ${MAX}곳까지예요. 담은 곳에서 한 곳을 빼고 담아 주세요.`); return; }
    else { cand = [...cand, c]; announce(`${eun(r[1])} 후보에 담았어요. 지금 ${cand.length}곳이에요.`); }
    save(); setMap(hit, cand); if (st.step === 'list') renderList();
  };

  // 지도에서 동 칸을 누르면 그 동을 목록 맨 위로
  const onPick = (e: Event) => {
    if (document.getElementById('kok') !== root || st.step !== 'list') return;
    const d = (e as CustomEvent<{ c: string; k: string }>).detail;
    const r = byCode.get(d.c);
    if (!r || !(hit[d.c] > 0)) return; // 지도 카드가 사정을 적는다
    st.focus = d.c; renderList();
    root.closest('.v-sheet, [data-sheet]')?.scrollTo?.({ top: 0, behavior: 'smooth' });
  };
  document.addEventListener('kok:pick', onPick);
  // 동네 찾기 전용 지도(2026-12-02 사용자 '동네찾기 전용지도로'): 동을 누르면 전월세로 넘어가지 않고 지도 위 카드 한 장에 그 동 결과
  const onCard = (e: Event) => {
    if (document.getElementById('kok') !== root) return;
    const { c, body } = (e as CustomEvent<{ c: string; body: HTMLElement }>).detail;
    const r = byCode.get(c);
    if (st.step !== 'list' || !r) { body.innerHTML = `<p class="kok-note">${st.step === 'list' ? '이 동네는 전월세 거래 자료가 적어요.' : '중요한 것과 집값을 고르면 이 동네 숫자를 보여 드려요.'}</p>`; return; }
    const href = kokHref(r);
    const ok = (hit[c] ?? 0) > 0;
    body.innerHTML = `<div class="kok-mc"><p class="kok-note">${esc(r[3])}</p>${ok ? facts(r) : `<p class="kok-note mt-1">${esc(budgetTxt())} ${TN[st.t]} 거래가 최근 12개월에 없어요.</p>`}
      <div class="kok-mc-a">${href ? `<a class="v-btn pri" href="${esc(href)}${location.search}">동네 보기</a>` : ''}${ok ? `<button type="button" class="v-btn sec" data-mc-add aria-pressed="${cand.includes(c)}">${star}${cand.includes(c) ? '담음' : '담기'}</button>` : ''}</div></div>`;
    if (fresh) body.querySelector('a.v-btn.pri')?.addEventListener('click', () => ev('dong'));
    body.querySelector('[data-mc-add]')?.addEventListener('click', (ev) => { toggle(c); const b = ev.currentTarget as HTMLButtonElement; const on = cand.includes(c); b.setAttribute('aria-pressed', String(on)); b.innerHTML = `${star}${on ? '담음' : '담기'}`; });
  };
  document.addEventListener('kok:card', onCard);

  // ── 담은 동네 나란히(이사 준비하는 사람, 2026-12-03 사용자 A2안 '줄 누르면 지도') ──
  // 세 동네를 열로 놓고 집값 → 역·출퇴근 → 걸어서 닿는 생활 → 밤에 아플 때 → 사는 사람을 한 줄씩 나란히. 사실 숫자만(색·순위·추천 없음).
  // 점 붙은 줄을 누르면 지도가 그 줄로 바뀐다: 담은 동 칸에 그 줄 값, 역·밤 소아과·천·공원·출퇴근 곳까지 점선과 이름표(map/rent.ts kok:info links).
  // 폰은 줄을 누르면 지도 화면 + 아래 카드(그 줄 세 값, ‹ › 다음 줄, '표로 보기'). 생활 숫자는 /geo/kok-cmp.json(src/lib/kok-cmp.ts)
  // 담은 동네 칸에는 번호를 붙이지 않고 동 이름만(2026-12-07 전체 점검 C-3: ①②③이 '중요한 것' 고른 순서와 담은 동네 칸 두 뜻이었다)
  type Cell = { t: string; s?: string; lab?: string; to?: [number, number, string, string] | null };
  type Line = { k: string; g: string; l: string; map?: boolean; f: (r: Row) => Cell };
  let cmpD: Record<string, CmpD> | null = null, cmpP: Promise<void> | null = null, cmpYm = '';
  // '다른 점만'이 기본(2026-12-07 전체 점검 제안: 같은 줄이 길어 다른 점이 묻혔다). 끄면 모두 보임
  let selRow = '', onlyDiff = true;
  // 나란히 화면에서만 바꾸는 전월세·집 종류(동네 찾기 조건은 그대로 둔다). 예산 줄은 조건과 같을 때만
  let ck: 'j' | 'w' | null = null, ct: KokType | null = null;
  const CK = () => ck ?? st.k, CT = () => ct ?? st.t;
  const cmpOf = (r: Row) => cmpD?.[r[0]] ?? null;
  const loadCmp = () => (cmpP ??= getJSON<{ d: Record<string, CmpD>; ym?: string | null } | null>('/geo/kok-cmp.json').then((x) => { cmpD = x?.d ?? {}; cmpYm = /^\d{4}-\d{2}$/.test(x?.ym ?? '') ? ` ${x!.ym!.replace('-', '.')} 말` : ''; }).catch(() => { cmpD = {}; }));
  const stLL = (n: string, near: [number, number] | null) => { if (!sub || !near) return null; let b: [number, number] | null = null, bd = Infinity; for (const s of sub.s) if (`${s[0]}역` === n || s[0] === n) { const d = km(near, [s[2], s[3]]); if (d < bd) { bd = d; b = [s[2], s[3]]; } } return b; };
  const shareTxt = (v: number | null | undefined): Cell => (v == null ? { t: '–' } : v >= 100 ? { t: '모두' } : v >= 95 ? { t: '거의 모두' } : v < 5 ? { t: '드물어요' } : { t: `${Math.max(1, Math.round(v / 10))}곳` });
  const lines = (): Line[] => {
    const ti = TI[CT()], yr = new Date().getFullYear(), kn = CK() === 'j' ? '전세' : '월세';
    const L: Line[] = [
      { k: 'price', g: `집값 · ${TN[CT()]} ${kn} 최근 12개월`, l: `${kn} 가운데`, map: true, f: (r) => { const m = r[5][ti]; if (CK() === 'j') return m?.[0] == null ? { t: '거래 적음' } : { t: won(m[0]), lab: won(m[0]) }; const dd = m?.[2] == null ? '' : m[2] >= 10000 ? `${Math.round(m[2] / 1000) / 10}억/` : `${m[2].toLocaleString('ko-KR')}/`; return m?.[3] == null ? { t: '거래 적음' } : { t: `${dd}${m[3]}만`, s: '보증금/월세', lab: `${dd}${m[3]}만` }; } },
      { k: 'age', g: '', l: '건물 나이', f: (r) => { const y = more?.d[r[0]]?.y[CT()]; return y ? { t: `${yr - y}년`, s: `${y}년쯤 지음` } : { t: '–' }; } },
    ];
    if (st.dep && CK() === st.k && CT() === st.t) L.push(
      { k: 'area', g: '', l: '같은 예산 넓이', f: (r) => { const p = pyOf(r); return p ? { t: `약 ${p.py}평`, s: `(${m2Of(p.py)}㎡)` } : { t: '거래 적음' }; } },
      { k: 'share', g: '', l: '예산 안 거래', f: (r) => { const [h, a] = countIn(hist?.d[r[0]]?.[st.t], st.k, st.dep, st.mon); return { t: share(h, a).replace(/<[^>]+>/g, '') }; } },
    );
    if (place) L.push({ k: 'commute', g: '역·출퇴근', l: `${place.n}${place2 ? `·${place2.n}` : ''}까지`, map: true, f: (r) => { const c = commuteOf(r); if (!c) return { t: '–' }; const t = c.txt.replace(/<[^>]+>/g, ''); return { t: t.replace(/^(지하철|버스|버스\+지하철|자차|걸어서) /, ''), s: (t.match(/^(지하철|버스\+지하철|버스|자차|걸어서)/) ?? [''])[0], lab: t.replace(/^(지하철|버스|버스\+지하철) /, '').replace(/^걸어서 /, '걸어 ').replace(/^자차 /, ''), to: r[9] ? [place!.ll[0], place!.ll[1], place!.n, ''] : null }; } });
    L.push(
      { k: 'station', g: place ? '' : '역·출퇴근', l: '역까지 걸어서', map: true, f: (r) => { const s = stOf(r); if (!s) return { t: '–' }; const ll = stLL(s.n, r[9]); const t = s.min > WALK_ST_MAX ? `${s.km}km` : `${s.min}분`; return { t, s: s.n, lab: `역 ${t}`, to: ll ? [ll[0], ll[1], s.n, ''] : null }; } },
      // 막차 기준 하나로(2026-12-07 사용자 전체 점검 결정 2번 추천대로): 회사·학교를 넣었으면 '회사→집 막차'(동네 찾기 결과와 같은 계산) 하나만,
      // 안 넣었으면 '집 앞 역 막차' 두 방향(○○행·○○행). 시각은 '밤 12:49' 한 모양, 숫자마다 어느 역에서인지
      place ? { k: 'last', g: '', l: `${place.n}→집 막차`, map: true, f: (r) => { const x = lateOf(r); if (x === undefined) return { t: '계산 중' }; if (!x) return { t: '–', s: st.by === 'c' ? '자차라 안 셌어요' : '지하철 길 없음' }; const ll = stLL(x.st, place!.ll); return { t: clock(x.min), s: `${x.st}역에서 평일`, lab: `막차 ${clock(x.min)}`, to: ll ? [ll[0], ll[1], `${x.st}역`, `평일 막차 ${clock(x.min)}`] : null }; } }
        : { k: 'last', g: '', l: '집 앞 역 막차', map: true, f: (r) => { const x = cmpOf(r)?.lt; if (!x) return { t: '–' }; const ll = stLL(x[1], r[9]); const two = x[4] != null && x[5]; return { t: `${clock(x[0])}${two ? `<br>${clock(x[4]!)}` : ''}`, s: `${x[1]}역 평일(${x[3]}행${two ? `·${x[5]}행` : ''})`, lab: `막차 ${clock(x[0])}`, to: ll ? [ll[0], ll[1], `${x[1]}역`, x[2]] : null }; } },
      { k: 'up', g: '', l: '역에서 오르막', f: (r) => { const up = lifeOf(r)?.[0]; return up == null ? { t: '–' } : { t: up < 5 ? '거의 없음' : `약 ${up}m` }; } },
      // 편의점·헬스장(어디나 있는 것)·약국 '지금 여는 곳'(세 동 같은 글) 줄은 뺐다(2026-12-07 사용자 전체 점검 결정 3번 추천대로, src/lib/common.ts)
      { k: 'laundry', g: '걸어서 5분 안 집 · 열 곳 중', l: '코인빨래방', f: (r) => shareTxt(cmpOf(r)?.cv[0]) },
      { k: 'green', g: '', l: '천·공원', map: true, f: (r) => { const x = cmpOf(r)?.g; return x ? { t: `${x[3]}분`, s: x[0], lab: `걸어서 ${x[3]}분`, to: [x[1], x[2], x[0], ''] } : { t: '15분 안 없음' }; } },
      { k: 'night', g: '밤에 아플 때', l: '밤 소아과', map: true, f: (r) => { const x = cmpOf(r)?.nt; if (!x) return { t: '5km 안 없음' }; const h = x[2] ? (x[2].includes('24시간') ? '24시간' : x[2].split(' · ')[0]) : ''; return { t: `${x[1]}km`, s: h, lab: `밤 소아과 ${x[1]}km`, to: [x[3], x[4], x[0], h] }; } },
      { k: 'young', g: `사는 사람 · 주민등록${cmpYm}`, l: '20~30대', f: (r) => { const v = cmpOf(r)?.y; return v == null ? { t: '–' } : { t: `${Math.round(v)}%` }; } },
      { k: 'kids', g: '', l: '아이(0~9세)', f: (r) => { const v = cmpOf(r)?.k; return v == null ? { t: '–' } : { t: `${Math.round(v)}%` }; } },
      { k: 'park', g: '', l: '공영주차장', f: (r) => (r[7][0] ? { t: `${r[7][0]}곳`, s: `${r[7][1].toLocaleString('ko-KR')}면` } : { t: '없음' }) },
    );
    return L;
  };
  const plainT = (c: Cell) => c.t.replace(/<[^>]+>/g, '');
  /** 지도: 고른 줄의 값을 담은 동 칸에, 갈 곳이 있으면 점선과 이름표 */
  const candMap = (picked: Row[], ln: Line | undefined) => {
    const lab: Record<string, string> = {}, links: { from: [number, number]; to: [number, number]; n: string; t: string; i: number }[] = [];
    picked.forEach((r, i) => {
      const c = ln?.map ? ln.f(r) : null;
      lab[r[0]] = c?.lab ?? '';
      if (c?.to && r[9]) links.push({ from: r[9], to: [c.to[0], c.to[1]], n: c.to[2], t: c.to[3], i });
    });
    if (hist) paintMap();
    // 같은 출퇴근 곳은 핀 하나(kok:info dest), 줄만 긋는다
    const dest = place ? { ll: place.ll, n: place.n } : null, dest2 = place2 ? { ll: place2.ll, n: place2.n } : null;
    last().info = { lab, top: picked.map((r) => r[0]), dest, dest2, only: Object.fromEntries(picked.filter((r) => r[9]).map((r) => [r[0], [r[9]![0], r[9]![1], r[1]]])), links: ln?.k === 'commute' ? links.map((x) => ({ ...x, n: '', t: '' })) : links };
    document.dispatchEvent(new CustomEvent('kok:info', { detail: last().info }));
    const pts = picked.map((r) => r[9]).filter((x): x is [number, number] => !!x);
    for (const x of links) pts.push(x.to);
    if (place) pts.push(place.ll);
    if (pts.length) (html.kokFit = JSON.stringify(pts), document.dispatchEvent(new CustomEvent('kok:fit', { detail: pts })));
  };
  const renderCand = () => {
    const picked = cand.map((c) => byCode.get(c)).filter((r): r is Row => !!r);
    $('.kok-cand-top-s').textContent = picked.map((r) => r[1]).join(' · ') || '담은 동네 없음';
    $('.kok-cand-sub').textContent = picked.length ? `최근 12개월 실거래와 걸어서 닿는 생활을 나란히 봐요.${place ? ` 출퇴근은 ${place.n}까지 ${st.by === 'c' ? '자차' : '대중교통'} 어림이에요.` : ''}` : '';
    const box = $('.kok-cand');
    if (!cmpD) void loadCmp().then(() => { if (document.getElementById('kok') === root && st.step === 'cand') renderCand(); });
    if (!picked.length) { candMap([], undefined); hideCard(); box.innerHTML = '<p class="kok-empty">아직 담은 동네가 없어요. 동네 화면이나 목록에서 ☆를 눌러 2~3곳을 담으면 여기서 나란히 볼 수 있어요.</p>'; return; }
    const L = lines();
    if (!L.some((x) => x.k === selRow && x.map)) selRow = place ? 'commute' : 'price';
    const cells = L.map((ln) => ({ ln, v: picked.map((r) => ln.f(r)) }));
    const same = (v: Cell[]) => v.length > 1 && v.every((c) => plainT(c) === plainT(v[0]));
    let body = '', g = '';
    for (const { ln, v } of cells) {
      if (ln.g) g = ln.g;
      const hide = onlyDiff && !ln.map && same(v);
      if (hide) continue;
      if (g) { body += `<tr class="cx-g"><th scope="rowgroup" colspan="${picked.length + 1}">${g}</th></tr>`; g = ''; }
      const sel = ln.k === selRow;
      const lab = ln.map ? `<button type="button" class="cx-l" data-row="${ln.k}" aria-pressed="${sel}"><span>${esc(ln.l)}</span><i aria-hidden="true"></i><span class="sr-only"> 지도에 보기</span></button>` : esc(ln.l);
      body += `<tr class="${ln.map ? 'cx-m' : ''}${sel ? ' is-sel' : ''}"${ln.map ? ` data-row="${ln.k}"` : ''}><th scope="row">${lab}</th>${v.map((c) => `<td>${c.t}${c.s ? `<small>${esc(c.s)}</small>` : ''}</td>`).join('')}</tr>`;
    }
    const tsel = `<label class="cx-sel"><span class="sr-only">집 종류</span><select data-cx-t>${(['v', 'h', 'o', 'a'] as KokType[]).filter((t) => t !== 'h' || root.querySelector('[data-t="h"]')).map((t) => `<option value="${t}"${t === CT() ? ' selected' : ''}>${TN[t]}</option>`).join('')}</select></label>`;
    box.innerHTML = `
      <div class="cx-tools">
        <div class="cx-seg" role="group" aria-label="전세·월세"><button type="button" data-cx-k="w" aria-pressed="${CK() === 'w'}">월세</button><button type="button" data-cx-k="j" aria-pressed="${CK() === 'j'}">전세</button></div>
        ${tsel}
        <button type="button" class="cx-chip" data-cx-diff aria-pressed="${onlyDiff}">다른 점만</button>
      </div>
      <p class="cx-hint"><i aria-hidden="true"></i>점 붙은 줄을 누르면 지도가 그 내용으로 바뀌어요</p>
      ${place ? '' : '<button type="button" class="cx-ask" data-go="to"><b>＋ 회사·학교 넣기</b><small>출퇴근 시간도 나란히</small></button>'}
      <table class="cx-t" style="--cx-n:${picked.length}">
        <caption class="sr-only">담은 동네 나란히: ${picked.map((r) => esc(r[1])).join(', ')}</caption>
        <colgroup><col class="cx-c0">${picked.map(() => '<col>').join('')}</colgroup>
        <thead><tr><td></td>${picked.map((r, i) => `<th scope="col"><span class="cx-n">${esc(r[1])}</span><small>${esc(r[3])}</small><button type="button" class="cx-x" data-del="${r[0]}" aria-label="${esc(r[1])} 빼기">빼기</button></th>`).join('')}</tr></thead>
        <tbody>${body}</tbody>
      </table>
      <div class="cx-go">${picked.map((r, i) => { const href = kokHref(r); return href ? `<a class="v-btn sec" href="${esc(href)}${location.search}">${esc(r[1])} 보기</a>` : ''; }).join('')}</div>
      <p class="kok-note mt-3">걸어서 몇 분·km는 직선거리로 어림한 값이고, '열 곳 중'은 이 동에서 전월세 거래가 있던 집들에서 잰 몫이에요.</p>`;
    const ln = L.find((x) => x.k === selRow);
    candMap(picked, ln);
    if (cardOn) paintCard();
  };
  // ── 폰: 줄을 누르면 지도 화면 + 아래 카드 ──
  let cardOn = false;
  const card = () => {
    let c = document.getElementById('kok-cmap');
    if (!c) {
      c = document.createElement('section'); c.id = 'kok-cmap'; c.className = 'kok-cmap'; c.hidden = true; c.setAttribute('aria-label', '지도에서 보는 줄');
      document.body.append(c);
      c.addEventListener('click', (e) => {
        const t = e.target as Element;
        const mv = t.closest<HTMLButtonElement>('[data-cm-mv]');
        if (mv) { const ms = lines().filter((x) => x.map); const i = ms.findIndex((x) => x.k === selRow); selRow = ms[(i + Number(mv.dataset.cmMv) + ms.length) % ms.length].k; renderCand(); return; }
        if (t.closest('[data-cm-close]')) history.back();
      });
    }
    return c;
  };
  const paintCard = () => {
    const picked = cand.map((c) => byCode.get(c)).filter((r): r is Row => !!r);
    const ms = lines().filter((x) => x.map), i = ms.findIndex((x) => x.k === selRow), ln = ms[i];
    if (!ln) return;
    card().innerHTML = `<div class="kok-cmap-hd"><button type="button" data-cm-mv="-1" aria-label="이전 줄">‹</button><h2>${esc(ln.l)}<small>${i + 1} / ${ms.length}</small></h2><button type="button" data-cm-mv="1" aria-label="다음 줄">›</button></div>
      <ul>${picked.map((r, j) => { const c = ln.f(r); return `<li><span class="cx-n">${esc(r[1])}</span><b>${c.t}</b>${c.s ? `<small>${esc(c.s)}</small>` : ''}</li>`; }).join('')}</ul>
      <button type="button" class="v-btn sec w-full" data-cm-close>표로 보기</button>`;
  };
  const showCard = () => {
    cardOn = true; closeFull();
    document.dispatchEvent(new CustomEvent('sheet:to', { detail: 'peek' }));
    html.kokCmap = '1'; card().hidden = false; paintCard();
    if (location.hash !== '#cand-m') history.pushState(history.state, '', `${location.pathname}${location.search}#cand-m`);
    window.setTimeout(() => { if (cardOn) renderCand(); }, 650); // 지도 화면으로 바뀌어 크기가 정해진 뒤 다시 맞춤
  };
  function hideCard() {
    if (!cardOn) return;
    cardOn = false; delete html.kokCmap; card().hidden = true;
    const tg = document.getElementById('sh-toggle'); if (tg?.getAttribute('aria-expanded') === 'false') tg.click(); // 목록 화면으로 되돌림
    if (st.step === 'cand') openFull();
  }
  root.addEventListener('click', (e) => {
    const t = e.target as Element;
    const rw = t.closest<HTMLElement>('tr[data-row], button[data-row]');
    if (rw && !t.closest('a')) { selRow = rw.dataset.row!; if (document.documentElement.classList.contains('msheet')) showCard(); renderCand(); return; }
    const k = t.closest<HTMLButtonElement>('[data-cx-k]');
    if (k) { ck = k.dataset.cxK as 'j' | 'w'; renderCand(); return; }
    if (t.closest('[data-cx-diff]')) { onlyDiff = !onlyDiff; renderCand(); }
  });
  root.addEventListener('change', (e) => { const s = (e.target as Element).closest<HTMLSelectElement>('[data-cx-t]'); if (s) { ct = s.value as KokType; renderCand(); } });
  $('.kok-copy').addEventListener('click', (e) => { const u = new URL(location.href); u.hash = ''; if (cand.length) u.searchParams.set('d', cand.join(',')); void copyText(u.href.replace(/%2C/gi, ','), e.currentTarget as HTMLElement); });

  const off = () => {
    if (document.getElementById('kok') === root) return;
    document.removeEventListener('kok:pick', onPick); document.removeEventListener('kok:card', onCard); document.removeEventListener('dnkk:swap', off); removeEventListener('popstate', onPop); closeFull(); delete html.kokCmap; document.getElementById('kok-cmap')?.remove();
  };
  document.addEventListener('dnkk:swap', off);
  setMap(null, cand);

  // ── 자료 불러오기 ──
  rowsP ??= getJSON(root.dataset.src!);
  histP ??= getJSON<Hist | null>(root.dataset.hsrc!);
  Promise.all([rowsP, histP]).then(([x, h]) => {
    if (document.getElementById('kok') !== root) return;
    rows = x?.d ?? []; hist = h; byCode = new Map(rows.map((r) => [r[0], r]));
    cand = cand.filter((c) => byCode.has(c));
    places = rows.filter((r) => r[9]).map((r) => ({ n: r[1], sub: `${r[2]} ${r[3]}`, ll: r[9]!, id: `d${r[0]}` }));
    $('.kok-loading').hidden = true;
    moreP ??= getJSON<KokMore | null>('/geo/kok-more.json').catch(() => null);
    void moreP.then((m) => { more = m; if (document.getElementById('kok') !== root) return; if (st.step === 'list') renderList(); else if (st.step === 'cand') renderCand(); });
    return loadSubway().then((g) => {
      sub = g;
      const seen: Place[] = [];
      g.s.forEach((s) => {
        if (seen.some((p) => p.n === `${s[0]}역` && km(p.ll, [s[2], s[3]]) < 0.8)) { const p = seen.find((p) => p.n === `${s[0]}역`)!; if (!p.sub.includes(s[1])) p.sub += ` · ${s[1]}`; return; }
        seen.push({ n: `${s[0]}역`, sub: s[1], ll: [s[2], s[3]], id: `s${s[0]}@${s[2].toFixed(3)}`, k: NICK[s[0]]?.replace(/\s/g, '') });
      });
      places = [...seen, ...places];
      // 버스(2026-12-02): 지하철 뒤에 따로 받는다(크다). 오면 출퇴근을 다시 계산해 화면을 새로 그린다
      void loadBus().then((b) => {
        bus = b;
        if (document.getElementById('kok') !== root || !place || st.by === 'c') return;
        setCommute();
        if (st.step === 'list') renderList(); else if (st.step === 'cand') renderCand(); else if (st.step === 'price') previewMap();
      }).catch(() => { /* 버스 자료가 없으면 지하철만 */ });
    }).catch(() => { toast('지하철 자료를 불러오지 못했어요. 자차로 보거나 잠시 뒤 다시 해 주세요.'); });
  }).then(() => {
    if (document.getElementById('kok') !== root) return;
    place = places.find((p) => p.id === st.to) ?? null;
    // 건물·주소로 고른 곳(a위도,경도,이름)
    const am = !place && st.to.match(/^a(-?\d+\.\d+),(-?\d+\.\d+),(.+)$/);
    if (am) place = { n: am[3], sub: '', ll: [Number(am[1]), Number(am[2])], id: st.to };
    if (!place) st.to = '';
    // 둘이: 함께 사는 사람 곳(to2)도 같은 모양으로
    const am2 = place && st.to2.match(/^a(-?\d+\.\d+),(-?\d+\.\d+),(.+)$/);
    place2 = !place || !st.to2 ? null : places.find((p) => p.id === st.to2) ?? (am2 ? { n: am2[3], sub: '', ll: [Number(am2[1]), Number(am2[2])], id: st.to2 } : null);
    if (!place2) st.to2 = '';
    setCommute(); paintDuo();
    if (q.value) find();
    // 공유한 나란히 링크(?d=)나 새로 고침(#cand)은 결과 위에 나란히를 연다(뒤로 가면 결과)
    const wantCand = !!P.get('d') || location.hash === '#cand' || location.hash === '#cand-m';
    if (st.dep) go('list'); else if (st.to && !wantCand) { fillBudget(); go('list'); } else if (P.get('pr') && !wantCand) { const n = afterPri(); if (n === 'list') fillBudget(); go(n); } // 주소로 온 것만(자료가 오기 전에 누른 것으로 넘어가지 않게)
    if (wantCand) go('cand');
  }).catch(() => { $('.kok-loading').textContent = '동네 숫자를 불러오지 못했어요. 잠시 뒤 다시 해 주세요.'; });
}

export function initKokPage() {
  onPage(() => {
    const root = document.getElementById('kok');
    if (!root) { clearMap(); return; }
    if (!root.dataset.ready) mount(root);
  });
}
