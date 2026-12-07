// 동네 구경 칸(DongNear.astro, 2026-12-03 사용자 '우리 동네 지도를 많이 발전시켜 보자', '다른 동네 구경도 같은 기능으로').
// 어느 동 화면에서나:
//  ① 내 월세와 견주기 — 넣은 값(집 종류·넓이·보증금·월세)은 이 기기 localStorage에만. 넣으면 /geo/myrent.json을 받아
//     지도 동 이름표를 '한 달 +5만'(그 동 같은 집 보통 한 달 값 − 내 한 달 값)으로 바꾼다(rent.ts 'map:myrent'). 판정 말 없음.
//  ② 걸어서 10분 원 — 동 가운데 기본. 우리 동네 화면에선 찍어 둔 집 자리(이 기기에만). '자리 옮기기'로 지도를 누른 곳으로.
//  ③ 산책길 — 가까운 천 물길 + 공원 경계 + 걸어서 N분.
//  ④ 옆 동 구경 — 가까운 동 바로 가기(내 월세를 넣었으면 차이 숫자도).
import { dv } from './dv.ts';
import { setTour, type TourPt } from './map/tour.ts';
import { isOpenNow, hoursFromCol, closesAt } from './open-now.ts';
import { kstNow } from '../../scripts/lib/hours.ts';
import { nearPark, type ParkRow } from '../../scripts/lib/parks.ts';
import { walkMin } from '../../scripts/lib/tour.ts';
import { toast } from './ui/toast.ts';
import { announce } from './copy.ts';
import { AREA_BAND_PY, decadePy, bigPy } from '../lib/pyeong.ts';
import { getMyDong, isMyDongPage } from './my-dong.ts';

type MrBand = [number | null, number, number | null];
type MrDong = ([MrBand[], number | null, number | null, number] | null)[];
type Walk10 = { c: [number, number]; ph: [number, number, string, string, number][]; cl: [number, number, string, string, number][]; mt: [number, number, string][]; pk: [string, number, number, number, number][] };
type MyRent = { t: 'v' | 'o' | 'a' | 'h'; b: number; dep: number; mon: number };
const KEY = 'dnkk:myrent:v1', SPOT = 'dnkk:homespot:v1', BUY = 'dnkk:mybuy:v1';
/** 매매로 넣은 내 집(2026-12-07 '매매전세도'): 종류·넓이 띠·매매가(만 원). 이 기기에만 */
type MyBuy = { t: 'v' | 'o' | 'a'; b: number; price: number };
const KN = { w: '월세', j: '전세', s: '매매' } as const;
const TI = { v: 0, o: 1, a: 2, h: 3 } as const;
const TN = { v: '빌라', o: '오피스텔', a: '아파트', h: '원룸·다가구' } as const;
const BN = AREA_BAND_PY;
const MIN_N = 5; // 같은 종류·넓이 거래가 이보다 적으면 '거래 적음'
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
import { won, eok } from '../lib/money.ts';
import { rankOf, histOf, monthOf, RANK_MIN, type Kind } from '../lib/rank-core.ts';
import { openCard, type RankCard } from './share-card.ts';

/** 지도 이름표 글자(rent.ts가 읽음). 지도가 나중에 떠도 읽을 수 있게 window에 둔다 */
/** 비슷한 새 계약이 올라온 동(2026-12-04 시안 3): 동 코드 → 카드 한 줄. rent.ts가 이름표에 '새'를 붙인다 */
const myNew = (m: Record<string, string> | null) => { (window as unknown as { kkMyNew?: Record<string, string> | null }).kkMyNew = m; document.dispatchEvent(new CustomEvent('map:myrent')); };
type NewJson = { day: number; d: Record<string, [number, number, number, number][]> };
let newP: Promise<NewJson | null> | null = null;
const loadNew = () => (newP ??= fetch(dv('/geo/rent-new.json')).then((r) => (r.ok ? r.json() : null)).catch(() => null));
const bandOf = (a10: number) => (a10 < 20 ? 0 : a10 < 40 ? 1 : a10 < 60 ? 2 : a10 < 85 ? 3 : 4);
const myLabs = (labs: Record<string, string> | null) => { (window as unknown as { kkMyLab?: Record<string, string> | null }).kkMyLab = labs; document.dispatchEvent(new CustomEvent('map:myrent')); };
export function getMyRent(): MyRent | null {
  try { const v = JSON.parse(localStorage.getItem(KEY) || 'null') as MyRent | null; return v && v.t in TI && v.b >= 0 && v.b < 5 && v.dep >= 0 && v.mon >= 0 ? v : null; } catch { return null; }
}
const setMyRent = (v: MyRent | null) => { try { if (v) localStorage.setItem(KEY, JSON.stringify(v)); else localStorage.removeItem(KEY); return true; } catch { return false; } };
export function getMyBuy(): MyBuy | null {
  try { const v = JSON.parse(localStorage.getItem(BUY) || 'null') as MyBuy | null; return v && ['v', 'o', 'a'].includes(v.t) && v.b >= 0 && v.b < 5 && v.price > 0 ? v : null; } catch { return null; }
}
const setMyBuy = (v: MyBuy | null) => { try { if (v) localStorage.setItem(BUY, JSON.stringify(v)); else localStorage.removeItem(BUY); return true; } catch { return false; } };
type RankBand = [number[], number[], number[]];
type RankDong = [(RankBand[] | 0), (RankBand[] | 0), (RankBand[] | 0), ([number[], number[]] | 0)];
type RankFile = { to: string; rate: number; d: Record<string, RankDong> };
const rankP = new Map<string, Promise<RankFile | null>>();
const loadRank = (file: string) => { let p = rankP.get(file); if (!p) { p = fetch(dv(`/geo/rank/${file}.json`)).then((r) => (r.ok ? r.json() : null)).catch(() => { rankP.delete(file); return null; }); rankP.set(file, p); } return p; };
const getSpot = (code: string): [number, number] | null => { try { const v = JSON.parse(localStorage.getItem(SPOT) || 'null') as { code: string; ll: [number, number] } | null; return v?.code === code ? v.ll : null; } catch { return null; } };
const setSpot = (code: string, ll: [number, number]) => { try { localStorage.setItem(SPOT, JSON.stringify({ code, ll })); } catch { /* 이번 화면만 */ } };

/** 내 한 달 값과 한 동의 차이 글자. 월세면 '한 달 +5만', 전세(월세 0)면 '전세 +3,000만'. 거래 적으면 null */
function diffOf(me: MyRent, rate: number, d: MrDong | undefined): { t: string; v: number; n: number; base: number } | null {
  const x = d?.[TI[me.t]]; if (!x) return null;
  const [w, n, j] = x[0][me.b];
  if (n < MIN_N) return null;
  if (me.mon > 0) { if (w == null) return null; const mine = me.mon + Math.round((me.dep * rate) / 100 / 12), dd = w - mine; return { t: Math.abs(dd) <= 1 ? '거의 같음' : `한 달 ${dd > 0 ? '+' : '−'}${Math.abs(dd)}만`, v: dd, n, base: w }; }
  if (j == null || !me.dep) return null;
  const dd = j - me.dep, r = Math.round(Math.abs(dd) / 100) * 100;
  return { t: Math.abs(dd) / me.dep < 0.02 ? '거의 같음' : `전세 ${dd > 0 ? '+' : '−'}${won(r)}`, v: dd, n, base: j };
}

let mrP: Promise<{ rate: number; d: Record<string, MrDong> }> | null = null;
const loadMr = () => (mrP ??= fetch(dv('/geo/myrent.json')).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); }).catch((e) => { mrP = null; throw e; }));
let allP: Promise<{ cl: [number, number, string, string][]; mt: [number, number, string][]; pk: ParkRow[]; ph: [number, number, string, string, string, string, string, number][] }> | null = null;
const loadAll = () => (allP ??= Promise.all([fetch(dv('/geo/near-life.json')).then((r) => r.json()), fetch(dv('/geo/pharmacy.json')).then((r) => r.json())]).then(([a, ph]) => ({ ...a, ph })).catch((e) => { allP = null; throw e; }));

export function nearCard(root: HTMLElement) {
  const box = root.querySelector<HTMLElement>('[data-near]');
  if (!box) return;
  const code = box.dataset.code ?? '', name = box.dataset.name ?? '';
  const mr = JSON.parse(box.dataset.mr || '[]') as MrDong;
  const rate = Number(box.dataset.rate) || 5.25, R = Number(box.dataset.r) || 515;
  const nb = JSON.parse(box.dataset.nb || '[]') as { c: string; n: string; href: string }[];
  const mine = isMyDongPage();
  const sub = box.querySelector<HTMLElement>('[data-kn-sub]');
  const my = getMyDong();
  if (sub) sub.textContent = mine ? ' · 우리 동네' : my ? ` · 우리 동네는 ${my.name}` : '';
  // 우리 동네가 따로 있으면 옆 동 맨 앞에 '우리 동네' 바로 가기(구경하다 돌아오기)
  const nbBox = box.querySelector<HTMLElement>('[data-kn-nb]');
  if (nbBox && my && !mine && !nb.some((x) => x.c === my.code)) {
    const a = document.createElement('a'); a.href = my.href; a.dataset.c = my.code; a.className = 'home'; a.innerHTML = `우리 동네 ${esc(my.name)}<b data-d></b>`; nbBox.prepend(a);
  } else if (nbBox && my) nbBox.querySelector<HTMLElement>(`a[data-c="${my.code}"]`)?.classList.add('home');

  rentRow(box, code, name, mr, rate);
  w10Row(box, code, name, R, mine);
  walkRow(box, name);
}

// ── ① 내 월세와 견주기 ──
function rentRow(box: HTMLElement, code: string, name: string, mr: MrDong, rate: number) {
  const li = box.querySelector<HTMLElement>('[data-kn-rent]'), form = box.querySelector<HTMLElement>('[data-kn-form]');
  if (!li || !form) return;
  const go = li.querySelector<HTMLButtonElement>('[data-kn-rent-go]')!, rl = li.querySelector<HTMLElement>('[data-kn-rl]')!, rv = li.querySelector<HTMLElement>('[data-kn-rv]')!, rs = li.querySelector<HTMLElement>('[data-kn-rs]')!, nw = li.querySelector<HTMLElement>('[data-kn-new]')!;
  const dep = form.querySelector<HTMLInputElement>('[data-dep]')!, mon = form.querySelector<HTMLInputElement>('[data-mon]')!;
  const tBtns = [...form.querySelectorAll<HTMLButtonElement>('[data-t]')], bBtns = [...form.querySelectorAll<HTMLButtonElement>('[data-b]')];
  const del = form.querySelector<HTMLButtonElement>('[data-kn-del]')!;
  const kBtns = [...form.querySelectorAll<HTMLButtonElement>('[data-k]')];
  const depL = form.querySelector<HTMLElement>('[data-dep-l]')!, monL = form.querySelector<HTMLElement>('[data-mon-l]')!, monW = form.querySelector<HTMLElement>('[data-mon-w]')!;
  const rank = box.querySelector<HTMLElement>('[data-kn-rank]');
  const file = box.dataset.file ?? '', place = box.dataset.place ?? '';
  let t: MyRent['t'] = 'v', b = 1, k: Kind = 'w';
  const press = () => {
    if (k === 's' && t === 'h') t = 'v'; // 원룸·다가구는 매매 자료가 없다
    kBtns.forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.k === k)));
    tBtns.forEach((x) => { x.setAttribute('aria-pressed', String(x.dataset.t === t)); x.hidden = k === 's' && x.dataset.t === 'h'; });
    bBtns.forEach((x) => x.setAttribute('aria-pressed', String(Number(x.dataset.b) === b)));
    depL.textContent = k === 's' ? '매매가' : '보증금'; dep.placeholder = k === 's' ? '30000' : k === 'j' ? '20000' : '1000';
    monL.hidden = monW.hidden = k !== 'w';
  };
  /** 고른 계약(월세·전세·매매)에 넣어 둔 값이 있으면 칸에 채운다 */
  const fillKind = () => {
    const m = getMyRent(), y = getMyBuy();
    const mk: Kind | null = m ? (m.mon > 0 ? 'w' : 'j') : null;
    if (k === 's' && y) { t = y.t; b = y.b; dep.value = String(y.price); mon.value = ''; del.hidden = false; }
    else if (k !== 's' && mk === k) { t = m!.t; b = m!.b; dep.value = String(m!.dep); mon.value = m!.mon ? String(m!.mon) : ''; del.hidden = false; }
    else { dep.value = ''; mon.value = ''; del.hidden = true; }
    press();
  };
  const fillForm = (m: MyRent | null) => { k = m ? (m.mon > 0 ? 'w' : 'j') : getMyBuy() ? 's' : 'w'; fillKind(); };
  kBtns.forEach((x) => x.addEventListener('click', () => { k = x.dataset.k as Kind; fillKind(); }));
  tBtns.forEach((x) => x.addEventListener('click', () => { t = x.dataset.t as MyRent['t']; press(); }));
  bBtns.forEach((x) => x.addEventListener('click', () => { b = Number(x.dataset.b); press(); }));
  const open = (on: boolean) => { form.hidden = !on; go.setAttribute('aria-expanded', String(on)); if (on) { fillForm(getMyRent()); (getMyRent() || getMyBuy() ? dep : kBtns[0]).focus(); } };
  go.addEventListener('click', () => open(form.hidden));
  const num = (s: string) => { const v = Number(s.replace(/[^\d]/g, '')); return Number.isFinite(v) ? v : NaN; };
  form.querySelector<HTMLButtonElement>('[data-kn-ok]')!.addEventListener('click', () => {
    const d = num(dep.value || '0'), m = k === 'w' ? num(mon.value || '0') : 0;
    if (k === 's') {
      if (!(d > 0)) { toast('매매가를 만 원 단위로 넣어 주세요. 예: 3억이면 30000'); dep.focus(); return; }
      if (d > 3000000) { toast('만 원 단위로 넣어 주세요. 예: 3억이면 30000'); return; }
      if (!setMyBuy({ t: t as MyBuy['t'], b, price: d })) toast('이 브라우저에선 저장이 안 돼서 이 화면에서만 써요.');
    } else {
      if (k === 'j' && !(d > 0)) { toast('전세 보증금을 만 원 단위로 넣어 주세요. 예: 2억이면 20000'); dep.focus(); return; }
      if (k === 'w' && (!(d >= 0) || !(m > 0))) { toast('월세를 만 원 단위로 넣어 주세요. 예: 보증금 1000, 월세 50'); (dep.value ? mon : dep).focus(); return; }
      if (d > 300000 || m > 2000) { toast('만 원 단위로 넣어 주세요. 예: 보증금 1000, 월세 50'); return; }
      if (!setMyRent({ t, b, dep: d, mon: m })) toast('이 브라우저에선 저장이 안 돼서 이 화면에서만 써요.');
    }
    open(false); paint(true);
    rank?.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  });
  del.addEventListener('click', () => {
    if (k === 's') { setMyBuy(null); announce('넣은 매매가를 지웠어요.'); } else { setMyRent(null); announce('넣은 값을 지웠어요. 지도는 원래 시세로 보여요.'); }
    open(false); paint(true);
  });

  // 어디쯤(2026-12-07): 이 동 같은 종류·넓이의 최근 12개월 실제 계약을 낮은 값부터 줄 세운 자리. 월세·전세는 넣은 값, 매매는 따로 넣은 값. 판정 말 없음
  const rankPaint = () => {
    if (!rank) return;
    const me = getMyRent(), buy = getMyBuy();
    type It = { k: Kind; t: MyRent['t']; b: number; v: number; mine: string };
    const its: It[] = [];
    if (me) { const kk: Kind = me.mon > 0 ? 'w' : 'j'; its.push({ k: kk, t: me.t, b: me.b, v: kk === 'w' ? monthOf(me.dep, me.mon, rate) : me.dep, mine: kk === 'w' ? `내 집 보증금 ${won(me.dep)} / 월세 ${me.mon}만 (한 달 값 ${monthOf(me.dep, me.mon, rate)}만)` : `내 집 전세 ${won(me.dep)}` }); }
    if (buy) its.push({ k: 's', t: buy.t, b: buy.b, v: buy.price, mine: `내 집 매매 ${won(buy.price)}` });
    rank.hidden = !its.length;
    if (!its.length) { rank.replaceChildren(); return; }
    loadRank(file).then((f) => {
      if (!box.isConnected) return;
      rank.replaceChildren();
      if (!f) { rank.hidden = true; toast('이 동 계약 자료를 불러오지 못했어요. 잠시 뒤 다시 시도해 주세요.'); return; }
      const nf = (x: number) => x.toLocaleString('ko-KR');
      const amt = (kk: Kind, x: number) => (kk === 'w' ? `${nf(x)}만` : eok(x));
      for (const it of its) {
        const x = f.d[name]?.[TI[it.t]];
        const ki = it.k === 'j' ? 0 : it.k === 'w' ? 1 : 2;
        const arr = !x ? [] : it.t === 'h' ? ((x as number[][])[ki] ?? []) : ((x as RankBand[])[it.b]?.[ki] ?? []);
        const what = `${TN[it.t]}${it.t === 'h' ? '' : ` ${BN[it.b].split('(')[0]}`} ${KN[it.k]}`;
        const el = document.createElement('div'); el.className = 'kr';
        const r = rankOf(arr, it.v);
        if (!r) { el.innerHTML = `<p class="kr-k"><span class="kr-p">${KN[it.k]}</span>${esc(name)} ${esc(what)}</p><p class="kr-none">최근 12개월 같은 조건 계약이 ${arr.length}건이라 자리를 말하기엔 적어요<s> · ${RANK_MIN}건부터 보여 줘요</s></p>`; rank.append(el); continue; }
        const h = histOf(arr, it.v), top = Math.max(...h.bins, 1);
        const unit = it.k === 'w' ? '한 달 값' : it.k === 'j' ? '전세 보증금' : '매매가';
        el.innerHTML = `<p class="kr-k"><span class="kr-p">${KN[it.k]}</span>${esc(name)} ${esc(what)} · 최근 12개월 계약 ${nf(r.n)}건</p>
<p class="kr-v">낮은 값부터 <b>${nf(r.at)}번째</b></p>
<p class="kr-s">내 집 ${it.k === 'w' ? `한 달 ${nf(it.v)}만` : esc(won(it.v))}<s> · 낮은 계약 ${nf(r.below)}건${r.same ? ` · 같은 값 ${nf(r.same)}건` : ''} · 높은 계약 ${nf(r.above)}건</s></p>
<div class="kr-h" role="img" aria-label="${esc(`${unit}별 계약 수 막대. 내 집은 ${h.bins.length}칸 가운데 ${h.me + 1}번째 칸, 가운데 값 ${amt(it.k, h.mid)}`)}">${h.bins.map((c, i) => `<i${i === h.me ? ' class="me"' : ''} style="height:${Math.max(4, Math.round((c / top) * 100))}%">${i === h.me ? '<em>내 집</em>' : ''}</i>`).join('')}</div>
<div class="kr-ax" aria-hidden="true"><span>${amt(it.k, h.lo)} 이하</span><span>가운데 ${amt(it.k, h.mid)}</span><span>${amt(it.k, h.hi)} 이상</span></div>
<button type="button" class="kr-go" aria-haspopup="dialog"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V4M8 7.5 12 3.5l4 4"/><path d="M8 11H7a3 3 0 0 0-3 3v3a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3v-3a3 3 0 0 0-3-3h-1"/></svg>카드로 보내기</button>`;
        const go = el.querySelector<HTMLButtonElement>('.kr-go')!;
        go.addEventListener('click', () => {
          const basis = `최근 12개월(${f.to.replace('-', '.')}까지) 국토교통부 실거래가 공개자료로 셌어요.${it.k === 'w' ? ` 한 달 값 = 월세 + 보증금 × 연 ${f.rate}% ÷ 12.` : ''}${it.t === 'h' ? ' 원룸·다가구는 넓이 구분 없이 어림한 값이에요.' : ''}`;
          const card = (withMine: boolean): RankCard => ({ kind: 'rank', dong: name, place, what, n: r.n, at: r.at, below: r.below, same: r.same, above: r.above, bins: h.bins, me: h.me, lo: `${amt(it.k, h.lo)} 이하`, mid: amt(it.k, h.mid), hi: `${amt(it.k, h.hi)} 이상`, mine: withMine ? it.mine : undefined, basis, url: `${location.origin}${location.pathname}#my` });
          void openCard(card, go, { toggle: '카드에 내 금액도 넣기' });
        });
        rank.append(el);
      }
    });
  };

  const paint = (say = false) => {
    const me = getMyRent();
    rankPaint();
    if (!me) {
      const buy = getMyBuy();
      rl.textContent = buy ? `내 집 ${TN[buy.t]} ${BN[buy.b]} · 매매 ${won(buy.price)}` : '내 집값, 이 동에서 어디쯤?';
      rv.textContent = buy ? '월세·전세 값도 넣으면 옆 동과의 차이를 지도에 보여 줘요' : '월세·전세·매매 값을 넣으면 이 동 실제 계약 가운데 어디쯤인지 보여 줘요'; rs.hidden = true; go.textContent = buy ? '바꾸기' : '넣기';
      document.documentElement.removeAttribute('data-myrent'); myLabs(null); myNew(null); nw.hidden = true;
      box.querySelectorAll<HTMLElement>('[data-kn-nb] [data-d]').forEach((x) => (x.textContent = ''));
      legend(null); return;
    }
    go.textContent = '바꾸기';
    const mineM = me.mon > 0 ? me.mon + Math.round((me.dep * rate) / 100 / 12) : 0;
    rl.textContent = `내 집 ${TN[me.t]} ${BN[me.b]} · ${me.mon > 0 ? `한 달 ${mineM}만` : `전세 ${won(me.dep)}`}`;
    const here = diffOf(me, rate, mr), x = mr[TI[me.t]];
    if (!here) { rv.innerHTML = `${esc(name)}엔 같은 ${TN[me.t]} ${BN[me.b]} 거래가 적어요<s> · 최근 12개월 ${x?.[0][me.b][1] ?? 0}건</s>`; }
    else rv.innerHTML = me.mon > 0 ? `보통 한 달 ${here.base}만<s> · 내 집보다 </s>${esc(here.t.replace('한 달 ', ''))}` : `보통 전세 ${esc(won(here.base))}<s> · 내 보증금보다 </s>${esc(here.t.replace('전세 ', ''))}`;
    const r = x ? (me.mon > 0 ? x[1] : x[2]) : null;
    rs.hidden = r == null; // 건수는 아래 '어디쯤' 칸이 계약 종류별로 말한다
    rs.textContent = '';
    if (r != null && r <= 0) rs.textContent += `재계약 때 ${me.mon > 0 ? '월세' : '전세'}는 보통 그대로였어요`;
    else if (r != null) rs.textContent += me.mon > 0 ? `재계약 때 월세는 보통 ${r}% 올랐어요 · 내 월세에 대면 약 ${Math.max(1, Math.round((me.mon * r) / 100))}만 원` : `재계약 때 전세는 보통 ${r}% 올랐어요 · 내 보증금에 대면 약 ${won(Math.round((me.dep * r) / 100 / 100) * 100)}`;
    document.documentElement.dataset.myrent = '1';
    legend(me, mineM);
    loadMr().then(({ d }) => {
      if (!box.isConnected || !getMyRent()) return;
      const labs: Record<string, string> = {};
      for (const [c, v] of Object.entries(d)) { const y = diffOf(me, rate, v); if (y) labs[c] = y.t; }
      myLabs(labs);
      box.querySelectorAll<HTMLAnchorElement>('[data-kn-nb] a').forEach((a) => { const s = a.querySelector('[data-d]'); if (s) s.textContent = labs[a.dataset.c ?? ''] ? ` ${labs[a.dataset.c!].replace('한 달 ', '').replace('전세 ', '')}` : ''; });
      const s = box.querySelector('[data-kn-nxs]'); if (s) s.textContent = ' · 내 집과 차이';
      if (say) announce(`지도 이름표를 내 ${me.mon > 0 ? '한 달 값' : '전세 보증금'}과의 차이로 바꿨어요.`);
    }).catch(() => toast('동네 숫자를 불러오지 못했어요. 잠시 뒤 다시 시도해 주세요.'));
    // 내 집과 같은 종류·넓이 띠·전세/월세 새 계약이 가장 최근 올라온 날 있는 동 → 지도 '새' + 이 칸 한 줄(이 동·옆 동만 이름으로)
    loadNew().then((j) => {
      if (!j || !box.isConnected || !getMyRent()) return;
      const m: Record<string, string> = {};
      const md = `${Math.floor((j.day % 10000) / 100)}월 ${j.day % 100}일`;
      for (const [c, rows] of Object.entries(j.d) as [string, [number, number, number, number][]][]) {
        const hit = rows.filter((r) => r[0] === TI[me.t] && bandOf(r[1]) === me.b && (me.mon > 0 ? r[3] > 0 : r[3] === 0));
        if (!hit.length) continue;
        const r = hit[0];
        m[c] = `${md} 올라온 새 계약 · ${TN[me.t]} ${decadePy(r[1], false)} ${r[3] > 0 ? `${won(r[2])}/${r[3]}만` : `전세 ${won(r[2])}`}${hit.length > 1 ? ` 외 ${hit.length - 1}건` : ''}`;
      }
      myNew(Object.keys(m).length ? m : null);
      const nb = JSON.parse(box.dataset.nb || '[]') as { c: string; n: string }[];
      const near = [{ c: code, n: name }, ...nb].filter((x) => m[x.c]).map((x) => x.n);
      nw.hidden = !near.length;
      nw.textContent = near.length ? `비슷한 새 계약: ${md} ${near.join('·')} · 지도에 '새'` : '';
    });
  };
  paint();
  // 카드를 받은 사람이 주소 끝 #my로 오면 바로 넣는 칸을 연다(접힘 '더 보기' 안이라 펼쳐서)
  if (location.hash === '#my') { box.closest('details')?.setAttribute('open', ''); if (!getMyRent() && !getMyBuy()) open(true);
    // 폰은 지도가 먼저라 목록(시트)을 펼친 뒤에 그 줄로
    setTimeout(() => { if (!box.isConnected) return; if (document.documentElement.dataset.sheet === 'peek') document.getElementById('sh-toggle')?.click(); requestAnimationFrame(() => li.scrollIntoView({ block: 'center' })); }, 400); }
  // 지도 숫자 한 줄(kok-dong.ts mapSeg가 만든 것)을 내 기준으로
  function legend(me: MyRent | null, mineM = 0) {
    const put = (tries = 0) => {
      const lg = document.querySelector<HTMLElement>('.kd-mlegend');
      if (!lg) { if (tries < 30) setTimeout(() => put(tries + 1), 200); return; }
      lg.dataset.orig ??= lg.innerHTML;
      if (!me) { lg.innerHTML = lg.dataset.orig; return; }
      lg.innerHTML = `내 ${me.mon > 0 ? `한 달 ${mineM}만` : `전세 ${esc(won(me.dep))}`}과 차이 · ${TN[me.t]} ${BN[me.b]}`;
    };
    put();
  }
}

// ── ② 걸어서 10분 원 ──
function w10Row(box: HTMLElement, code: string, name: string, R: number, mine: boolean) {
  const li = box.querySelector<HTMLElement>('[data-kn-w10]');
  if (!li || !box.dataset.w10) return;
  let w = JSON.parse(box.dataset.w10) as Walk10;
  const spot = mine ? getSpot(code) : null;
  const wl = li.querySelector<HTMLElement>('[data-kn-wl]')!, wv = li.querySelector<HTMLElement>('[data-kn-wv]')!;
  let at: 'c' | 'home' | 'spot' = 'c';
  const now = kstNow();
  const openOf = (h: string, all: number) => all === 1 || isOpenNow(hoursFromCol(h), now) === true;
  const paint = () => {
    const op = w.ph.filter((p) => openOf(p[3], p[4])), oc = w.cl.filter((p) => openOf(p[3], p[4]));
    wl.textContent = `${at === 'home' ? '우리 집' : at === 'spot' ? '고른 자리' : '동 가운데'}에서 걸어서 10분`;
    wv.innerHTML = `지금 여는 약국 ${op.length}곳<s> / ${w.ph.length}곳</s>${w.cl.length ? `<s> · </s>밤·휴일 병원 ${w.cl.length}곳<s>${oc.length ? `(지금 ${oc.length})` : ''}</s>` : ''}<s> · </s>마트 ${w.mt.length}곳<s> · </s>공원 ${w.pk.length}곳`;
    return { op, oc };
  };
  // 우리 동네 화면에서 찍어 둔 집 자리가 있으면 그 자리로 다시 센다
  const recount = (c: [number, number]) => loadAll().then((all) => {
    const m = (q: [number, number]) => { const k = Math.cos((c[0] * Math.PI) / 180); return Math.hypot(q[0] - c[0], (q[1] - c[1]) * k) * 111_320; };
    const inR = <T,>(xs: T[], ll: (x: T) => [number, number]) => xs.filter((x) => m(ll(x)) <= R).sort((a, b) => m(ll(a)) - m(ll(b)));
    const seen = new Set<string>();
    w = { c,
      ph: inR(all.ph, (p) => [p[0], p[1]]).map((p) => [p[0], p[1], p[2], p[6], p[7]] as Walk10['ph'][number]),
      cl: inR(all.cl, (p) => [p[0], p[1]]).map((p) => [p[0], p[1], p[2], p[3], 0] as Walk10['cl'][number]),
      mt: inR(all.mt, (p) => [p[0], p[1]]),
      pk: all.pk.map((p) => ({ p, s: nearPark(c, p) })).filter((x) => walkMin(x.s.d) <= 10).sort((a, b) => a.s.d - b.s.d).filter((x) => (seen.has(x.p[0]) ? false : (seen.add(x.p[0]), true))).map((x) => [x.p[0], x.s.q[0], x.s.q[1], x.s.d === 0 ? 0 : walkMin(x.s.d), x.p[3]] as Walk10['pk'][number]) };
  });
  const show = () => {
    const { op, oc } = paint();
    // 핀: 이름 위, 걸어서 N분 아래(2026-12-03 사용자 '이름 보여줘'). 누르면 카드에 종류·닫는 시각, 길찾기는 카드 안 링크
    const mins = (lat: number, lng: number) => { const k = Math.cos((w.c[0] * Math.PI) / 180); const n = walkMin(Math.hypot(lat - w.c[0], (lng - w.c[1]) * k) * 111_320); return n <= 0 ? '바로 앞' : `${n}분`; };
    const until = (h: string, all: number) => (all === 1 ? '24시간 열어요' : closesAt(hoursFromCol(h), now) ?? undefined);
    const pin = (lat: number, lng: number, n: string, kind: string, ic: string, d?: string, t = mins(lat, lng)): TourPt => ({ n, kind, d, k: 'shop', ic, lat, lng, t, href: `https://map.kakao.com/link/map/${encodeURIComponent(n)},${lat},${lng}`, ext: true });
    const pts: TourPt[] = [...op.map((p) => pin(p[0], p[1], p[2], '약국', 'pill', `지금 열어요${until(p[3], p[4]) ? ` · ${until(p[3], p[4])}` : ''}`)),
      ...oc.map((p) => pin(p[0], p[1], p[2], '밤·휴일 병원', 'clinic', `지금 진료해요${until(p[3], p[4]) ? ` · ${until(p[3], p[4])}` : ''}`)),
      ...w.pk.map((p) => ({ ...pin(p[1], p[2], p[0], '공원', '', p[4] >= 10_000 ? `넓이 ${bigPy(p[4])}` : undefined, p[3] <= 0 ? '바로 앞' : `${p[3]}분`), k: 'park' as const })),
      ...w.mt.map((p) => pin(p[0], p[1], p[2], '마트', 'mart', '운영시간 자료가 없어요'))];
    const dots = [...w.ph.filter((p) => !op.includes(p)), ...w.cl.filter((p) => !oc.includes(p))].map((p) => [p[0], p[1]] as [number, number]);
    setTour({ pts, dots, circle: { c: w.c, r: R, t: '걸어서 10분' }, home: at === 'home' ? '우리 집' : at === 'spot' ? '고른 자리' : `${name} 가운데`, label: `${name} 걸어서 10분`, fit: 'circle', maxZoom: 16 });
    document.dispatchEvent(new CustomEvent('sheet:to', { detail: 'half' }));
    unpressSeg();
    announce(`지도에 걸어서 10분 원을 그렸어요. 지금 여는 약국 ${op.length}곳이에요. 회색 점은 지금 닫힌 곳이에요.`);
    spotBtn();
  };
  // 자리 옮기기: 원을 그린 뒤에만 보인다. 우리 동네 화면에서 고른 자리는 '우리 집'으로 이 기기에 남는다
  let pick: HTMLButtonElement | null = null;
  const spotBtn = () => {
    if (pick) { pick.hidden = false; return; }
    pick = document.createElement('button'); pick.type = 'button'; pick.className = 'go kn-pick'; pick.textContent = mine ? '집 자리 찍기' : '자리 옮기기';
    li.after(Object.assign(document.createElement('li'), { className: 'kn-pickrow' })); li.nextElementSibling!.append(pick);
    pick.addEventListener('click', () => {
      const on = document.documentElement.dataset.spot !== '1';
      if (on) { document.documentElement.dataset.spot = '1'; pick!.textContent = '지도에서 자리를 눌러 주세요 · 그만'; toast(mine ? '지도에서 집 자리를 눌러 주세요. 자리는 이 기기에만 둬요.' : '지도에서 원을 옮길 자리를 눌러 주세요.'); document.dispatchEvent(new CustomEvent('sheet:to', { detail: 'half' })); }
      else { delete document.documentElement.dataset.spot; pick!.textContent = mine ? '집 자리 찍기' : '자리 옮기기'; }
    });
  };
  const ac = new AbortController();
  document.addEventListener('map:spot', (e) => {
    if (!box.isConnected) { ac.abort(); return; }
    const ll = (e as CustomEvent<[number, number]>).detail;
    delete document.documentElement.dataset.spot;
    if (pick) pick.textContent = mine ? '집 자리 다시 찍기' : '자리 옮기기';
    recount([Math.round(ll[0] * 1e5) / 1e5, Math.round(ll[1] * 1e5) / 1e5]).then(() => { at = mine ? 'home' : 'spot'; if (mine) setSpot(code, w.c); show(); }).catch(() => toast('자료를 불러오지 못했어요. 잠시 뒤 다시 시도해 주세요.'));
  }, { signal: ac.signal });
  document.addEventListener('dnkk:swap', () => { if (!box.isConnected) { ac.abort(); delete document.documentElement.dataset.spot; } }, { signal: ac.signal });
  paint();
  if (spot) recount(spot).then(() => { at = 'home'; paint(); }).catch(() => { /* 동 가운데 그대로 */ });
  li.querySelector<HTMLButtonElement>('[data-kn-w10-go]')!.addEventListener('click', show);
}

// ── ③ 산책길 ──
function walkRow(box: HTMLElement, name: string) {
  const li = box.querySelector<HTMLElement>('[data-kn-walk]');
  if (!li || !box.dataset.walk) return;
  const v = JSON.parse(box.dataset.walk) as { lines: [number, number][][]; polys: [number, number][][]; pts: { n: string; m: number; lat: number; lng: number; k: 'water' | 'park' }[] };
  li.querySelector<HTMLButtonElement>('[data-kn-walk-go]')!.addEventListener('click', () => {
    const w = JSON.parse(box.dataset.w10 || 'null') as Walk10 | null;
    setTour({ pts: v.pts.map((p) => ({ n: p.n, k: p.k, lat: p.lat, lng: p.lng, t: p.m <= 0 ? '바로 앞' : `걸어서 ${p.m}분`, href: `https://map.kakao.com/link/map/${encodeURIComponent(p.n)},${p.lat},${p.lng}`, ext: true })),
      lines: v.lines, polys: v.polys, center: w?.c, label: `${name} 산책길`, maxZoom: 16 });
    document.dispatchEvent(new CustomEvent('sheet:to', { detail: 'half' }));
    unpressSeg();
    announce(`지도에 ${name}에서 걸어서 15분 안 천과 공원을 그렸어요.`);
  });
}

/** 지도 위 '집값·생활 가게·천·공원' 칸은 눌린 것 없이(다시 누르면 그 보기로) */
function unpressSeg() {
  document.querySelectorAll<HTMLElement>('[data-tour-seg] [data-seg], .kd-mseg button').forEach((b) => b.setAttribute('aria-pressed', 'false'));
  const lg = document.querySelector<HTMLElement>('.kd-mlegend'); if (lg) lg.hidden = true;
}
