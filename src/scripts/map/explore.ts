// 첫 화면 지도(2026-12-02 사용자 "그냥 보여 주기가 아니라 가공해서 제공" → A안 '혼자 살 집 / 둘이 살 집').
// - 들어오자마자 동마다 두드러진 점 2개가 이름표로 떠 있다(묻지 않음, 처음은 '혼자 살 집' 보기). 칩 하나로 '둘이 살 집' 보기로 바뀐다.
//   두드러진 점 = 여러 공공자료를 묶어 수도권 동 가운데 값보다 나은 것만(src/lib/home-traits.ts). 나쁜 점·점수·순위 없음.
// - 이름표를 누르면 그 동네를 한 문단으로 풀어 쓴 카드 + '이 동네 자세히'(동네 찾기 동 화면)·'담기'.
// - 말로 찾기: "역 가깝고 평지인 동네"처럼 쓰면 낱말을 조건으로 알아듣고(규칙, 서버 전송 없음) 맞는 동만 진하게.
// - 조작판(.ex-ctl)과 카드(.ex-card)는 PC는 왼쪽 판(#main .home-slot), 폰은 지도 위에 놓는다(같은 요소를 옮김).
// - 전월세 값은 띄우지 않는다(상시 원칙: 전월세 값은 전월세 메뉴에서만).
import type { Ctx, Layer, Focus } from './shell.ts';
import { createMap, releaseMap, esc, placeLabels, meIcon, reduced } from './base.ts';
import { netFail, toast } from '../ui/toast.ts';
import { dv } from '../dv.ts';
import type { HomeT, Trait } from '../../lib/home-traits.ts';
import { getMyDong, setMyDong, type MyDong } from '../my-dong.ts';
import { ICONS } from '../../lib/icons.ts';
import { isOpenNow, hoursFromCol } from '../open-now.ts';
import { kstNow } from '../../../scripts/lib/hours.ts';

type Sg = [number, number, string, string | null];
type Dg = [number, number, string, string | null, string | null, string, string | null, HomeT | null];
type Mode = 'solo' | 'duo';
const Z_DONG = 12;
const MODE_KEY = 'dnkk:home:mode:v1', CAND_KEY = 'dnkk:kok:cand:v1', CAND_MAX = 3;
const AGE = { young: 26.4, kids: 5.7 }; // 수도권 사람 전체 비율(life.ts AGE_ALL, 2026-11). 문장 비교에만

const josa = (w: string, a: string, b: string) => { const c = w.charCodeAt(w.length - 1) - 0xac00; return c >= 0 && c <= 11171 && c % 28 ? a : b; };

/** 동 한 문단: 두드러진 점만 사람 말로(판정 없음). 고른 무리에 맞는 사실이 없으면 다른 무리 사실로라도 채워 빈 문장을 만들지 않는다 */
export function sentence(name: string, t: Trait, mode: Mode): string {
  const b = (x: string | number) => `<b>${esc(String(x))}</b>`;
  const st = t.st ? `${esc(t.st[0])}역까지 ${t.st[2] ? `${b('오르막 없이')} ` : ''}걸어서 ${b(`${t.st[1]}분`)}쯤이에요.` : '';
  const gr = t.gr ? `${esc(t.gr[0])}까지 ${mode === 'duo' ? '유모차로' : '걸어서'} ${t.gr[1]}분이에요.` : '';
  const list = (xs: (string | 0 | undefined | false)[]) => xs.filter(Boolean) as string[];
  const soloShops = list([t.la && `코인빨래방 ${b(`${t.la}분`)}`, t.gy && `헬스장 ${t.gy}분`]);
  const duoShops = list([t.ma && `마트 ${b(`${t.ma}분`)}`, t.pe && `소아과 ${b(`${t.pe}분`)}`]);
  const yo = t.yo ? `주민 가운데 20~30대가 ${b(`${Math.round(t.yo)}%`)}예요(수도권 ${AGE.young}%).` : '';
  const ki = t.ki ? `주민 가운데 10살 아래 아이가 ${b(`${t.ki}%`)}예요(수도권 ${AGE.kids}%).` : '';
  const shops = (xs: string[]) => (xs.length ? `${xs.join(', ')} 거리예요.` : '');
  let out = mode === 'solo' ? list([st, shops(soloShops), yo, gr]) : list([shops(duoShops), gr, st, ki]);
  if (!out.length) out = list(mode === 'solo' ? [shops(duoShops), ki] : [shops(soloShops), yo]);
  if (!out.length) return `${esc(name)}${josa(name, '은', '는')} 아직 견줄 자료가 적어요. '이 동네 자세히'에서 다른 숫자를 볼 수 있어요.`;
  out[0] = `${esc(name)}${josa(name, '은', '는')} ${out[0]}`;
  return out.join(' ');
}

/** 말로 찾기: 낱말 → 조건(규칙). 알아들은 말과 맞는지 보는 함수 */
/** 맞으면 이름표에 쓸 말(그 조건의 사실), 안 맞으면 null */
const WORDS: { re: RegExp; label: string; tag: (t: Trait) => string | null }[] = [
  { re: /역|지하철|전철/, label: '역 가까움', tag: (t) => (t.st && t.st[1] <= 10 ? `역 ${t.st[2] ? '평지 ' : ''}${t.st[1]}분` : null) },
  { re: /평지|평평|언덕\s*없|오르막\s*없|안\s*가파/, label: '역까지 평지', tag: (t) => (t.st?.[2] ? `역 평지 ${t.st[1]}분` : null) }, // 분 없이 '역까지 평지'는 멀어도 가까워 보였다(버그 찾기 18번)
  { re: /빨래|세탁/, label: '빨래방', tag: (t) => (t.la ? `빨래방 ${t.la}분` : null) },
  { re: /또래|젊|20대|30대|이십|삼십|청년/, label: '20·30대 많음', tag: (t) => (t.yo ? `20·30대 ${Math.round(t.yo)}%` : null) },
  { re: /천변|하천|강|공원|산책|러닝|달리|숲|초록/, label: '천변·공원', tag: (t) => { if (!t.gr) return null; const n = t.gr[0], c = n.replace(/\s+/g, '').replace(/근린공원$/, '공원'); return `${/(천|강)$/.test(n) && n.length > 7 ? '천변' : c.length <= 8 ? c : '가까운 공원'} ${t.gr[1]}분`; } },
  { re: /헬스|운동|짐|gym/i, label: '헬스장', tag: (t) => (t.gy ? `헬스장 ${t.gy}분` : null) },
  { re: /소아과|병원|아기|아이|육아|어린/, label: '소아과·아이', tag: (t) => (t.pe ? `소아과 ${t.pe}분` : t.ki ? `아이 ${Math.round(t.ki)}%` : null) },
  { re: /마트|장\s*보|장보/, label: '마트', tag: (t) => (t.ma ? `마트 ${t.ma}분` : null) },
];
function parse(q: string): { mode: Mode | null; conds: typeof WORDS } {
  const mode = /둘이|신혼|부부|커플|아이|육아/.test(q) ? 'duo' : /혼자|원룸|1인|자취/.test(q) ? 'solo' : null;
  return { mode, conds: WORDS.filter((w) => w.re.test(q)) };
}

const loadIdx = (): Promise<{ sgg: Sg[]; dong: Dg[] }> => fetch(dv('/geo/explore.json')).then((r) => (r.ok ? r.json() : { sgg: [], dong: [] })).catch(() => { netFail(); return { sgg: [], dong: [] }; });
const ico = (n: keyof typeof ICONS, s = 16) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n]}</svg>`;
/** 할 일 칩: [주소, 아이콘, PC 글, 폰 글] */
const DO: [string, keyof typeof ICONS, string, string][] = [
  ['/pharmacy/', 'pill', '지금 여는 약국', '지금 여는 약국'],
  ['/rent/', 'building', '실제 전월세 값', '전월세 값'],
  ['/parking/', 'square-parking', '공영주차장', '주차장'],
];
const readCand = (): string[] => { try { const v = JSON.parse(localStorage.getItem(CAND_KEY) || '[]'); return Array.isArray(v) ? v.map(String) : []; } catch { return []; } };
const writeCand = (v: string[]) => { try { localStorage.setItem(CAND_KEY, JSON.stringify(v)); } catch { /* 저장 못 해도 화면은 그대로 */ } };

export async function mount(ctx: Ctx): Promise<Layer> {
  const { L, map } = await createMap(ctx.canvas);
  const ac = new AbortController();
  const { signal } = ac;
  const wrap = map.getContainer();
  wrap.classList.add('ex-map');
  map.setView([37.553, 126.95], 13, { animate: false });
  const lbl = L.layerGroup().addTo(map);
  let idx: { sgg: Sg[]; dong: Dg[] } | null = null;
  // 이름표 자료는 지도가 뜨기 전부터 받기 시작하고, 받는 동안 지도 위에 한 줄(2026-12-03 버그 26: 폰 첫 화면이 몇 초 동안 이름표 없는 지도였다)
  const idxP = loadIdx();
  const ld = document.createElement('p'); ld.className = 'ex-load'; ld.setAttribute('role', 'status'); ld.textContent = '동네 이름표를 불러오는 중이에요';
  wrap.append(ld);
  void idxP.then((v) => { idx ??= v; ld.remove(); });
  signal.addEventListener('abort', () => ld.remove());
  let mode: Mode = (() => { try { return localStorage.getItem(MODE_KEY) === 'duo' ? 'duo' : 'solo'; } catch { return 'solo'; } })();
  let sel: Dg | null = null;
  let query: { text: string; conds: typeof WORDS } | null = null;
  const go = (href: string) => void import('../soft-nav.ts').then((m) => m.navigate(new URL(href, location.href)));
  // 이름표는 혼자·둘이 구분 없이 두드러진 점 두 개(2026-12-03 사용자 '혼자/둘이는 동네 찾기로' → 메인 '지도 하나 + 갈림길 하나').
  // 카드 문장은 동네 찾기에서 고른 보기(MODE_KEY, 처음은 혼자)를 따른다
  // 이름표도 고른 보기(혼자/둘이) 것 먼저: 섞어 쓰면 이름표엔 '소아과 3분'인데 혼자 카드엔 없었다(2026-12-03 버그 찾기 3번). 모자라면 다른 보기 것으로 채움(카드 문장과 같은 순서)
  const tags = (d: Dg) => { if (!d[7]) return []; const [, a, b] = d[7]; const [p, q] = mode === 'solo' ? [a, b] : [b, a]; return [...new Set([...p, ...q].filter(Boolean))].slice(0, 2); };
  const match = (d: Dg) => !!d[7] && !!query?.conds.length && query.conds.every((c) => c.tag(d[7]![0]) != null);
  /** 말로 찾기 중이면 맞은 조건의 사실을, 아니면 보기(혼자·둘이)의 두드러진 점 */
  const shown = (d: Dg) => (query?.conds.length && d[7] ? [...new Set(query.conds.map((c) => c.tag(d[7]![0])!))].slice(0, 2) : tags(d));

  // ── 조작판: 보기 전환 칩 + 말로 찾기 ──
  const ctl = document.createElement('div');
  ctl.className = 'ex-ctl';
  // 메인 = 지도 하나 + 갈림길 하나(2026-12-03 사용자 ㄱㄱ, 시안 N-1~5). 묻지 않고, 첫 클릭에서 사는 사람('우리 동네 보기')과 이사할 사람('이사 갈 동네 찾기')이 갈린다.
  // 혼자/둘이·출퇴근·첫 계약 10걸음은 동네 찾기 안으로. 그 아래 말로 찾기 칸과 생활 칩. 우리 동네가 있으면 맨 위 한 줄 + '이사 갈 동네 찾기'·'담은 동네 N곳'.
  // PC는 왼쪽 판에 카드·갈림길·찾기·칩 순서(.ex-row는 풀어서 순서만), 폰은 지도 위 한 줄(옆으로 넘김)
  ctl.innerHTML = `<div class="ex-row"><a class="ex-mine-p" hidden></a>
    <div class="ex-fork" role="group" aria-label="어떤 걸 보러 왔어요"><button type="button" class="ex-fk is-p" data-ask-mine aria-expanded="false">${ico('home', 18)}<span><b>우리 동네 보기</b><small>사는 동네의 오늘</small></span></button><a class="ex-fk" href="/kok/">${ico('navigation', 18)}<span><b>이사 갈 동네 찾기</b><small>출퇴근·예산·혼자/둘이로</small></span></a><a class="ex-fk" href="/my/" data-cand-go hidden>${ico('star', 18)}<span><b>담은 동네 <i data-cand-n></i>곳</b><small>나란히 비교해요</small></span></a></div>
    <nav class="ex-do" aria-label="여기서 볼 수 있는 것">${DO.map(([h, i, t, m]) => `<a href="${h}">${ico(i)}<span class="pc">${t}</span><span class="m">${m}</span></a>`).join('')}</nav></div>
    <div class="ex-mine" hidden></div>
    <div class="ex-ask" hidden><div class="ex-ask-h"><p id="ex-ask-t">사는 동네가 어디예요?</p><button type="button" class="ex-x" data-ask-x aria-label="닫기">✕</button></div>
      <form class="ex-ask-r" data-ask-f><input type="search" autocomplete="off" enterkeyhint="go" aria-labelledby="ex-ask-t" placeholder="동네 이름 · 예: 망원동" /><button type="button" class="ex-ask-loc" data-ask-loc>${ico('locate')}내 위치로</button></form>
      <div class="ex-ask-l" hidden></div><p class="ex-ask-n">이 기기에만 저장해요. 언제든 뺄 수 있어요.</p></div>
    <form class="ex-q" role="search"><label class="ex-in"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><span class="sr-only">말로 찾기</span><input type="search" autocomplete="off" enterkeyhint="search" placeholder="말로 찾기 · 예: 역 가깝고 평지인 동네" /></label></form>
    <div class="ex-got" hidden></div>
    <div class="ex-me-w"><a class="ex-me" hidden></a><button type="button" class="ex-me-pin" hidden>우리 동네로 두기</button></div>`;
  const card = document.createElement('div');
  card.className = 'ex-card'; card.hidden = true; card.setAttribute('aria-live', 'polite');
  for (const el of [ctl, card]) { L.DomEvent.disableClickPropagation(el); L.DomEvent.disableScrollPropagation(el); }
  const input = ctl.querySelector<HTMLInputElement>('.ex-q input')!, got = ctl.querySelector<HTMLElement>('.ex-got')!;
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
    const cn = readCand().length, cg = ctl.querySelector<HTMLAnchorElement>('[data-cand-go]')!;
    ctl.querySelector<HTMLElement>('[data-ask-mine]')!.hidden = !!(mine && d);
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
  const place = () => {
    const slot = pc() ? document.querySelector<HTMLElement>('#main .home-slot') : null;
    const host = slot ?? wrap;
    if (ctl.parentElement !== host) host.append(ctl);
    if (card.parentElement !== host) host.append(card);
    wrap.classList.toggle('ex-on-map', !slot);
    input.placeholder = slot ? '말로 찾기 · 예: 역 가깝고 평지인 동네' : '말로 찾기';
  };
  place();

  ctl.addEventListener('click', (e) => {
    const t = e.target as Element;
    if (t.closest('[data-ask-mine]')) { openAsk(true); return; }
    if (t.closest('[data-ask-x]')) { openAsk(false); return; }
    if (t.closest('[data-ask-loc]')) { askLoc(); return; }
    const pk = t.closest<HTMLElement>('[data-ask-pick]'); if (pk && idx) { const d = idx.dong.find((x) => x[6] === pk.dataset.askPick); if (d) pinGo(d); return; }
    const a = t.closest<HTMLAnchorElement>('.ex-fk[href], .ex-do a'); if (a && !(e as MouseEvent).metaKey && !(e as MouseEvent).ctrlKey) { e.preventDefault(); go(a.href); return; }
    if ((e.target as Element).closest('[data-q-clear]')) { input.value = ''; query = null; paintGot(); paintCard(); void draw(); }
  }, { signal });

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
    askBox.hidden = !on; ctl.querySelector('[data-ask-mine]')!.setAttribute('aria-expanded', String(on));
    ctl.classList.toggle('is-asking', on);
    if (on) { askIn.value = ''; askL.hidden = true; askIn.focus(); } else ctl.querySelector<HTMLElement>('[data-ask-mine]')!.focus();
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

  // 알아듣지 못한 말: 갈 곳이 있으면 그리로(2026-12-03 버그 67 — 돈·대학·신혼은 다른 화면에서 받는다)
  const unknownMsg = (t: string) => {
    if (/\d|만원|만 원|억|월세|전세|보증금|예산/.test(t)) return '집값으로 찾으려면 <a href="/kok/">이사 갈 동네 찾기</a>에서 예산을 넣어 주세요.';
    if (/대학|[가-힣]대$|[가-힣]대\s|캠퍼스|학교/.test(t)) return '학교 가까운 동네는 <a href="/kok/to/#uni">대학가별 동네</a>에서 봐요.';
    if (/둘이|신혼|부부|커플/.test(t)) return '둘이 사는 눈으로 이름표를 바꿨어요. 역·평지·마트·소아과·천변 같은 말을 더하면 그런 동네만 보여요.';
    if (/혼자|원룸|1인|자취/.test(t)) return '혼자 사는 눈으로 이름표를 바꿨어요. 역·평지·빨래방·헬스장 같은 말을 더하면 그런 동네만 보여요.';
    return '아직 그 말은 몰라요. 동네 이름이나 역·평지·빨래방·천변·20대·마트·소아과 같은 말로 써 보세요.';
  };
  // ── 말로 찾기 ──
  const paintGot = () => {
    if (!query) { got.hidden = true; got.innerHTML = ''; return; }
    got.hidden = false;
    got.innerHTML = query.conds.length
      ? `<span class="ex-got-t">이렇게 알아들었어요</span>${query.conds.map((c) => `<span class="ex-chip">${esc(c.label)}</span>`).join('')}<button type="button" data-q-clear>지우기</button>`
      : `<span class="ex-got-t">${unknownMsg(query.text)}</span><button type="button" data-q-clear>지우기</button>`;
  };
  ctl.querySelector('form.ex-q')!.addEventListener('submit', (e) => {
    e.preventDefault(); input.blur();
    const text = input.value.trim(); if (!text) { query = null; paintGot(); paintCard(); void draw(); return; }
    // 동 이름이면 그 동네로
    const nm = text.replace(/\s/g, '');
    const found = findDongs(text);
    const hit = found.length === 1 ? found[0] : found.length ? undefined : (nm.length >= 2 ? idx?.dong.find((d) => d[2].startsWith(nm) && d[7]) : undefined);
    const p = parse(text);
    if (hit && !p.conds.length) { query = null; paintGot(); pick(hit, true); return; }
    if (found.length > 1 && !p.conds.length) { query = null; sel = null; paintGot(); got.hidden = false; got.innerHTML = `<span class="ex-got-t">어느 동네예요?</span>${found.slice(0, 6).map((d) => sugRow(d, 'data-sug')).join('')}`; return; }
    if (p.mode) { mode = p.mode; try { localStorage.setItem(MODE_KEY, mode); } catch { /* 그대로 */ } }
    query = { text, conds: p.conds }; sel = null; paintGot(); paintCard(); void draw();
  }, { signal });
  // 동 이름을 쓰는 동안 바로 고르기(2026-12-03 버그 6). 조건 말(역·평지…)이면 아무것도 안 띄운다
  input.addEventListener('input', async () => {
    const text = input.value.trim();
    if (ns(text).length < 2 || parse(text).conds.length) { if (!query) { got.hidden = true; got.innerHTML = ''; } return; }
    idx ??= await idxP;
    const list = findDongs(text, true).slice(0, 5);
    if (!list.length) { if (!query) { got.hidden = true; got.innerHTML = ''; } return; }
    got.hidden = false; got.innerHTML = `<span class="ex-got-t">동네</span>${list.map((d) => sugRow(d, 'data-sug')).join('')}`;
  }, { signal });
  got.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLElement>('[data-sug]'); if (!b || !idx) return;
    const d = idx.dong.find((x) => (x[6] ?? x[2]) === b.dataset.sug); if (!d) return;
    input.value = d[2]; query = null; got.hidden = true; got.innerHTML = ''; pick(d, true);
  }, { signal });
  // 폰은 검색창 하나(2026-12-02 사용자 시안 1·2 적용): 위 '찾기' 칸에 "역 가깝고 평지"처럼 쓰면 여기 말로 찾기로 넘긴다(SearchSheet가 kkAsk를 부른다)
  type Ask = { labels: (t: string) => string[]; run: (t: string) => void };
  const W = window as unknown as { kkAsk?: Ask };
  const ask: Ask = { labels: (t) => parse(t).conds.map((c) => c.label), run: (t) => { input.value = t; ctl.querySelector<HTMLFormElement>('form.ex-q')!.requestSubmit(); } };
  W.kkAsk = ask; signal.addEventListener('abort', () => { if (W.kkAsk === ask) delete W.kkAsk; });
  // 폰 첫 화면 위 찾기 칸 글자: 말로 찾기도 된다는 걸 보이게(나가면 원래대로)
  const hs = document.querySelector<HTMLElement>('.v-hsearch'); const hsT = hs && [...hs.childNodes].find((n) => n.nodeType === 3 && n.nodeValue?.trim());
  if (hsT && !pc()) { const was = hsT.nodeValue; hsT.nodeValue = '동네·주소, 또는 “역 가깝고 평지”'; signal.addEventListener('abort', () => { hsT.nodeValue = was; }); }

  // ── 카드: 고른 동 한 문단 / 말로 찾기 결과 ──
  const paintCard = () => { paintCard0(); wrap.classList.toggle('ex-carding', !card.hidden); };
  const paintCard0 = () => {
    if (sel) {
      const d = sel, t = d[7], cand = readCand(), on = !!d[6] && cand.includes(d[6]);
      // 동 화면이 없는 동(거래가 적은 47곳, 2026-12-03 버그 16): 가장 가까운 동 화면으로 잇는다
      const nb = d[4] || !idx ? null : idx.dong.filter((x) => x[4]).reduce<Dg | null>((m, x) => (!m || Math.hypot(x[0] - d[0], x[1] - d[1]) < Math.hypot(m[0] - d[0], m[1] - d[1]) ? x : m), null);
      card.hidden = false;
      card.innerHTML = `<div class="ex-card-h"><h2>${esc(d[2])}<small>${esc(d[5])}</small></h2><button type="button" class="ex-x" data-close aria-label="닫기">✕</button></div>
        ${t ? `<p class="ex-card-p">${sentence(d[2], t[0], mode)}</p>` : '<p class="ex-card-p">이 동은 수도권 다른 동과 견줘 눈에 띄는 숫자가 아직 없어요.</p>'}
        ${d[4] ? '' : `<p class="ex-card-src">전월세 거래가 적어 이 동만 정리한 화면은 아직 없어요.</p>`}
        ${t ? '<p class="ex-card-src">가까운 역·오르막·생활 가게·천변·인구 자료 가운데 수도권 다른 동과 견줘 눈에 띄는 숫자만 적었어요 · 걸어서 분은 어림</p>' : ''}
        <div class="ex-card-b">${d[4] ? `<a class="ex-btn is-p" href="${esc(d[4])}">이 동네 자세히</a>` : nb?.[4] ? `<a class="ex-btn is-p" href="${esc(nb[4])}">가까운 ${esc(nb[2])} 화면</a>` : ''}${d[6] ? `<button type="button" class="ex-btn" data-cand aria-pressed="${on}">${on ? '★ 담았어요' : '☆ 담기'}</button>` : ''}</div>`;
      return;
    }
    if (query?.conds.length && idx) {
      const v = map.getBounds(), c = map.getCenter();
      const list = idx.dong.filter((d) => match(d) && v.contains([d[0], d[1]])).sort((a, b) => c.distanceTo([a[0], a[1]]) - c.distanceTo([b[0], b[1]])).slice(0, 8);
      card.hidden = false;
      card.innerHTML = list.length
        ? `<p class="ex-card-t">지금 보이는 곳에서 맞는 동네 <small>지도 가운데에서 가까운 순</small></p><ul class="ex-res">${list.map((d) => `<li><button type="button" data-pick="${esc(d[6] ?? d[2])}"><span><b>${esc(d[2])}</b><small>${esc(d[5])}</small></span><s>${esc(shown(d).join(' · '))}</s></button></li>`).join('')}</ul>`
        : '<p class="ex-card-t">지금 보이는 곳엔 다 맞는 동네가 없어요. 지도를 옮기거나 조건을 줄여 보세요.</p>';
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
      else { if (v.length >= CAND_MAX) { toast(`담은 동네는 ${CAND_MAX}곳까지예요. 담은 곳에서 하나를 빼 주세요.`); return; } v = [...v, c]; }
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

  // ── 이름표 ──
  const label = (name: string, line: string | null, ll: [number, number], cls: string, aria: string, onClick: () => void) => {
    const m = L.marker(ll, { keyboard: true, title: '', icon: L.divIcon({ className: 'mv-lbl-wrap ex-wrap', iconSize: [0, 0], html: `<span class="ex-lbl ${cls}"><b>${esc(name)}</b>${line ? `<s>${esc(line)}</s>` : ''}</span>` }) });
    m.on('click', onClick); m.addTo(lbl);
    const el = m.getElement(); el?.setAttribute('role', 'button'); el?.setAttribute('aria-label', aria);
    return el?.querySelector<HTMLElement>('.ex-lbl') ?? null;
  };
  let seq = 0;
  const draw = async () => {
    const my = ++seq;
    idx ??= await idxP;
    if (my !== seq) return;
    lbl.clearLayers();
    const z = map.getZoom(), v = map.getBounds().pad(0.1), size = map.getSize();
    const cr = wrap.getBoundingClientRect();
    const items: { el: HTMLElement; x: number; y: number; w: number; h: number }[] = [];
    // 지도 위에 놓인 조작판·카드 자리는 비워 둔다(폰)
    let top = 2, bottom = size.y;
    for (const el of [ctl, card]) if (el.parentElement === wrap && !el.hidden) { const r = el.getBoundingClientRect(); if (!r.width) continue; if (r.top - cr.top < size.y / 2) top = Math.max(top, r.bottom - cr.top + 4); else bottom = Math.min(bottom, r.top - cr.top - 4); }
    const gap = z < Z_DONG ? 10 : 8;
    // 이름표를 다 붙인 뒤 한 번에 잰다(2026-12-03 확대 속도 점검: 하나 붙이고 재기를 되풀이해 줌 13에서 한 프레임 234ms, 느린 폰 412ms)
    const todo: [HTMLElement, [number, number]][] = [];
    const push = (el: HTMLElement | null, ll: [number, number]) => { if (el) todo.push([el, ll]); };
    const measure = (el: HTMLElement, ll: [number, number], w: number, h: number) => { const p = map.latLngToContainerPoint(ll); if (p.x - w / 2 < 2 || p.x + w / 2 > size.x - 2 || p.y - h < top || p.y > bottom) { (el.parentElement ?? el).style.visibility = 'hidden'; return; } items.push({ el: el.parentElement ?? el, x: p.x, y: p.y - h / 2, w: w + gap * 2, h: h + gap * 2 }); };
    if (z < Z_DONG) {
      // 멀리서는 시·군·구 이름만. 누르면 동 단계로 확대
      for (const s of idx!.sgg.filter((s) => v.contains([s[0], s[1]]))) push(label(s[2], null, [s[0], s[1]], 'is-plain', `${s[2]}. 눌러서 확대`, () => map.flyTo([s[0], s[1]], Z_DONG + 1, { animate: !reduced() })), [s[0], s[1]]);
    } else {
      // 고른 동 → 말로 찾기에 맞는 동 → 두드러진 점이 있는 동(더 드문 것 먼저는 서버 순서 대신 가운데 가까운 순) → 이름만
      const mid = size.divideBy(2);
      const list = idx!.dong.filter((d) => v.contains([d[0], d[1]])).map((d) => {
        const on = query?.conds.length ? match(d) : tags(d).length > 0;
        return { d, on, k: (d === sel || (mine && d[6] === mine.code) ? -1e9 : 0) + (on ? 0 : 1e6) + map.latLngToContainerPoint([d[0], d[1]]).distanceTo(mid) };
      }).sort((a, b) => a.k - b.k);
      for (const { d, on } of list) {
        const tg = on ? shown(d) : [];
        const line = tg.length ? tg.join(' · ') : null;
        push(label(d[2], line, [d[0], d[1]], d === sel || (!sel && mine?.code != null && d[6] === mine.code) ? 'is-sel' : on ? '' : 'is-plain', `${d[2]}${line ? `, ${line}` : ''}. 눌러서 동네 풀어 보기`, () => { if (d[7]) pick(d, false); else if (d[4]) go(d[4]); else map.flyTo([d[0], d[1]], Math.max(map.getZoom(), 14), { animate: !reduced() }); }), [d[0], d[1]]);
      }
    }
    const sz = todo.map(([el]) => [el.offsetWidth, el.offsetHeight] as const); // 읽기만 한꺼번에(레이아웃 한 번), 숨기기(쓰기)는 그 뒤에
    todo.forEach(([el, ll], i) => measure(el, ll, sz[i][0], sz[i][1]));
    placeLabels(items);
    if (query?.conds.length && !sel) paintCard();
  };
  map.on('moveend', () => void draw()); // 확대가 끝나면 zoomend·moveend가 둘 다 와서 두 번 그리던 것(2026-12-03 점검) → moveend만
  // 우리 동네가 있으면 그 동에서 연다(목록을 먼저 받아 자리를 안다)
  if (mine) { idx = await loadIdx(); const d = mineD(); if (d) map.setView([d[0], d[1]], 14, { animate: false }); else { mine = null; } }
  await draw();
  paintMine();
  if (mine) { const run = () => void countPharm(); if ('requestIdleCallback' in window) requestIdleCallback(run, { timeout: 3000 }); else setTimeout(run, 800); }

  let me: ReturnType<typeof L.marker> | null = null;
  return {
    focus(_f: Focus) {},
    hover() {},
    resize() { place(); map.invalidateSize(); void draw(); },
    me(pt) { showMe(pt.lat, pt.lng); me?.remove(); me = L.marker([pt.lat, pt.lng], { icon: meIcon(L), keyboard: false, interactive: false, zIndexOffset: 4000 }).addTo(map); map.flyTo([pt.lat, pt.lng], 14, { animate: !reduced() }); },
    destroy() { ac.abort(); ctl.remove(); card.remove(); wrap.classList.remove('ex-map', 'ex-on-map'); releaseMap(map); },
  };
}
