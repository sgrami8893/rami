// 첫 화면 지도(2026-12-02 사용자 "그냥 보여 주기가 아니라 가공해서 제공" → A안 '혼자 살 집 / 둘이 살 집').
// - 들어오자마자 동마다 두드러진 점 2개가 이름표로 떠 있다(묻지 않음, 처음은 '혼자 살 집' 보기). 칩 하나로 '둘이 살 집' 보기로 바뀐다.
//   두드러진 점 = 여러 공공자료를 묶어 수도권 동 가운데 값보다 나은 것만(src/lib/home-traits.ts). 나쁜 점·점수·순위 없음.
// - 이름표를 누르면 그 동네를 한 문단으로 풀어 쓴 카드 + '이 동네 자세히'(동네 찾기 동 화면)·'담기'.
// - (말로 찾기 칸은 2026-12-03 사용자 결정으로 뺐어요. 장소 찾기는 위 검색창(SearchSheet) 하나로, 고르면 kkFocus로 동 카드)
// - 조작판(.ex-ctl)과 카드(.ex-card)는 PC는 왼쪽 판(#main .home-slot), 폰은 지도 위에 놓는다(같은 요소를 옮김).
// - 전월세 값은 띄우지 않는다(상시 원칙: 전월세 값은 전월세 메뉴에서만).
import type { Ctx, Layer, Focus } from './shell.ts';
import { createMap, releaseMap, esc, placeLabels, meIcon, reduced } from './base.ts';
import { netFail, toast } from '../ui/toast.ts';
import { dv } from '../dv.ts';
import type { HomeT, Trait, Chip } from '../../lib/home-traits.ts';
import { clock } from '../../lib/clock.ts';
import { getMyDong, setMyDong, type MyDong } from '../my-dong.ts';
import { ICONS } from '../../lib/icons.ts';
import { isOpenNow, hoursFromCol } from '../open-now.ts';
import { kstNow } from '../../../scripts/lib/hours.ts';

type Sg = [number, number, string, string | null];
type Dg = [number, number, string, string | null, string | null, string, string | null, HomeT | null, (Chip | null)?];
/** 지도 위 칩 줄(2026-12-04 사용자 '추천으로': 이름표 A + 칩). 한 번에 한 층: 두드러진 점(기본) 또는 모든 동에 같은 숫자 하나 */
import { MAP_GROUPS, groupIcon, TOOL_ROOT, groupOfLay, type MapLayer } from '../../lib/map-groups.ts';
import { funnel } from '../funnel.ts';
import { toolAreaHref } from './area-href.ts';
type Lay = 'a' | 'st' | 'hub' | 'gr';
const LAYS: [Lay, string, string][] = [
  ['a', '두드러진 점', '수도권에서 드문 것'],
  ['st', '역까지', '동 가운데서 걸어서'],
  ['hub', '출근', '큰 직장 거리까지 대중교통 어림, 45분 안만'],
  ['gr', '공원·천', '동 가운데서 걸어서'],
];
/** 칩 층 이름표 한 줄(값이 없으면 null → 이름표를 두지 않음) */
const layLine = (c: Chip | null | undefined, k: Lay): string | null => {
  if (!c) return null;
  if (k === 'st') return c[0] != null ? `역 ${c[0]}분` : null;
  if (k === 'hub') return c[1] && c[2] != null ? `${c[1]} 출근 ${c[2]}분` : null;
  if (k === 'gr') return c[3] && c[4] != null ? `${c[3]} ${c[4]}분` : null;
  return null;
};
type Mode = 'solo' | 'duo';
const Z_DONG = 12;
const MODE_KEY = 'dnkk:home:mode:v1', CAND_KEY = 'dnkk:kok:cand:v1', CAND_MAX = 3;
const AGE = { young: 26.4, kids: 5.7 }; // 수도권 사람 전체 비율(life.ts AGE_ALL, 2026-11). 문장 비교에만

const josa = (w: string, a: string, b: string) => { const c = w.charCodeAt(w.length - 1) - 0xac00; return c >= 0 && c <= 11171 && c % 28 ? a : b; };

/** 동 한 문단: 두드러진 점만 사람 말로(판정 없음). 이름표에 뜬 사실을 먼저(2026-12-03 버그 찾기 3번: 이름표엔 있는데 카드엔 없었다), 그다음 고른 보기 순서. 세 가지까지 */
export function sentence(name: string, t: Trait, mode: Mode, labels: string[] = []): string {
  const b = (x: string | number) => `<b>${esc(String(x))}</b>`;
  const part: Partial<Record<keyof Trait, string>> = {
    st: t.st && `${esc(t.st[0])}역까지 ${t.st[2] ? `${b('오르막 없이')} ` : ''}걸어서 ${b(`${t.st[1]}분`)}쯤이에요.`,
    hb: t.hb && `${esc(t.hb[0])}까지 대중교통으로 ${b(`${t.hb[1]}분`)}쯤이에요.`,
    pe: t.pe && `소아과까지 걸어서 ${b(`${t.pe}분`)}이에요.`,
    lb: t.lb && `도서관까지 걸어서 ${b(`${t.lb}분`)}이에요.`,
    la: t.la && `코인빨래방까지 걸어서 ${b(`${t.la}분`)}이에요.`,
    gr: t.gr && `${esc(t.gr[0])}까지 ${mode === 'duo' ? '유모차로' : '걸어서'} ${t.gr[1]}분이에요.`,
    // 집 앞 역 막차(2026-12-07 결정 2): 어느 역에서인지 + 두 방향(○○행·○○행), 시각은 '밤 12:49' 한 모양
    ls: t.ls && `${esc(t.ls[1])}역 평일 막차가 ${b(clock(t.ls[0]))}(${esc(t.ls[2])}행)${t.ls[3] != null && t.ls[4] ? `·${b(clock(t.ls[3]))}(${esc(t.ls[4])}행)` : ''}이에요.`,
    yo: t.yo && `주민 가운데 20~30대가 ${b(`${Math.round(t.yo)}%`)}예요(수도권 ${AGE.young}%).`,
    ki: t.ki && `주민 가운데 10살 아래 아이가 ${b(`${t.ki}%`)}예요(수도권 ${AGE.kids}%).`,
  };
  const KIND: [RegExp, keyof Trait][] = [[/역 \d+분/, 'st'], [/ 출근 /, 'hb'], [/^소아과/, 'pe'], [/^도서관/, 'lb'], [/^빨래방/, 'la'], [/역 막차 /, 'ls'], [/^20·30대/, 'yo'], [/^아이 /, 'ki']];
  const first = labels.map((l) => KIND.find(([re]) => re.test(l))?.[1] ?? 'gr');
  const rest: (keyof Trait)[] = mode === 'solo' ? ['st', 'hb', 'lb', 'la', 'ls', 'yo', 'gr', 'pe', 'ki'] : ['pe', 'gr', 'st', 'hb', 'lb', 'ki', 'yo', 'la', 'ls'];
  const out = [...new Set([...first, ...rest])].map((k) => part[k]).filter((x): x is string => !!x).slice(0, 3);
  if (!out.length) return `${esc(name)}${josa(name, '은', '는')} 아직 견줄 자료가 적어요. '이 동네 자세히'에서 다른 숫자를 볼 수 있어요.`;
  out[0] = `${esc(name)}${josa(name, '은', '는')} ${out[0]}`;
  return out.join(' ');
}


const loadIdx = (): Promise<{ sgg: Sg[]; dong: Dg[] }> => fetch(dv('/geo/explore.json')).then((r) => (r.ok ? r.json() : { sgg: [], dong: [] })).catch(() => { netFail(); return { sgg: [], dong: [] }; });
const ico = (n: keyof typeof ICONS, s = 16) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n]}</svg>`;
// 할 일 칩(약국·전월세·주차장)은 2026-12-04 설계도 6단계에서 뺌: 메뉴를 화면 안에서 되풀이(5-3 버릴 것 3). 같은 곳은 왼쪽·아래 메뉴로
const readCand = (): string[] => { try { const v = JSON.parse(localStorage.getItem(CAND_KEY) || '[]'); return Array.isArray(v) ? v.map(String) : []; } catch { return []; } };
const writeCand = (v: string[]) => { try { localStorage.setItem(CAND_KEY, JSON.stringify(v)); } catch { /* 저장 못 해도 화면은 그대로 */ } };

export async function mount(ctx: Ctx): Promise<Layer> {
  // 이름표 자료는 지도를 만들기 전에 받기 시작(첫 화면은 <link rel=preload>로 이미 받는 중)
  const idxP = loadIdx();
  const { L, map } = await createMap(ctx.canvas);
  // 지도를 받는 사이 이미 다른 화면으로 옮겼으면 아무것도 그리지 않는다(아래 early는 이 뒤에야 붙어서 그 사이 떠난 것을 몰랐다: 메뉴 연타 → 이름표·판 두 벌)
  if (ctx.signal?.aborted) return { focus: () => {}, hover: () => {}, resize: () => {}, destroy: () => {} };
  const ac = new AbortController();
  const { signal } = ac;
  const wrap = map.getContainer();
  // 다 뜨기 전에 다른 화면으로 옮기면(이름표 자료를 받는 중) 지도가 아직 이 화면의 destroy를 모른다: 그때 칩 줄·갈림길·이름표가 다음 화면(임대·청약 등)에 남았다(2026-12-07).
  // 옮기는 순간 스스로 치우고, 남은 일(그리기·자리 맞추기)은 하지 않는다
  let ready = false;
  const gone = (): Layer => ({ focus: () => {}, hover: () => {}, resize: () => {}, destroy: () => {} }); // 이미 치웠으니 할 일 없음
  const early = () => { if (ready || signal.aborted) return; ac.abort(); ctl.remove(); card.remove(); layBox.remove(); wrap.classList.remove('ex-map', 'ex-on-map'); releaseMap(map); };
  document.addEventListener('dnkk:unmount', early, { once: true });
  signal.addEventListener('abort', () => document.removeEventListener('dnkk:unmount', early));
  wrap.classList.add('ex-map');
  map.setView([37.553, 126.95], 13, { animate: false });
  const lbl = L.layerGroup().addTo(map);
  let idx: { sgg: Sg[]; dong: Dg[] } | null = null;
  // 이름표 자료는 지도가 뜨기 전부터 받기 시작하고, 받는 동안 지도 위에 한 줄(2026-12-03 버그 26: 폰 첫 화면이 몇 초 동안 이름표 없는 지도였다)
  const ld = document.createElement('p'); ld.className = 'ex-load'; ld.setAttribute('role', 'status'); ld.textContent = '동네 이름표를 불러오는 중이에요';
  wrap.append(ld);
  void idxP.then((v) => { idx ??= v; ld.remove(); });
  signal.addEventListener('abort', () => ld.remove());
  let mode: Mode = (() => { try { return localStorage.getItem(MODE_KEY) === 'duo' ? 'duo' : 'solo'; } catch { return 'solo'; } })();
  let sel: Dg | null = null;
  const go = (href: string) => void import('../soft-nav.ts').then((m) => m.navigate(new URL(href, location.href)));
  // 이름표는 혼자·둘이 구분 없이 두드러진 점 두 개(2026-12-03 사용자 '혼자/둘이는 동네 찾기로' → 메인 '지도 하나 + 갈림길 하나').
  // 카드 문장은 동네 찾기에서 고른 보기(MODE_KEY, 처음은 혼자)를 따른다
  // 이름표도 고른 보기(혼자/둘이) 것 먼저: 섞어 쓰면 이름표엔 '소아과 3분'인데 혼자 카드엔 없었다(2026-12-03 버그 찾기 3번). 모자라면 다른 보기 것으로 채움(카드 문장과 같은 순서)
  const tags = (d: Dg) => { if (!d[7]) return []; const [, a, b] = d[7]; const [p, q] = mode === 'solo' ? [a, b] : [b, a]; return [...new Set([...p, ...q].filter(Boolean))].slice(0, new URLSearchParams(location.search).get('sian') === 'C' ? 1 : 2); };
  const shown = tags;

  // ── 조작판: 갈림길 + 생활 칩 ──
  const ctl = document.createElement('div');
  ctl.className = 'ex-ctl';
  // 메인 = 지도 하나 + 갈림길 하나(2026-12-03 사용자 ㄱㄱ, 시안 N-1~5). 묻지 않고, 첫 클릭에서 사는 사람('우리 동네 보기')과 이사할 사람('이사 갈 동네 찾기')이 갈린다.
  // 혼자/둘이·출퇴근·첫 계약 10걸음은 동네 찾기 안으로. 그 아래 생활 칩(말로 찾기 칸은 2026-12-03 사용자 결정으로 뺌, 찾기는 위 검색창 하나). 우리 동네가 있으면 맨 위 한 줄 + '이사 갈 동네 찾기'·'담은 동네 N곳'.
  // PC는 왼쪽 판에 카드·갈림길·찾기·칩 순서(.ex-row는 풀어서 순서만), 폰은 지도 위 한 줄(옆으로 넘김)
  // 임대·청약 한 줄(2026-12-07 사용자 "첫 화면에"): 접수 중·곧 접수 공고 수(빌드 날 기준, index.astro가 넘김). 없으면 줄도 없다
  const apl = (document.querySelector<HTMLElement>('#main .home-slot')?.dataset.apl ?? '').split(',').map(Number);
  const aplLine = apl.length === 2 && apl[0] + apl[1] > 0 ? `<a class="ex-apl" href="/apply/"><b>임대·청약 접수 중</b>${apl[0] ? `<span><i class="apl-dot r" aria-hidden="true"></i>임대 ${apl[0]}건</span>` : ''}${apl[1] ? `<span><i class="apl-dot a" aria-hidden="true"></i>청약 ${apl[1]}건</span>` : ''}<em aria-hidden="true">›</em></a>` : '';
  ctl.innerHTML = `<div class="ex-row"><a class="ex-mine-p" hidden></a>
    <div class="ex-fork" role="group" aria-label="어떤 걸 보러 왔어요"><button type="button" class="ex-fk is-p" data-ask-mine aria-expanded="false">${ico('home', 18)}<span><b>우리 동네 보기</b><small>내 동네 숫자와 소식</small></span></button><a class="ex-fk" href="/kok/">${ico('navigation', 18)}<span><b>이사 갈 동네 찾기</b><small>출퇴근·예산·중요한 것으로</small></span></a><a class="ex-fk" href="/my/" data-cand-go hidden>${ico('star', 18)}<span><b>담은 동네 <i data-cand-n></i>곳</b><small>나란히 비교해요</small></span></a></div></div>${aplLine}
    <div class="ex-mine" hidden></div>
    <div class="ex-ask" hidden><div class="ex-ask-h"><p id="ex-ask-t">사는 동네가 어디예요?</p><button type="button" class="ex-x" data-ask-x aria-label="닫기">✕</button></div>
      <form class="ex-ask-r" data-ask-f><input type="search" autocomplete="off" enterkeyhint="go" aria-labelledby="ex-ask-t" placeholder="동네 이름 · 예: 망원동" /><button type="button" class="ex-ask-loc" data-ask-loc>${ico('locate')}내 위치로</button></form>
      <div class="ex-ask-l" hidden></div><p class="ex-ask-n">이 기기에만 저장해요. 언제든 뺄 수 있어요.</p></div>
    <div class="ex-me-w"><a class="ex-me" hidden></a><button type="button" class="ex-me-pin" hidden>우리 동네로 두기</button></div>`;
  const card = document.createElement('div');
  card.className = 'ex-card'; card.hidden = true; card.setAttribute('aria-live', 'polite');
  // 폰 아래 판(2026-12-07 디자인 시안 2): 지도 위에 떠 있던 줄 넷(검색·갈림길·임대·청약·칩)을 둘로. 갈림길과 임대·청약 줄은 아래 메뉴 바로 위 판 하나로 내림
  const dock = document.createElement('div');
  dock.className = 'ex-dock';
  const SIAN = new URLSearchParams(location.search).get('sian') ?? ''; // 시안(2026-12-08, 고르기 전 배포 금지): B '한눈에' 빼기, C B + 이름표 사실 하나, 폰 아래 판 맨 위 한 줄
  if (SIAN) { const lead = document.createElement('p'); lead.className = 'ex-dock-lead'; lead.innerHTML = '<b>여기 살면 내 하루는 어떨까요</b><span>출근·막차·재계약 월세를 실제 숫자로 보여 줘요</span>'; dock.append(lead); }
  const row0 = ctl.querySelector<HTMLElement>('.ex-row')!, apl0 = ctl.querySelector<HTMLElement>('.ex-apl');
  for (const el of [ctl, card, dock]) { L.DomEvent.disableClickPropagation(el); L.DomEvent.disableScrollPropagation(el); }
  // '내 위치'를 누른 사람에게만 우리 동네 바로 가기 한 줄(2026-12-03 사용자 추천안: 이미 사는 사람이 다시 올 이유). 묻지 않고, 누르기 전엔 안 보임.
  // 동 가운데가 가장 가까운 동(경계 판정이 아니라서 '가까운 동네'라고 씀). 좌표는 저장·전송하지 않음
  const meLink = ctl.querySelector<HTMLAnchorElement>('.ex-me')!;
  const showMe = (lat: number, lng: number) => {
    const at = L.latLng(lat, lng);
    const d = idx?.dong.filter((x) => x[4]).reduce<Dg | null>((m, x) => (!m || at.distanceTo([x[0], x[1]]) < at.distanceTo([m[0], m[1]]) ? x : m), null);
    if (!d || at.distanceTo([d[0], d[1]]) > 3000) { meLink.hidden = true; return; }
    meLink.href = d[4]!; meLink.innerHTML = `<span>내 위치에서 가까운 동네</span><b>${esc(d[2])} 화면 보기 ›</b>`; meLink.hidden = false;
    // 우리 동네로 두기(2026-12-03): 이미 이 동이 우리 동네면 안 보임
    nearD = d; mePin.hidden = !d[6] || mine?.code === d[6];
  };
  const mePin = ctl.querySelector<HTMLButtonElement>('.ex-me-pin')!;
  let nearD: Dg | null = null;
  mePin.addEventListener('click', () => {
    const d = nearD; if (!d?.[6] || !d[4]) return;
    if (!setMyDong({ code: d[6], name: d[2], href: d[4] })) { toast('이 브라우저에서는 저장할 수 없어요. 사생활 보호 창이면 일반 창에서 해 주세요.'); return; }
    toast(`다음부터 첫 화면이 ${d[2]}에서 열려요.`);
    mine = getMyDong(); meLink.hidden = true; mePin.hidden = true; paintMine(); void draw();
  }, { signal });

  // ── 우리 동네(시안 3·5) ──
  let mine: MyDong | null = getMyDong();
  const mineBox = ctl.querySelector<HTMLElement>('.ex-mine')!, minePill = ctl.querySelector<HTMLAnchorElement>('.ex-mine-p')!;
  const mineD = () => (mine && idx ? idx.dong.find((d) => d[6] === mine!.code) ?? null : null);
  let pharmN: number | null = null;
  const paintMine = () => {
    const d = mineD();
    const cn = readCand().length, cg = row0.querySelector<HTMLAnchorElement>('[data-cand-go]')!;
    row0.querySelector<HTMLElement>('[data-ask-mine]')!.hidden = !!(mine && d);
    cg.hidden = !(mine && d) || !cn; cg.querySelector('[data-cand-n]')!.textContent = String(cn);
    if (!mine || !d) { mineBox.hidden = true; minePill.hidden = true; return; }
    askBox.hidden = true;
    const t = d[7]?.[0];
    // 약국 목록은 그 구 약국 화면의 이 동 칸으로(동 화면 '지금 여는 약국 보기'와 같은 곳)
    const ph = mine.href.replace(/^\/kok\/([^/]+)\/([^/]+)\/.*$/, '/pharmacy/$1/$2/') + `#${encodeURIComponent(d[2])}`;
    const bits = [
      pharmN == null ? '' : pharmN ? `<a href="${esc(ph)}">지금 여는 약국 <b>${pharmN}곳</b></a>` : '1km 안에 지금 여는 약국은 없어요',
      t?.st ? `${esc(t.st[0])}역까지 걸어서 <b>${t.st[1]}분</b>` : '',
    ].filter(Boolean);
    mineBox.hidden = false;
    mineBox.innerHTML = `<span class="ex-mine-i">${ico('home', 20)}</span><div class="ex-mine-t"><p>우리 동네<b>${esc(d[2])}</b></p>${bits.length ? `<p class="s">${bits.join(' · ')}</p>` : ''}</div>
      <div class="ex-mine-a"><a href="${esc(mine.href)}" data-mine-go>동네 화면 ›</a><button type="button" data-mine-off>빼기</button></div>`;
    minePill.hidden = false; minePill.href = mine.href; minePill.innerHTML = `${ico('home')}우리 동네 ${esc(d[2])} ›`;
  };
  mineBox.addEventListener('click', (e) => {
    const t = e.target as Element;
    if (t.closest('[data-mine-off]')) { const n = mine?.name ?? ''; setMyDong(null); mine = null; paintMine(); void draw(); toast(`${n}${josa(n, '을', '를')} 우리 동네에서 뺐어요. 다른 동 화면에서 '우리 동네로'를 누르면 바뀌어요.`); return; }
    const a = t.closest<HTMLAnchorElement>('a[data-mine-go]'); if (a) { e.preventDefault(); go(a.href); }
  }, { signal });
  minePill.addEventListener('click', (e) => { e.preventDefault(); go(minePill.href); }, { signal });
  /** 우리 동네 가운데에서 1km 안, 공개된 운영시간으로 지금 여는 약국 수(자료는 우리 동네를 둔 사람만, 지도를 다 그린 뒤 받는다) */
  const countPharm = async () => {
    const d = mineD(); if (!d) return;
    const rows = await fetch(dv('/geo/pharmacy.json')).then((r) => (r.ok ? (r.json() as Promise<[number, number, string, string, string, string, string, number][]>) : [])).catch(() => []);
    const at = L.latLng(d[0], d[1]), now = kstNow();
    pharmN = rows.filter((r) => at.distanceTo([r[0], r[1]]) <= 1000 && (r[7] === 1 || isOpenNow(hoursFromCol(r[6]), now) === true)).length;
    if (mineD() === d) paintMine();
  };
  wrap.addEventListener('kk:me', (e) => { const { lat, lng } = (e as CustomEvent<{ lat: number; lng: number }>).detail; showMe(lat, lng); }, { signal });
  const pc = () => matchMedia('(min-width: 1024px)').matches;
  // 칩 줄(설계도 3-3 '지도 위 칩 줄 한 모양'): PC는 지도 왼쪽 위, 폰은 지도 위 조작판(갈림길) 아래 한 줄. 아래 작은 글씨로 무엇의 숫자인지
  let lay: Lay = 'a';
  // 설계도 '칩 줄 한 모양'(kd-mseg): 흰 판 하나에 칩, 기준 글자는 같은 판 안 작게(따로 뜬 설명 상자 없음)
  document.querySelectorAll('.kd-mseg.ex-lay').forEach((e) => e.remove()); // 혹시 남은 옛 줄이 있으면 먼저 치운다(줄은 늘 하나)
  const layBox = document.createElement('div');
  layBox.className = 'leaflet-control mv-seg kd-mseg ex-lay'; layBox.setAttribute('role', 'group'); layBox.setAttribute('aria-label', '지도에 띄울 숫자'); layBox.dataset.l = '보기';
  // 합친 동네 지도 칩 줄 A(설계도 0-2, 2026-12-07): 처음엔 묶음 한 줄, 묶음을 누르면 같은 줄이 '‹ 묶음 · 층'으로 바뀜(두 줄 안 씀).
  // 장소 핀 층(약국 등)은 옛 주소로 가는 링크, 이름표 층은 이 자리에서 바뀌고 주소에 ?v= 로 남는다(새로고침·공유·뒤로 가기에서 그대로)
  const v0 = new URLSearchParams(location.search).get('v');
  if (v0 && LAYS.some((x) => x[0] === v0)) lay = v0 as Lay;
  let grp: string = groupOfLay(lay)?.k ?? 'see';
  const paintLay = () => {
    const g = MAP_GROUPS.find((x) => x.k === grp)!;
    const chip = (l: MapLayer) => (l.lay ? `<button type="button" data-lay="${l.lay}" aria-pressed="${l.lay === lay}">${l.label}</button>` : `<a href="${TOOL_ROOT[l.tool!]}" data-tool="${l.tool}">${l.label}</a>`);
    layBox.innerHTML = grp === 'see'
      ? MAP_GROUPS.filter((x) => x.layers.length && !(SIAN && x.k === 'see')).map((x) => { const one = x.layers.every((l) => l.tool); return one ? `<a href="${TOOL_ROOT[x.layers[0].tool!]}" data-tool="${x.layers[0].tool}">${groupIcon(x.k)}${x.label}</a>` : `<button type="button" data-grp="${x.k}" aria-pressed="${x.k === 'see'}">${groupIcon(x.k)}${x.label}</button>`; }).join('')
      : `<button type="button" class="kd-gback" data-grp="see" aria-label="묶음 다시 고르기"><span aria-hidden="true">‹</span></button><b class="kd-gname">${groupIcon(g.k)}${g.label}</b>${g.layers.map(chip).join('')}<span class="kd-mlegend">${LAYS.find((x) => x[0] === lay)![2]}</span>`;
    layBox.setAttribute('aria-label', grp === 'see' ? '지도에서 볼 것' : `${g.label}에서 볼 것`);
    const u = new URL(location.href); if (lay === 'a') u.searchParams.delete('v'); else u.searchParams.set('v', lay);
    if (u.href !== location.href) history.replaceState(history.state, '', u);
    void toolHrefs();
  };
  // 장소 층 링크는 지금 지도 가운데 지역 화면으로 바로(수도권 전체를 거쳐 0.9초 뒤 한 번 더 바뀌지 않게, area-href.ts)
  const toolHrefs = async () => {
    const as = [...layBox.querySelectorAll<HTMLAnchorElement>('a[data-tool]')]; if (!as.length) return;
    for (const a of as) { const h = await toolAreaHref(map, a.dataset.tool!); if (a.isConnected && a.getAttribute('href') !== h) a.setAttribute('href', h); }
  };
  const onToolMove = () => void toolHrefs();
  map.on('moveend', onToolMove); signal.addEventListener('abort', () => map.off('moveend', onToolMove));
  paintLay();
  L.DomEvent.disableClickPropagation(layBox); L.DomEvent.disableScrollPropagation(layBox);
  const evChip = funnel(); // 칩 줄을 써 본 횟수만(무엇을 골랐는지는 보내지 않음)
  layBox.addEventListener('click', (e) => {
    if ((e.target as Element).closest('button, a')) evChip('chip');
    const gb = (e.target as Element).closest<HTMLButtonElement>('[data-grp]');
    if (gb) { // 묶음 고르기: 그 묶음의 첫 이름표 층을 켠다. ‹ 는 '한눈에'로
      const g = MAP_GROUPS.find((x) => x.k === gb.dataset.grp)!; const was = lay;
      grp = g.k; lay = (g.layers.find((l) => l.lay)?.lay ?? 'a') as Lay; paintLay(); if (was !== lay) void draw();
      layBox.scrollLeft = 0; if (layBox.parentElement) layBox.parentElement.scrollLeft = 0; // 폰: 줄이 바뀌면 맨 앞(‹)부터 보이게
      (layBox.querySelector<HTMLElement>('[aria-pressed="true"]') ?? layBox.querySelector<HTMLElement>('button'))?.focus({ preventScroll: true }); // 줄이 바뀌어도 초점이 사라지지 않게
      return;
    }
    const b = (e.target as Element).closest<HTMLButtonElement>('[data-lay]'); if (!b || b.dataset.lay === lay) return; lay = b.dataset.lay as Lay; paintLay(); void draw();
    layBox.querySelector<HTMLElement>(`[data-lay="${lay}"]`)?.focus({ preventScroll: true });
  }, { signal });
  const place = () => {
    const slot = pc() ? document.querySelector<HTMLElement>('#main .home-slot') : null;
    const host = slot ?? wrap;
    if (ctl.parentElement !== host) host.append(ctl);
    if (card.parentElement !== host) host.append(card);
    const lh = slot ? wrap.querySelector<HTMLElement>('.leaflet-top.leaflet-left') ?? wrap : ctl; // PC 지도 왼쪽 위(다른 지도와 같은 자리), 폰은 갈림길 아래 한 줄
    if (layBox.parentElement !== lh) { if (slot) lh.prepend(layBox); else lh.append(layBox); }
    if (slot) { if (row0.parentElement !== ctl) { ctl.prepend(row0); if (apl0) row0.after(apl0); } dock.remove(); }
    else { if (row0.parentElement !== dock) { dock.append(row0); if (apl0) dock.append(apl0); } if (dock.parentElement !== wrap) wrap.append(dock); requestAnimationFrame(() => wrap.style.setProperty('--ex-dock', `${dock.offsetHeight + 12}px`)); }
    wrap.classList.toggle('ex-on-map', !slot);
  };
  place();

  const onCtl = (e: Event) => {
    const t = e.target as Element;
    if (t.closest('[data-ask-mine]')) { openAsk(true); return; }
    if (t.closest('[data-ask-x]')) { openAsk(false); return; }
    if (t.closest('[data-ask-loc]')) { askLoc(); return; }
    const pk = t.closest<HTMLElement>('[data-ask-pick]'); if (pk && idx) { const d = idx.dong.find((x) => x[6] === pk.dataset.askPick); if (d) pinGo(d); return; }
    const a = t.closest<HTMLAnchorElement>('.ex-fk[href]'); if (a && !(e as MouseEvent).metaKey && !(e as MouseEvent).ctrlKey) { e.preventDefault(); go(a.href); return; }
  };
  ctl.addEventListener('click', onCtl, { signal }); dock.addEventListener('click', onCtl, { signal });

  // 동 이름 찾기(2026-12-03 버그 6): '망원동'·'수원 중동'·'수원시 중동'·'팔달구 중동'·'중동'(같은 이름 여럿이면 고르게)
  const ns = (x: string) => x.replace(/\s/g, '');
  const findDongs = (text: string, loose = false): Dg[] => {
    const nm = ns(text); if (!nm || !idx) return [];
    const all = idx.dong;
    const exact = all.filter((d) => d[2] === nm || ns(`${d[5]}${d[2]}`) === nm);
    if (exact.length) return exact;
    if (!/[동리가로읍면]$/.test(nm) && nm.length >= 2) { const withDong = findDongs(`${nm}동`); if (withDong.length) return withDong; } // '수원 영통' → 영통동
    const pre = all.filter((d) => {
      if (!nm.endsWith(d[2]) || nm.length <= d[2].length) return false;
      const p = nm.slice(0, -d[2].length), full = ns(d[5]), short = d[5].split(/\s+/).map((t) => t.replace(/(특별시|광역시|시|군|구)$/, '')).join('');
      return full.includes(p) || short.includes(p) || short.includes(p.replace(/(시|군|구)$/, ''));
    });
    if (pre.length || !loose || nm.length < 2) return pre;
    return all.filter((d) => d[2].startsWith(nm) || ns(`${d[5]}${d[2]}`).includes(nm)).slice(0, 6);
  };
  const sugRow = (d: Dg, attr: string) => `<button type="button" ${attr}="${esc(d[6] ?? d[2])}"><b>${esc(d[2])}</b><small>${esc(d[5])}</small></button>`;

  // ── 우리 동네 보기(시안 N-2): 그 자리에서 '사는 동네가 어디예요?' → 동네 이름 또는 내 위치 → 우리 동네로 두고 그 동 화면(오늘 우리 동네)으로 ──
  const askBox = ctl.querySelector<HTMLElement>('.ex-ask')!, askIn = askBox.querySelector<HTMLInputElement>('input')!, askL = askBox.querySelector<HTMLElement>('.ex-ask-l')!;
  const openAsk = (on: boolean) => {
    askBox.hidden = !on; row0.querySelector('[data-ask-mine]')!.setAttribute('aria-expanded', String(on));
    ctl.classList.toggle('is-asking', on); dock.classList.toggle('is-asking', on);
    if (on) { askIn.value = ''; askL.hidden = true; askIn.focus(); } else row0.querySelector<HTMLElement>('[data-ask-mine]')!.focus();
    void draw();
  };
  const pinGo = (d: Dg) => {
    if (!d[6] || !d[4]) return;
    if (!setMyDong({ code: d[6], name: d[2], href: d[4] })) { toast('이 브라우저에서는 저장할 수 없어요. 사생활 보호 창이면 일반 창에서 해 주세요.'); return; }
    mine = getMyDong(); go(d[4]);
  };
  askBox.querySelector('form')!.addEventListener('submit', async (e) => {
    e.preventDefault();
    const nm = askIn.value.replace(/\s/g, ''); if (!nm) return;
    idx ??= await idxP;
    const list = findDongs(nm, true).filter((d) => d[4] && d[6]);
    if (list.length === 1) { pinGo(list[0]); return; }
    askL.hidden = false;
    askL.innerHTML = list.length ? `<p>어느 동네예요?</p>${list.map((d) => `<button type="button" data-ask-pick="${esc(d[6]!)}"><b>${esc(d[2])}</b><small>${esc(d[5])}</small></button>`).join('')}` : '<p>그 이름의 동네를 못 찾았어요. 서울·경기·인천 동 이름으로 써 주세요(예: 망원동).</p>';
  }, { signal });
  // 쓰는 동안 고를 수 있게(2026-12-03 사용성 ③: 추천이 안 떠 Enter를 눌러야 하는지 망설였다)
  askIn.addEventListener('input', async () => {
    const nm = askIn.value.trim();
    if (ns(nm).length < 2) { askL.hidden = true; askL.innerHTML = ''; return; }
    idx ??= await idxP;
    const list = findDongs(nm, true).filter((d) => d[4] && d[6]).slice(0, 6);
    askL.hidden = !list.length;
    askL.innerHTML = list.length ? `<p>눌러서 골라요</p>${list.map((d) => sugRow(d, 'data-ask-pick')).join('')}` : '';
  }, { signal });
  const askLoc = () => {
    if (!navigator.geolocation) { toast('이 브라우저는 위치를 쓸 수 없어요. 동네 이름으로 써 주세요.'); return; }
    const b = askBox.querySelector<HTMLButtonElement>('[data-ask-loc]')!; b.disabled = true;
    // 좌표는 이 브라우저 안에서 가장 가까운 동을 고르는 데만 쓰고 저장·전송하지 않는다
    navigator.geolocation.getCurrentPosition(async (pos) => {
      b.disabled = false; idx ??= await idxP;
      const at = L.latLng(pos.coords.latitude, pos.coords.longitude);
      const d = idx.dong.filter((x) => x[4] && x[6]).reduce<Dg | null>((m, x) => (!m || at.distanceTo([x[0], x[1]]) < at.distanceTo([m[0], m[1]]) ? x : m), null);
      if (!d || at.distanceTo([d[0], d[1]]) > 3000) { toast('가까운 수도권 동네를 못 찾았어요. 동네 이름으로 써 주세요.'); return; }
      askL.hidden = false;
      askL.innerHTML = `<p>여기가 맞아요?</p><button type="button" data-ask-pick="${esc(d[6]!)}"><b>${esc(d[2])}</b><small>${esc(d[5])} · 내 위치에서 가까운 동네</small></button>`;
    }, () => { b.disabled = false; toast('위치를 가져오지 못했어요. 동네 이름으로 써 주세요.'); }, { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 });
  };

  // ── 카드: 고른 동 한 문단 ──
  const paintCard = () => { paintCard0(); wrap.classList.toggle('ex-carding', !card.hidden); };
  const paintCard0 = () => {
    if (sel) {
      const d = sel, t = d[7], cand = readCand(), on = !!d[6] && cand.includes(d[6]);
      // 동 화면이 없는 동(거래가 적은 47곳, 2026-12-03 버그 16): 가장 가까운 동 화면으로 잇는다
      const nb = d[4] || !idx ? null : idx.dong.filter((x) => x[4]).reduce<Dg | null>((m, x) => (!m || Math.hypot(x[0] - d[0], x[1] - d[1]) < Math.hypot(m[0] - d[0], m[1] - d[1]) ? x : m), null);
      card.hidden = false;
      card.innerHTML = `<div class="ex-card-h"><h2>${esc(d[2])}<small>${esc(d[5])}</small></h2><button type="button" class="ex-x" data-close aria-label="닫기">✕</button></div>
        ${t ? `<p class="ex-card-p">${sentence(d[2], t[0], mode, tags(d))}</p>` : '<p class="ex-card-p">이 동은 수도권 다른 동과 견줘 눈에 띄는 숫자가 아직 없어요.</p>'}
        ${d[4] ? '' : `<p class="ex-card-src">전월세 거래가 적어 이 동만 정리한 화면은 아직 없어요.</p>`}
        ${t ? '<p class="ex-card-src">가까운 역·오르막·생활 가게·천변·인구 자료 가운데 수도권 다른 동과 견줘 눈에 띄는 숫자만 적었어요 · 걸어서 분은 어림</p>' : ''}
        <div class="ex-card-b">${d[4] ? `<a class="ex-btn is-p" href="${esc(d[4])}">이 동네 자세히</a>` : nb?.[4] ? `<a class="ex-btn is-p" href="${esc(nb[4])}">가까운 ${esc(nb[2])} 화면</a>` : ''}${d[6] ? `<button type="button" class="ex-btn" data-cand aria-pressed="${on}">${on ? '★ 담았어요' : '☆ 담기'}</button>` : ''}</div>`;
      return;
    }
    card.hidden = true; card.innerHTML = '';
  };
  card.addEventListener('click', (e) => {
    const t = e.target as Element;
    if (t.closest('[data-close]')) { sel = null; paintCard(); void draw(); keepSel(); return; }
    const pk = t.closest<HTMLElement>('[data-pick]'); if (pk && idx) { const d = idx.dong.find((x) => (x[6] ?? x[2]) === pk.dataset.pick); if (d) pick(d, true); return; }
    if (t.closest('[data-cand]') && sel?.[6]) {
      const c = sel[6]; let v = readCand();
      if (v.includes(c)) v = v.filter((x) => x !== c);
      else { if (v.length >= CAND_MAX) { toast(`담은 동네는 ${CAND_MAX}곳까지예요. 담은 곳에서 한 곳을 빼고 담아 주세요.`); return; } v = [...v, c]; }
      writeCand(v); paintCard();
    }
    const a = t.closest<HTMLAnchorElement>('a.ex-btn'); if (a) { e.preventDefault(); go(a.href); }
  }, { signal });
  const keepSel = () => void import('./shell.ts').then((m) => m.noteBackView({ sel: sel ? (sel[6] ?? sel[2]) : null }));
  // 뒤로 가기로 돌아오면 열어 두었던 동 카드를 다시 연다(shell.ts)
  const reselect = async (e: Event) => { const k = (e as CustomEvent<string>).detail; idx ??= await loadIdx(); const d = idx?.dong.find((x) => (x[6] ?? x[2]) === k); if (d && d[7]) { sel = d; paintCard(); void draw(); } };
  document.addEventListener('map:reselect', (e) => void reselect(e), { signal: ac.signal });
  const pick = (d: Dg, fly: boolean) => {
    sel = d; paintCard(); void draw(); keepSel();
    if (fly) map.flyTo([d[0], d[1]], Math.max(map.getZoom(), 14), { animate: !reduced() });
    else if (!pc()) map.panTo([d[0], d[1]], { animate: !reduced() });
  };

  // 위 검색창에서 동·역을 고르면(2026-12-03 사용자 '장소 찾기'): 화면을 옮기지 않고 지도를 그 자리로, 동 카드를 연다.
  // 역이면 역 자리로 확대하고 역에서 가장 가까운 동 카드(주변 동 이름표도 같이 보임)
  type Foc = { ll: [number, number]; name: string; st: boolean };
  const W2 = window as unknown as { kkFocus?: (f: Foc) => void };
  const focus = async (f: Foc) => {
    idx ??= await idxP;
    const at = L.latLng(f.ll[0], f.ll[1]);
    const pool = f.st ? idx.dong.filter((x) => x[4]) : idx.dong.filter((x) => x[2] === f.name);
    const d = pool.reduce<Dg | null>((m, x) => (!m || at.distanceTo([x[0], x[1]]) < at.distanceTo([m[0], m[1]]) ? x : m), null);
    if (!d) { map.flyTo(at, 15, { animate: !reduced() }); return; }
    sel = d; paintCard(); keepSel();
    // 폰은 아래 카드가 지도 절반을 가리므로, 찾은 자리를 카드 위 보이는 칸 가운데에 둔다(주변 동 이름표가 들어갈 자리)
    const tgt = L.latLng(f.st ? at : L.latLng(d[0], d[1])), z = 15;
    const ch = !pc() && card.parentElement === wrap && !card.hidden ? card.getBoundingClientRect().height : 0;
    const c = ch ? map.unproject(map.project(tgt, z).add([0, ch / 2]), z) : tgt;
    map.flyTo(c, z, { animate: !reduced() });
  };
  W2.kkFocus = focus; signal.addEventListener('abort', () => { if (W2.kkFocus === focus) delete W2.kkFocus; });
  // 멀리서 지도를 누르면 그 자리를 동 단계로(이름표 대신 바탕 지도 이름을 보고 누른다)
  const farTap = (e: Leaflet.LeafletMouseEvent) => { if (map.getZoom() < Z_DONG) map.flyTo(e.latlng, Z_DONG + 1, { animate: !reduced() }); };
  map.on('click', farTap); signal.addEventListener('abort', () => map.off('click', farTap));

  // ── 이름표 ──
  const label = (name: string, line: string | null, ll: [number, number], cls: string, aria: string, onClick: () => void) => {
    const m = L.marker(ll, { keyboard: true, title: '', icon: L.divIcon({ className: 'mv-lbl-wrap ex-wrap', iconSize: [0, 0], html: `<span class="ex-lbl ${cls}"><b>${esc(name)}</b>${line ? `<s>${esc(line)}</s>` : ''}</span>` }) });
    m.on('click', onClick); m.addTo(lbl);
    const el = m.getElement(); el?.setAttribute('role', 'button'); el?.setAttribute('aria-label', aria);
    return el?.querySelector<HTMLElement>('.ex-lbl') ?? null;
  };
  // PC 판 '지금 지도에 보이는 동네'(2026-12-07 디자인 시안 3): 판 아래 빈자리에 지도 이름표와 같은 줄. 지도를 옮기면 같이 바뀜(원칙 4), 누르면 그 동 카드
  const list = document.createElement('div');
  list.className = 'ex-list';
  list.addEventListener('click', (e) => { const b = (e.target as Element).closest<HTMLButtonElement>('[data-ex-d]'); const d = b && idx?.dong.find((x) => (x[6] ?? x[2]) === b.dataset.exD); if (d) pick(d, false); }, { signal });
  const paintList = (rows: { d: Dg; line: string }[]) => {
    const slot = pc() ? document.querySelector<HTMLElement>('#main .home-slot') : null;
    if (!slot || !rows.length) { list.remove(); return; }
    if (list.parentElement !== slot) slot.after(list);
    list.innerHTML = `<h2>지금 지도에 보이는 동네</h2><p>지도를 옮기면 이 목록도 바뀌어요</p><ul>${rows.slice(0, 8).map(({ d, line }) => `<li><button type="button" data-ex-d="${esc(d[6] ?? d[2])}"${d === sel ? ' aria-current="true"' : ''}><b>${esc(d[2])}</b><span>${esc(line)}</span><i aria-hidden="true">›</i></button></li>`).join('')}</ul>`;
  };
  let seq = 0;
  const draw = async () => {
    const my = ++seq;
    idx ??= await idxP;
    if (my !== seq) return;
    lbl.clearLayers();
    const z = map.getZoom(), v = map.getBounds().pad(0.1), size = map.getSize();
    const cr = wrap.getBoundingClientRect();
    const items: { el: HTMLElement; x: number; y: number; w: number; h: number; ll: [number, number] }[] = [];
    // 지도 위에 놓인 조작판·카드 자리는 비워 둔다(폰)
    let top = 2, bottom = size.y;
    for (const el of [ctl, card, layBox, dock]) if (wrap.contains(el) && !el.hidden && (el === layBox || el.parentElement === wrap)) { const r = el.getBoundingClientRect(); if (!r.width) continue; if (r.top - cr.top < size.y / 2) top = Math.max(top, r.bottom - cr.top + 4); else bottom = Math.min(bottom, r.top - cr.top - 4); }
    const gap = z < Z_DONG ? 10 : 8;
    // 이름표를 다 붙인 뒤 한 번에 잰다(2026-12-03 확대 속도 점검: 하나 붙이고 재기를 되풀이해 줌 13에서 한 프레임 234ms, 느린 폰 412ms)
    const todo: [HTMLElement, [number, number]][] = [];
    const rows: { d: Dg; line: string }[] = [];
    const push = (el: HTMLElement | null, ll: [number, number]) => { if (el) todo.push([el, ll]); };
    const measure = (el: HTMLElement, ll: [number, number], w: number, h: number) => { const p = map.latLngToContainerPoint(ll); if (p.x - w / 2 < 2 || p.x + w / 2 > size.x - 2 || p.y - h < top || p.y > bottom) { (el.parentElement ?? el).style.visibility = 'hidden'; return; } items.push({ el: el.parentElement ?? el, x: p.x, y: p.y - h / 2, w: w + gap * 2, h: h + gap * 2, ll }); };
    if (z < Z_DONG) {
      // 멀리서는 우리 이름표를 두지 않는다(2026-12-04 사용자 '여기 두 개 핀은 의도인가': 바탕 지도의 시·군·구 이름과 똑같은 이름이 두 번 보였다).
      // 이름만 되풀이하는 이름표는 두지 않기(설계도 3-11). 지도를 누르면 그 자리 동 단계로 확대(아래 farTap)
    } else {
      // 고른 동 → 두드러진 점이 있는 동(더 드문 것 먼저는 서버 순서 대신 가운데 가까운 순) → 이름만
      const mid = size.divideBy(2);
      const list = idx!.dong.filter((d) => v.contains([d[0], d[1]])).map((d) => {
        const on = lay === 'a' ? tags(d).length > 0 : !!layLine(d[8], lay);
        return { d, on, k: (d === sel || (mine && d[6] === mine.code) ? -1e9 : 0) + (on ? 0 : 1e6) + map.latLngToContainerPoint([d[0], d[1]]).distanceTo(mid) };
      }).sort((a, b) => a.k - b.k);
      for (const { d, on } of list) {
        // 눈에 띄는 값이 없는 동(2026-12-03 개선 21, 사용자 A안): 작은 흰 글자 대신 회색 잎. 둘째 줄은 걸어서 가는 천·공원 이름(없으면 이름만)
        const tg = on ? (lay === 'a' ? shown(d) : [layLine(d[8], lay)!]) : [];
        const line = tg.length ? tg.join(' · ') : on || lay !== 'a' ? null : d[3] ?? layLine(d[8], 'st'); // 공원·천이 없으면 '역 N분'(2026-12-07 디자인 시안 3: 실제 지도에서 빈 동이 많았다) // 칩 층에선 회색 공원 이름표를 끈다(한 번에 한 층)
        if (!on && !line && d !== sel && !(mine?.code != null && d[6] === mine.code)) continue; // 이름만 되풀이(바탕 지도 동 이름과 겹침)는 두지 않기(2026-12-04, 설계도 3-11)
        if (on && line) rows.push({ d, line });
        push(label(d[2], line, [d[0], d[1]], d === sel || (!sel && mine?.code != null && d[6] === mine.code) ? 'is-sel' : on ? '' : line ? 'is-soft is-pill' : 'is-soft is-one', `${d[2]}${line ? `, ${line}` : ''}. 눌러서 동네 풀어 보기`, () => { if (d[7]) pick(d, false); else if (d[4]) go(d[4]); else map.flyTo([d[0], d[1]], Math.max(map.getZoom(), 14), { animate: !reduced() }); }), [d[0], d[1]]);
      }
    }
    const sz = todo.map(([el]) => [el.offsetWidth, el.offsetHeight] as const); // 읽기만 한꺼번에(레이아웃 한 번), 숨기기(쓰기)는 그 뒤에
    todo.forEach(([el, ll], i) => measure(el, ll, sz[i][0], sz[i][1]));
    placeLabels(items);
    // 자리가 없어 숨은 두드러진 동은 작은 흰 알약 한 줄(이름 + 첫 사실)로 한 번 더 놓아 본다(2026-12-07 디자인 시안 3: 실제 지도에서 이름표가 겹쳐 대부분 숨고 지도가 비었다)
    const soft = (it: (typeof items)[number]) => !!it.el.querySelector('.ex-lbl.is-soft');
    const full = items.filter((it) => !soft(it)), late = full.filter((it) => it.el.style.visibility === 'hidden' && !it.el.querySelector('.is-sel'));
    if (late.length) {
      for (const it of late) { const lb = it.el.querySelector<HTMLElement>('.ex-lbl')!; lb.classList.add('is-soft', 'is-pill'); const sEl = lb.querySelector('s'); if (sEl) sEl.textContent = (sEl.textContent ?? '').split(' · ')[0]; }
      const wh = late.map((it) => { const lb = it.el.querySelector<HTMLElement>('.ex-lbl')!; return [lb.offsetWidth, lb.offsetHeight] as const; });
      late.forEach((it, i) => { const p = map.latLngToContainerPoint(it.ll); it.w = wh[i][0] + 8; it.h = wh[i][1] + 6; it.y = p.y - wh[i][1] / 2; });
      placeLabels([...full.filter((it) => !late.includes(it)), ...late, ...items.filter(soft).filter((it) => !late.includes(it))]);
    }
    paintList(rows);
  };
  map.on('moveend', () => void draw()); // 확대가 끝나면 zoomend·moveend가 둘 다 와서 두 번 그리던 것(2026-12-03 점검) → moveend만
  // 우리 동네가 있으면 그 동에서 연다(목록을 먼저 받아 자리를 안다)
  if (mine) { idx = await loadIdx(); if (signal.aborted) return gone(); const d = mineD(); if (d) map.setView([d[0], d[1]], 14, { animate: false }); else { mine = null; } }
  await draw();
  if (signal.aborted) return gone();
  ready = true;
  paintMine();
  if (mine) { const run = () => void countPharm(); if ('requestIdleCallback' in window) requestIdleCallback(run, { timeout: 3000 }); else setTimeout(run, 800); }

  let me: ReturnType<typeof L.marker> | null = null;
  return {
    focus(_f: Focus) {},
    hover() {},
    resize() { place(); map.invalidateSize(); void draw(); },
    me(pt) { showMe(pt.lat, pt.lng); me?.remove(); me = L.marker([pt.lat, pt.lng], { icon: meIcon(L), keyboard: false, interactive: false, zIndexOffset: 4000 }).addTo(map); map.flyTo([pt.lat, pt.lng], 14, { animate: !reduced() }); },
    destroy() { ac.abort(); ctl.remove(); card.remove(); dock.remove(); list.remove(); wrap.style.removeProperty('--ex-dock'); layBox.remove(); /* 칩 줄도 뗀다: PC에선 지도 왼쪽 위(지도는 화면끼리 같이 씀)에 있어 안 떼면 다른 화면에 남고, 돌아올 때마다 한 줄씩 쌓였다(2026-12-07 사용자 캡처) */ wrap.classList.remove('ex-map', 'ex-on-map'); releaseMap(map); },
  };
}
