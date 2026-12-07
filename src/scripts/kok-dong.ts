// 동네 콕보기 동 페이지: 주소의 조건(?by=&to=&k=&dep=&mon=&ht=, /kok/ 목록에서 넘어옴)으로 출퇴근·예산 안 거래를 이 브라우저에서 계산해 맨 위에 보여 준다.
// 조건이 없으면 '출퇴근 시간과 내 예산으로 보기' 한 줄만. 출퇴근 곳은 어디로도 보내지 않는다.
import { MAP_GROUPS, groupIcon } from '../lib/map-groups.ts';
import { dv } from './dv.ts';
import { onPage } from './soft-nav.ts';
import { announce } from './copy.ts';
import { toast, josa } from './ui/toast.ts';
import { setTour, type TourPt } from './map/tour.ts';
import { countIn, budgetShare, type KokHist, type KokType } from '../../scripts/lib/kok-hist.ts';
import { loadSubway, loadLate, lastFrom, loadCrowd, crowdOn, fromPlace, carMin, km, routeLinks } from './kok-commute.ts';
import { loadBus, fromPlaceTransit, modeLabel, legText, type Bus } from './kok-transit.ts';
import { clock } from '../lib/clock.ts';
import { leasePlan, dot } from '../lib/lease.ts';
import { getLease } from './my-lease.ts';
import { kcSeg, esc as kesc } from '../lib/kc.ts';
import { getMyDong, setMyDong, isMyDongPage } from './my-dong.ts';
import { closesAt, isOpenNow, hoursFromCol, todayKey } from './open-now.ts';
import { kstNow } from '../../scripts/lib/hours.ts';
import { funnel } from './funnel.ts';
import { nearCard } from './dong-near.ts';

const TN: Record<KokType, string> = { v: '빌라', o: '오피스텔', a: '아파트', h: '원룸·다가구' };
const CAND_KEY = 'dnkk:kok:cand:v1', MAX = 3;
const won = (v: number) => { const e = Math.floor(v / 10000), r = v % 10000; return e ? `${e}억${r ? ` ${r.toLocaleString('ko-KR')}만` : ''}` : `${r.toLocaleString('ko-KR')}만`; }; // '만' 빠짐 고침(버그 찾기 32번)
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
type Hist = { d: Record<string, Partial<Record<KokType, KokHist>>> };
type Row = [string, string, string, string, string, unknown, unknown, unknown, unknown, [number, number] | null];
let histP: Promise<Hist | null> | null = null, rowsP: Promise<{ d: Row[] }> | null = null;
const get = <T,>(u: string) => fetch(dv(u)).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json() as Promise<T>; });

function mount(root: HTMLElement) {
  root.dataset.ready = '1';
  const code = root.dataset.code!, name = root.dataset.name!;
  const P = new URLSearchParams(location.search);
  const qs = location.search;
  fitRt(root);
  // 목록·옆 동네로 갈 때 조건을 그대로
  root.querySelectorAll<HTMLAnchorElement>('[data-keep-q], [data-ask]').forEach((a) => { if (qs) a.href = `${a.getAttribute('href')}${qs}`; });
  // 맨 위 돌아가기: 동네 찾기에서 조건을 걸고 왔으면 그 목록으로, 아니면 첫 화면 '동네 지도'(2026-12-03)
  const back = root.querySelector<HTMLAnchorElement>('[data-kok-back]');
  if (back && P.toString()) { back.href = `/kok/${qs}`; back.hidden = false; }
  // 동네 찾기 단계 세기(개선 34): 동네 찾기 결과에서 온 사람이 이 동의 전월세(시세·집 구경)로 넘어가면 'rent' 한 번. 단계 이름 말고는 안 보냄
  if (P.toString()) {
    const ev = funnel();
    root.addEventListener('click', (e) => { const a = (e.target as Element).closest<HTMLAnchorElement>('a[href^="/rent/"]'); if (a && !a.pathname.startsWith('/rent/move')) ev('rent'); });
  }
  // 담기 버튼은 둘(내 조건 칸, 맨 아래 '끝까지 봤어요' 칸): 같은 상태로 함께 바뀐다
  const adds = [...root.querySelectorAll<HTMLButtonElement>('[data-add]')];
  let cand: string[] = [];
  try { cand = JSON.parse(localStorage.getItem(CAND_KEY) || '[]'); } catch { cand = []; }
  const paintAdd = () => { const on = cand.includes(code); adds.forEach((b) => { b.setAttribute('aria-pressed', String(on)); b.textContent = on ? '담음' : b.dataset.short != null ? '담기' : '후보에 담기'; }); };
  paintAdd();
  adds.forEach((add) => add.addEventListener('click', () => {
    if (cand.includes(code)) { cand = cand.filter((c) => c !== code); announce(`${name} 후보에서 뺐어요.`); }
    else if (cand.length >= MAX) { toast(`후보는 ${MAX}곳까지 담을 수 있어요. 동네 찾기의 '담은 후보'에서 한 곳을 빼 주세요.`); return; }
    else { cand = [...cand, code]; const c = name.charCodeAt(name.length - 1) - 0xac00; toast(`${name}${c >= 0 && c < 11172 && c % 28 ? '을' : '를'} 담았어요. 아래 '담은 곳'에서 나란히 볼 수 있어요.`); }
    try { localStorage.setItem(CAND_KEY, JSON.stringify(cand)); } catch { /* 저장 못 해도 그대로 */ }
    paintAdd();
  }));
  mineBtn(root, code, name);
  todayMine(root);
  { const sm = root.querySelector<HTMLElement>('[data-seoul-more]'); if (sm) progLine(sm); }
  tourSeg(root);
  nearCard(root); // 동네 구경 칸: 내 월세와 견주기·걸어서 10분·산책길·옆 동(2026-12-03)
  kcToggle(root);
  homeLink(root, P);

  const to = P.get('to') ?? '', by = P.get('by') === 'c' ? 'c' : 's';
  const k = P.get('k') === 'j' ? 'j' : 'w', dep = Number(P.get('dep')) || 0, mon = Number(P.get('mon')) || 0;
  const t = (['v', 'o', 'a', 'h'].includes(P.get('ht') ?? '') ? P.get('ht') : 'v') as KokType;
  if (!to && !dep) return;
  const me = root.querySelector<HTMLElement>('.kokd-me')!;
  root.querySelector<HTMLElement>('[data-ask]')!.hidden = true;
  me.hidden = false;
  const lines: string[] = [];
  const paint = () => { me.querySelector('.kokd-me-n')!.innerHTML = lines.join(''); };
  rowsP ??= get('/geo/rent/compare.json');
  histP ??= get('/geo/kok.json');
  Promise.all([rowsP, histP]).then(async ([rows, hist]) => {
    const self = rows.d.find((r) => r[0] === code);
    if (dep && hist) {
      const [h, all] = countIn(hist.d[code]?.[t], k, dep, mon);
      const b = k === 'j' ? `전세 ${won(dep)}까지` : `월세 ${won(dep)} / ${mon}만까지`;
      // 예산 안 거래(2026-12-02 '글보다 그래프'): 최근 12개월 전체를 막대 하나로 나눠 안쪽/넘음. 마우스 올리면·누르면 N건 · N%
      const pcT = (x: number) => (all ? Math.round((x / all) * 100) : 0);
      const bar = all ? kcSeg([{ l: '예산 안쪽', n: h, c: 0, tip: { t: `${b} ${TN[t]}`, v: `${h.toLocaleString('ko-KR')}건 · 약 ${pcT(h)}%`, r: [['', '최근 12개월 거래', `${all.toLocaleString('ko-KR')}건`]] } }, { l: '예산 넘음', n: all - h, c: 4, tip: { t: '예산을 넘은 거래', v: `${(all - h).toLocaleString('ko-KR')}건 · 약 ${pcT(all - h)}%` } }], { label: `최근 12개월 ${TN[t]} 거래 ${all}건 중 예산 안쪽`, named: true }) /* 칸 안에 이름을 같이(버그 74: 회색 칸 '90%'가 예산 안으로 읽혔다) */ : '';
      lines.push(`<div class="kokd-me-i kokd-bg"><span>${esc(b)} ${TN[t]}</span><b class="kokd-share">${budgetShare(h, all)}</b><small>최근 12개월 ${all.toLocaleString('ko-KR')}건 중 ${h.toLocaleString('ko-KR')}건</small>${bar}</div>`);
    }
    if (to && self?.[9]) {
      let place: { n: string; ll: [number, number] } | null = null;
      if (to[0] === 'd') { const r = rows.d.find((x) => x[0] === to.slice(1)); if (r?.[9]) place = { n: r[1], ll: r[9] }; }
      const g = await loadSubway().catch(() => null);
      if (to[0] === 's' && g) { const [nm, lat] = to.slice(1).split('@'); const s = g.s.find((x) => x[0] === nm && x[2].toFixed(3) === lat); if (s) place = { n: `${s[0]}역`, ll: [s[2], s[3]] }; }
      // 건물 주소로 넣은 출퇴근지(a위도,경도,이름 — 동네 찾기 kok-page.ts와 같은 모양)도 동 화면에서 그대로
      const am = !place && to.match(/^a(-?\d+\.\d+),(-?\d+\.\d+),(.+)$/);
      if (am) place = { n: am[3], ll: [Number(am[1]), Number(am[2])] };
      if (place) {
        let txt = '', crowdHtml = '', bus: Bus | null = null;
        // 버스+지하철(2026-12-02): 버스를 타는 길이 가장 짧으면 그 길을 쓰고, 지하철만 타거나 걷는 길이면 아래 지하철 칸(오르막·막차·붐빔)을 그대로
        let tx: { min: number; mode: 'walk' | 'bus' | 'sub' | 'mix'; legs: Parameters<typeof legText>[0] } | null = null, txMin: number | null = null;
        if (by !== 'c' && g && (bus = await loadBus().catch(() => null))) { const x = fromPlaceTransit(g, bus, place.ll)(self[9]); if (x.min !== null && !x.walk) txMin = x.min; if (x.min !== null && !x.walk && x.mode !== 'sub') tx = x; }
        if (to === `d${code}`) txt = '이 동네 안'; // 출퇴근 곳이 이 동이면 '걸어서 0분' 대신(2026-12-03 버그 29)
        else if (by === 'c') { const [a, b] = carMin(self[9], place.ll); txt = a === b ? `자차 약 ${a}분` : `자차 ${a}~${b}분`; }
        else if (tx) txt = `${modeLabel(tx.mode)} ${tx.min}분<small>${esc(legText(tx.legs))} · 어림</small>`;
        else if (g) { const x = fromPlace(g, place.ll)(self[9]); txt = x.min === null ? `가까운 역 ${x.near}km` : x.walk ? `걸어서 ${Math.max(1, x.min)}분` : `지하철 ${txMin ?? x.min}분`; /* 분은 동네 찾기 목록과 같은 계산(버스 자료 포함)으로(버그 84) */ if (x.min !== null && !x.walk) {
            // 역까지 오르막(2026-12-02): 그 길에 타는 역에서 이 동 집들까지(src/data/elev.json, 5m 안쪽은 적지 않음)
            const up = (JSON.parse(root.dataset.elev || '[]') as [number, number][]).find((e) => e[0] === x.si)?.[1];
            // 막차(2026-12-02): 도착지 쪽 역에서 이 길에 타는 역(x.si)까지 열차로 오는 가장 늦은 평일 출발(시각표, /geo/late.json)
            const lt = await loadLate().then((late) => lastFrom(g, late, place!.ll).get(x.si!)).catch(() => undefined);
            // 출근길 붐빔(2026-12-02): 이 길 첫 열차가 타는 역을 떠날 때 아침 8시 혼잡도(서울교통공사 1~8호선, 정원 대비 %)
            const cw = await loadCrowd().then((c) => crowdOn(c, x.ride!)).catch(() => null);
            if (cw) {
              // 출근길 붐빔 막대(2026-12-02 사용자 '글보다 그래프'): 타는 역에서 회사 쪽 열차, 평일 아침 30분 칸. 8시 칸만 진하게
              const mx = Math.max(150, ...cw.row), H = (v: number) => `${Math.max(3, Math.round((v / mx) * 100))}%`;
              const bars = cw.row.map((v, i) => { const on = cw.slots[i] === '8:00', hr = cw.slots[i].endsWith(':00');
                const tip = { t: `평일 ${cw.slots[i]}부터 30분 · ${g.s[cw.at][0]}역 → ${place!.n.replace(/역$/, '')} 쪽`, v: `정원의 ${v}%`, r: [] };
                return `<span class="kokd-cw-c${on ? ' on' : ''}" tabindex="0" data-kc="${kesc(JSON.stringify(tip))}"><span class="kokd-cw-b">${on ? `<b class="kokd-cw-v" style="bottom:${H(v)}">${v}%</b>` : ''}<i class="f" style="height:${H(v)}"></i></span><em>${hr ? cw.slots[i].replace(':00', '시') : ''}</em></span>`; }).join('');
              const st = esc(g.s[cw.at][0]), dir = esc(place.n.replace(/역$/, ''));
              crowdHtml = `<div class="kokd-me-i kokd-cw"><span>출근길 붐빔 <small>평일 아침, ${st}역에서 ${dir} 쪽</small></span><div class="kokd-cw-g" role="img" aria-label="${st}역 ${dir} 방향 평일 아침 붐빔(정원 대비): ${cw.row.map((v, i) => `${cw.slots[i]} ${v}%`).join(', ')}"><span class="kokd-cw-full" style="bottom:${19 + Math.round((100 / mx) * 64)}px">정원</span>${bars}</div>${cw.topAt !== cw.at && cw.top > cw.board ? `<small>가는 길 가장 붐빌 때 ${esc(g.s[cw.topAt][0])} ${cw.top}%</small>` : ''}</div>`;
            }
            // 동 화면 '역 막차'(이 동 가까운 역에서 떠나는 마지막 열차)와 다른 숫자라 말을 나눈다(2026-12-03 버그 22: 막차가 두 번, 시간이 달랐다)
            const ex = [lt ? `<span class="kokd-last">${esc(lt.st)}역에서 돌아오는 막차 ${clock(lt.min)}</span>(평일)` : ''].filter(Boolean);
            txt += `<small>${esc(x.st!)}역에서${up != null && up >= 5 ? ` · 역에서 오르막 약 ${up}m` : ''} · 어림</small>${ex.length ? `<small class="kokd-me-x">${ex.join(' · ')}</small>` : ''}`;
          } }
        if (crowdHtml) lines.splice(0, 0, crowdHtml);
        lines.unshift(`<div class="kokd-me-i"><span>${esc(place.n)}까지</span><b>${txt}</b>${by === 'c' ? `<small>직선 ${km(self[9], place.ll).toFixed(1)}km · 출근 시간 어림</small>` : ''}</div>`);
        const r = me.querySelector<HTMLAnchorElement>('[data-route]')!; r.hidden = false; r.href = routeLinks(`${root.dataset.sg} ${name}`, place.n).kakao;
        // 둘이 살아요: 함께 사는 사람이 오가는 곳(to2, 2026-12-03 버그 5). 시간 한 줄만
        const to2 = P.get('to2') ?? '';
        let p2: { n: string; ll: [number, number] } | null = null;
        if (to2[0] === 'd') { const x = rows.d.find((y) => y[0] === to2.slice(1)); if (x?.[9]) p2 = { n: x[1], ll: x[9] }; }
        if (to2[0] === 's' && g) { const [nm, lat] = to2.slice(1).split('@'); const x = g.s.find((y) => y[0] === nm && y[2].toFixed(3) === lat); if (x) p2 = { n: `${x[0]}역`, ll: [x[2], x[3]] }; }
        const am2 = !p2 && to2.match(/^a(-?\d+\.\d+),(-?\d+\.\d+),(.+)$/); if (am2) p2 = { n: am2[3], ll: [Number(am2[1]), Number(am2[2])] };
        if (p2) {
          let t2 = '';
          if (to2 === `d${code}`) t2 = '이 동네 안';
          else if (by === 'c') { const [a, b] = carMin(self[9], p2.ll); t2 = a === b ? `자차 약 ${a}분` : `자차 ${a}~${b}분`; }
          else if (g) { const x = bus ? fromPlaceTransit(g, bus, p2.ll)(self[9]) : null; const y = x && x.min !== null ? x : null; if (y) t2 = y.walk ? `걸어서 ${Math.max(1, y.min)}분` : `${modeLabel(y.mode)} ${y.min}분`; else { const z = fromPlace(g, p2.ll)(self[9]); t2 = z.min === null ? `가까운 역 ${z.near}km` : z.walk ? `걸어서 ${Math.max(1, z.min)}분` : `지하철 ${z.min}분`; } }
          if (t2) lines.splice(1, 0, `<div class="kokd-me-i"><span>${esc(p2.n)}까지 <small>같이 사는 사람</small></span><b>${t2}<small>어림</small></b></div>`);
        }
      }
    }
    me.querySelector('.kokd-me-t')!.textContent = '내 조건으로';
    paint();
  }).catch(() => { toast('내 조건 숫자를 불러오지 못했어요. 잠시 뒤 다시 시도해 주세요.'); });
}

/** '이 동네 집 구경하기'(2026-12-02 B안): 동네 찾기 조건(ht·k·dep·mon)을 전월세 화면의 유형(t)·가격 범위(pj 또는 pd·pm)로 바꿔 넘긴다.
 *  동네 찾기 조건(to·by·pr…)도 그대로 붙여 그 화면의 '바꾸기'가 동네 찾기로 돌아오게. 원룸·다가구는 건물별 자료가 없어 카드를 숨긴다 */
/** 오늘 우리 동네(2026-12-03 사용자 시안 A): 이 동이 우리 동네인 기기에서만 맨 위 블록을 보이고, 출퇴근·집값·집 구경은 둘러보기 아래로 내린다.
 *  우리 동네에서 빼면 원래 순서로 되돌린다. 약국은 공개 운영시간으로 지금 여는 곳(동 가운데 1km 안) */
let pharmP: Promise<[number, number, string, string, string, string, string, number][]> | null = null;
function todayMine(root: HTMLElement) {
  const box = root.querySelector<HTMLElement>('[data-today]'), below = root.querySelector<HTMLElement>('[data-mine-below]');
  if (!box || !below) return;
  const moved = [root.querySelector<HTMLElement>('[data-ask]'), root.querySelector<HTMLElement>('#kokd-pr')?.closest('section') ?? null, root.querySelector<HTMLElement>('[data-home]')].filter((x): x is HTMLElement => !!x);
  const marks = moved.map((el) => { const m = document.createComment('mine-spot'); el.before(m); return m; });
  let filled = false;
  const fill = () => {
    if (filled) return; filled = true;
    const now = kstNow(), day = todayKey(now);
    const t = box.querySelector('[data-today-t]'); if (t) t.textContent = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: 'long', day: 'numeric', weekday: 'long', hour: 'numeric', minute: '2-digit' }).format(new Date());
    const last = box.querySelector<HTMLElement>('[data-today-last]');
    if (last) { const hol = day !== 'weekday' && last.dataset.hol; last.querySelector('b')!.textContent = (hol || last.dataset.wk) ?? ''; const b2 = last.querySelector('.v2 b'); if (b2) b2.textContent = (day !== 'weekday' && last.dataset.hol2 ? last.dataset.hol2 : last.dataset.wk2) ?? ''; (last.querySelector('[data-l]') ?? last.querySelector('.l'))!.textContent = hol ? '오늘 집 앞 역 막차(휴일 시간표)' : '오늘 집 앞 역 막차'; }
    const le = box.querySelector<HTMLElement>('[data-today-lease] .v'), lend = getLease();
    if (le && lend) { const p = leasePlan(lend, new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10)); le.textContent = p.phase === 'window' ? `지금 '2년 더' 말할 수 있는 기간 · ${dot(p.close)}까지` : p.phase === 'before' ? `만기 ${dot(p.end)} · ${dot(p.open)}부터 '2년 더' 말할 수 있어요` : p.phase === 'quiet' ? `만기 ${dot(p.end)} · 약 ${p.monthsLeft}달 남았어요` : `만기 ${dot(p.end)} 지났어요`; }
    const ph = box.querySelector<HTMLElement>('[data-today-ph]');
    const c = JSON.parse(box.dataset.center || 'null') as [number, number] | null;
    if (!ph || !c) return;
    const m = (lat: number, lng: number) => Math.hypot((lat - c[0]) * 111_000, (lng - c[1]) * 111_000 * Math.cos((c[0] * Math.PI) / 180));
    pharmP ??= get('/geo/pharmacy.json');
    pharmP.then((rows) => {
      const open = rows.map((r) => ({ r, d: m(r[0], r[1]) })).filter(({ r, d }) => d <= 1000 && (r[7] === 1 || isOpenNow(hoursFromCol(r[6]), now) === true)).sort((a, b) => a.d - b.d);
      const l = ph.querySelector('.l')!, v = ph.querySelector('.v')!;
      ph.hidden = false;
      if (!open.length) { l.textContent = '지금 여는 약국'; v.textContent = '동 가운데 1km 안에는 지금 여는 곳이 없어요'; return; }
      const f = open[0], until = f.r[7] === 1 ? '24시간' : closesAt(hoursFromCol(f.r[6]), now);
      l.textContent = `지금 여는 약국 · 1km 안 ${open.length}곳`;
      v.innerHTML = `${esc(f.r[2])}<s> · 걸어서 약 ${Math.max(1, Math.round(f.d / 67))}분${until ? ` · ${esc(until)}` : ''}</s>`;
    }).catch(() => { pharmP = null; });
  };
  const paint = () => {
    const on = isMyDongPage();
    box.hidden = !on;
    if (on) { fill(); for (const el of moved) below.before(el); }
    else moved.forEach((el, i) => marks[i].after(el));
  };
  paint();
  const ac = new AbortController();
  document.addEventListener('dnkk:mydong', () => { if (!root.isConnected) { ac.abort(); return; } paint(); }, { signal: ac.signal });
}

/** 지금 신청할 수 있는 무료 프로그램(2026-12-03 사용자 'ㅇㅇ'): 서울 구 단위, 마감 지난 줄은 여기서 한 번 더 거른다.
 *  한 줄 = 마감이 가장 가까운 것. '모두 보기': PC는 그 자리에서 펼치고, 폰은 전체 화면 목록(뒤로 가기로 닫힘) */
function progLine(box: HTMLElement) {
  const li = box.querySelector<HTMLElement>('[data-today-prog]'), list = box.querySelector<HTMLElement>('[data-today-prog-list]');
  if (!li || !list) return;
  const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  const far = new Date(Date.now() + (9 * 3600e3) + 180 * 86400e3).toISOString().slice(0, 10);
  const rows = (JSON.parse(li.dataset.rows || '[]') as [string, string, string, string, string][]).filter((r) => r[2] >= today);
  if (!rows.length) { li.hidden = true; list.hidden = true; return; }
  const gu = li.dataset.gu ?? '';
  const when = (d: string) => (d > far ? '상시 신청' : `${+d.slice(5, 7)}월 ${+d.slice(8, 10)}일까지 신청`);
  li.querySelector('.l')!.textContent = `${gu}에서 지금 신청할 수 있는 무료 프로그램 · ${rows.length}개`;
  li.querySelector('.v')!.innerHTML = `${esc(rows[0][0])}<s> · ${esc(when(rows[0][2]))}</s>`;
  li.hidden = false;
  const items = rows.map(([n, pl, d, who, u]) => `<li><a href="${esc(u)}" target="_blank" rel="noopener"><span class="n">${esc(n)}</span><span class="m">${esc(pl)}${pl ? ' · ' : ''}<b>${esc(when(d))}</b>${who ? ` · ${esc(who)}` : ''}</span><span class="sr-only">(서울시 예약, 새 창)</span></a></li>`).join('');
  const src = `<p class="src">매주 새로 받아요. 신청은 서울시 예약 화면에서 해요.</p>`;
  const btn = li.querySelector<HTMLButtonElement>('button')!;
  const pc = matchMedia('(min-width: 1024px)');
  let sheet: HTMLElement | null = null;
  const closeSheet = () => { sheet?.remove(); sheet = null; btn.setAttribute('aria-expanded', 'false'); btn.focus(); };
  btn.onclick = () => {
    if (pc.matches) {
      const open = list.hidden; list.hidden = !open;
      if (open) list.innerHTML = `<ul>${items}</ul>${src}`;
      btn.setAttribute('aria-expanded', String(open)); btn.textContent = open ? '접기 ⌃' : '모두 보기 ›';
      return;
    }
    sheet = document.createElement('div');
    sheet.className = 'kokd-prog-full'; sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-modal', 'true'); sheet.setAttribute('aria-labelledby', 'kokd-prog-h');
    const dn = document.querySelector('h1')?.textContent?.trim() || '뒤로';
    sheet.innerHTML = `<button type="button" class="bk">‹ ${esc(dn)}</button><h2 id="kokd-prog-h">${esc(gu)}에서 지금 신청할 수 있는<br>무료 프로그램 ${rows.length}개</h2><p class="sub">신청 마감이 가까운 순서예요</p><ul>${items}</ul>${src}`;
    document.body.appendChild(sheet); btn.setAttribute('aria-expanded', 'true');
    history.pushState({ kkProg: 1 }, '');
    sheet.querySelector<HTMLButtonElement>('.bk')!.onclick = () => history.back();
    sheet.querySelector<HTMLButtonElement>('.bk')!.focus();
    sheet.addEventListener('keydown', (e) => { if (e.key === 'Escape') history.back(); });
    addEventListener('popstate', closeSheet, { once: true });
  };
}

/** '우리 동네로'(2026-12-03 시안 2): 사는 동 하나를 이 기기에. 다시 누르면 풀린다. 다른 동이 우리 동네였으면 이 동으로 바뀐다 */
function mineBtn(root: HTMLElement, code: string, name: string) {
  const b = root.querySelector<HTMLButtonElement>('[data-mine]');
  if (!b || !code) return;
  const label = b.querySelector('span')!;
  const paint = () => { const on = getMyDong()?.code === code; b.setAttribute('aria-pressed', String(on)); label.textContent = on ? '우리 동네' : '우리 동네로'; };
  paint();
  b.addEventListener('click', () => {
    const was = getMyDong();
    if (was?.code === code) { if (setMyDong(null)) toast(`${name}${josa(name, '을', '를')} 우리 동네에서 뺐어요. 첫 화면은 처음 모습으로 열려요.`); }
    else if (!setMyDong({ code, name, href: location.pathname })) { toast('이 브라우저에서는 저장할 수 없어요. 사생활 보호 창이면 일반 창에서 해 주세요.'); return; }
    else toast(was ? `우리 동네를 ${name}${josa(name, '으로', '로')} 바꿨어요. 다음부터 첫 화면이 ${name}에서 열려요.` : `다음부터 첫 화면이 ${name}에서 열려요. 다시 누르면 풀려요.`);
    paint();
  });
}

function homeLink(root: HTMLElement, P: URLSearchParams) {
  const a = root.querySelector<HTMLAnchorElement>('[data-home]');
  if (!a) return;
  const ht = (['v', 'o', 'a', 'h'].includes(P.get('ht') ?? '') ? P.get('ht') : a.dataset.ht || 'v') as KokType;
  if (ht === 'h') { a.hidden = true; return; }
  const k = P.get('k') === 'j' ? 'j' : 'w', dep = Number(P.get('dep')) || 0, mon = Number(P.get('mon')) || 0;
  const q = new URLSearchParams(P);
  q.set('home', '1');
  if (ht === 'a') q.delete('t'); else q.set('t', ({ v: 'villa', o: 'officetel' } as const)[ht]);
  if (dep && k === 'j') q.set('pj', `0-${dep}`);
  if (dep && k === 'w') { q.set('pd', `0-${dep}`); if (mon) q.set('pm', `0-${mon}`); }
  a.href = `${a.getAttribute('href')!.split('?')[0]}?${q}`;
  const s = a.querySelector('[data-home-s]');
  const tn = TN[ht], obj = ht === 'o' ? '을' : '를';
  if (s && dep) s.textContent = `${k === 'j' ? `전세 ${won(dep)}` : `월세 ${won(dep)}${mon ? ` / ${mon}만` : ''}`} 안쪽에 계약됐던 ${tn}${obj} 지도에서 보여 줘요`;
  else if (s) s.textContent = `이 동네에서 계약됐던 ${tn}${obj} 지도에서 보여 줘요`;
  // 전월세 화면의 유형·전세/월세는 html[data-rt][data-rk]와 저장값으로 정해진다(BaseLayout 머리, soft-nav로 가도 같게)
  a.addEventListener('click', () => {
    const d = document.documentElement; d.dataset.rt = ht; d.dataset.rk = k;
    try { localStorage.setItem('dnkk:rm:v1', ht + k); } catch { /* 이번 화면만 */ }
  });
}

/** 집값 ↔ 걸어서 둘러보기(2026-12-01 사용자 '지도로 보여 줄 수 있으면 지도로'): 지도 핀을 바꾼다. 들어올 때는 늘 집값 */
function tourSeg(root: HTMLElement) {
  const seg = root.querySelector<HTMLElement>('[data-tour-seg]');
  if (!seg) return;
  const pts = JSON.parse(seg.dataset.pts || '[]') as TourPt[], shop = JSON.parse(seg.dataset.shopPts || '[]') as TourPt[], center = JSON.parse(seg.dataset.center || 'null') as [number, number] | null;
  const lines = JSON.parse(seg.dataset.lines || '[]') as [number, number][][];
  const btns = [...seg.querySelectorAll<HTMLButtonElement>('[data-seg]')];
  // 집값 | 생활 가게(종류마다 가장 가까운 곳, 가깝게 확대) | 천·공원·볼거리(천 물길 띠와 함께)
  const set = (k: string) => {
    btns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.seg === k)));
    if (k !== 'price') document.dispatchEvent(new CustomEvent('sheet:to', { detail: 'half' })); // 폰: 지도가 보이게
    const name = root.dataset.name;
    setTour(k === 'life' ? { pts: shop, center: center ?? undefined, maxZoom: 17, label: `${name} 생활 가게` } : k === 'tour' ? { pts, lines, center: center ?? undefined, label: `${name} 걸어서 둘러보기` } : null);
    announce(k === 'life' ? `지도에 종류마다 가장 가까운 생활 가게 ${shop.length}곳을 보여 줘요. 가격 카드는 잠시 숨겨요.` : k === 'tour' ? `지도에 걸어서 15분 안 ${pts.length}곳을 보여 줘요. 가격 카드는 잠시 숨겨요.` : '지도에 집값을 다시 보여 줘요.');
  };
  btns.forEach((b) => b.addEventListener('click', () => set(b.dataset.seg ?? 'price')));
  mapSeg(seg, btns, root);
}

// 지도에 보일 것은 지도 위에(2026-12-02 사용자 A안 '이런 지도 필터들은 지도로 이동'): 목록의 탭은 숨기고, 같은 세 칸을 지도 왼쪽 위 흰 판(지도 도구와 같은 모양)으로.
// 누르면 목록 쪽 원래 버튼을 눌러 한 곳에서만 상태를 바꾼다. 동 화면을 떠나면 지도에서 뗀다
function mapSeg(seg: HTMLElement, btns: HTMLButtonElement[], root: HTMLElement) {
  document.querySelector('.kd-mseg')?.remove(); document.querySelector('.kd-mlegend')?.remove(); document.querySelector('.kd-mkbar')?.remove(); document.querySelector('.kd-mkp')?.remove();
  const box = document.createElement('div');
  box.className = 'leaflet-control mv-seg kd-mseg'; box.setAttribute('role', 'group'); box.setAttribute('aria-label', '지도에 보일 것'); box.dataset.l = '보기';
  // 합친 동네 지도 4단계(설계도 0-2, 2026-12-07): 동 화면도 같은 묶음 칩 줄. 처음엔 [집값 · 생활 가게 · 오가기 · 아플 때 · 아이 · 산책·운동 · 주차·화장실],
  // 묶음을 누르면 같은 줄이 '‹ 묶음 · 층'으로. 이 동의 층(출근 선·막차 역·밤에 여는 곳·산책길)은 하루 카드 '지도' 버튼(day-map.ts)을 대신 눌러 한 곳에서만 상태를 바꾸고,
  // 장소 층(약국 등)은 이 시·군·구의 옛 주소로 간다. 없는 층의 칩은 두지 않는다
  const D = document.documentElement;
  const legend = document.createElement('span');
  legend.className = 'kd-mlegend';
  legend.textContent = '최근 1년'; // 종류·전세/월세는 아래 종류 칩이 말한다
  // 종류·전세/월세 칩(2026-12-07 사용자 전체 점검 결정 1번 추천대로): 동 화면 집값 숫자(재계약·사면·한 달 집값·건물 나이·옆 동네)는 모두 지도에서 고른 이 종류 하나를 따른다.
  // 숫자 줄은 종류마다 다 그려 두고 html[data-rt][data-rk]로 하나만 보여서(CSS .rm-vj…) 바꿔도 다시 그리지 않는다. 고른 값은 집값 화면과 같은 저장값(dnkk:rm:v1).
  // 자리: 묶음 칩 줄 바로 아래 작은 판 하나(집값 층일 때만). 누르면 그 아래 작은 판에서 이 동에 거래 있는 종류·전세/월세를 고른다
  const n = (root.dataset.rtN ?? '').split(',').map(Number), order = ['v', 'o', 'a', 'h'] as const;
  const kinds = order.filter((t, i) => (n[i] ?? 0) > 0 && (t !== 'h' || D.dataset.hh === '1'));
  const kbar = document.createElement('div'); kbar.className = 'leaflet-control kd-mkbar';
  const kb = document.createElement('button'); kb.type = 'button'; kb.className = 'kd-mkind'; kb.setAttribute('aria-expanded', 'false'); kb.setAttribute('aria-controls', 'kd-mkp');
  kbar.append(kb);
  const pop = document.createElement('div'); pop.className = 'leaflet-control kd-mkp'; pop.id = 'kd-mkp'; pop.hidden = true;
  pop.innerHTML = `<div class="kd-mkg" role="group" aria-label="집 종류">${kinds.map((t) => `<button type="button" data-kt="${t}">${esc(TN[t])}</button>`).join('')}</div><div class="kd-mkg" role="group" aria-label="전세·월세"><button type="button" data-kk="j">전세</button><button type="button" data-kk="w">월세</button></div>`;
  const paintKind = () => {
    const rt = (D.dataset.rt ?? 'a') as KokType, rk = D.dataset.rk === 'j' ? 'j' : 'w';
    kb.innerHTML = `<span>${esc(TN[rt] ?? '아파트')} ${rk === 'w' ? '월세' : '전세'}</span><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>`;
    kb.setAttribute('aria-label', `지도와 이 화면 집값 숫자: ${TN[rt] ?? '아파트'} ${rk === 'w' ? '월세' : '전세'}. 눌러서 바꾸기`);
    pop.querySelectorAll<HTMLButtonElement>('[data-kt]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.kt === rt)));
    pop.querySelectorAll<HTMLButtonElement>('[data-kk]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.kk === rk)));
  };
  const open = (y: boolean) => { pop.hidden = !y; kb.setAttribute('aria-expanded', String(y)); };
  kb.addEventListener('click', (e) => { e.stopPropagation(); open(pop.hidden === true); });
  pop.addEventListener('click', (e) => {
    e.stopPropagation();
    const b = (e.target as Element).closest<HTMLButtonElement>('[data-kt], [data-kk]');
    if (!b) return;
    if (b.dataset.kt) D.dataset.rt = b.dataset.kt; else D.dataset.rk = b.dataset.kk!;
    rtBack = null; // 사람이 고른 종류는 떠날 때 되돌리지 않는다
    try { const v = `${D.dataset.rt}${D.dataset.rk}`; if (v === 'aw') localStorage.removeItem('dnkk:rm:v1'); else localStorage.setItem('dnkk:rm:v1', v); } catch { /* 이번 화면만 */ }
    paintKind();
    document.dispatchEvent(new CustomEvent('rent:mode'));
    announce(`지도와 이 화면 집값 숫자를 ${TN[(D.dataset.rt ?? 'a') as KokType]} ${D.dataset.rk === 'j' ? '전세' : '월세'}로 바꿨어요.`);
  });
  const outside = (e: Event) => { if (!pop.hidden && !pop.contains(e.target as Node) && !kb.contains(e.target as Node)) open(false); };
  const esc2 = (e: KeyboardEvent) => { if (e.key === 'Escape' && !pop.hidden) { open(false); kb.focus(); } };
  document.addEventListener('click', outside); document.addEventListener('keydown', esc2);
  document.addEventListener('rent:mode', paintKind);
  paintKind();
  // 집값 층이고 기준 글자가 집값 것일 때만(하루 카드 '지도'·내 월세와 견주기가 글자를 바꾸면 지도 숫자가 시세가 아니라 잠시 숨김)
  let kbWant = true;
  const kbShow = () => { kbar.hidden = !kbWant || legend.hidden || kinds.length === 0 || legend.textContent !== '최근 1년'; if (kbar.hidden) open(false); };
  new MutationObserver(kbShow).observe(legend, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
  let tools: Record<string, string> = {};
  try { tools = JSON.parse(seg.dataset.tools || '{}'); } catch { /* 링크 없이 */ }
  const DLAY: Record<string, [string, string][]> = { go: [['am', '출근'], ['night', '막차']], sick: [['sick', '밤에 여는 곳']], kid: [['kid', '가까운 곳']], walk: [['wkd', '산책길']], news: [['news', '이 동네 소식']] };
  const dbtn = (k: string) => document.querySelector<HTMLButtonElement>(`[data-dday] [data-dmap="${k}"]:not([hidden])`);
  const dOn = () => document.querySelector<HTMLElement>('[data-dday] [data-dmap][aria-pressed="true"]')?.dataset.dmap ?? null;
  const lays = (g: string) => (DLAY[g] ?? []).filter(([k]) => dbtn(k));
  const links = (g: string) => MAP_GROUPS.find((x) => x.k === g)!.layers.filter((l) => l.tool && tools[l.tool]);
  let grp = 'top';
  const paint = () => {
    const segOn = btns.find((b) => b.getAttribute('aria-pressed') === 'true')?.dataset.seg ?? 'price', on = dOn();
    if (grp === 'top') {
      box.innerHTML = btns.map((b) => `<button type="button" data-kseg="${b.dataset.seg}" aria-pressed="${!on && b.dataset.seg === segOn}">${groupIcon(b.dataset.seg === 'life' ? 'shop' : 'rent')}${esc(b.textContent ?? '')}</button>`).join('')
        + MAP_GROUPS.filter((g) => g.k !== 'see').map((g) => (lays(g.k).length ? `<button type="button" data-kgrp="${g.k}" aria-pressed="false">${groupIcon(g.k)}${g.label}</button>` : links(g.k).length ? `<a href="${esc(tools[links(g.k)[0].tool!])}">${groupIcon(g.k)}${g.label}</a>` : '')).join('');
      box.setAttribute('aria-label', '지도에 보일 것');
    } else {
      const g = MAP_GROUPS.find((x) => x.k === grp)!;
      box.innerHTML = `<button type="button" class="kd-gback" data-kgrp="top" aria-label="묶음 다시 고르기"><span aria-hidden="true">‹</span></button><b class="kd-gname">${groupIcon(g.k)}${g.label}</b>`
        + lays(grp).map(([k, t]) => `<button type="button" data-kday="${k}" aria-pressed="${on === k}">${t}</button>`).join('')
        + links(grp).map((l) => `<a href="${esc(tools[l.tool!])}">${l.label}</a>`).join('');
      box.setAttribute('aria-label', `${g.label}에서 볼 것`);
    }
    box.append(legend);
    legend.hidden = grp === 'top' ? !!on || segOn !== 'price' : !on || legend.dataset.dayOrig === undefined; // 층 설명이 없는 층(산책길)에 집값 기준 글자가 남지 않게
    kbWant = grp === 'top' && !on && segOn === 'price'; kbShow();
  };
  paint();
  const evChip = funnel(); // 칩 줄을 써 본 횟수만
  box.addEventListener('click', (e) => {
    if ((e.target as Element).closest('button, a')) evChip('chip');
    const t = e.target as Element, focus = (sel: string) => (box.querySelector<HTMLElement>(sel) ?? box.querySelector<HTMLElement>('button'))?.focus({ preventScroll: true });
    const ks = t.closest<HTMLElement>('[data-kseg]'), kg = t.closest<HTMLElement>('[data-kgrp]'), kd = t.closest<HTMLElement>('[data-kday]');
    if (!ks && !kg && !kd) return;
    e.stopPropagation();
    if (ks) { const on = dOn(); if (on) dbtn(on)?.click(); btns.find((b) => b.dataset.seg === ks.dataset.kseg)?.click(); paint(); focus('[aria-pressed="true"]'); return; }
    if (kg) {
      const on = dOn();
      if (kg.dataset.kgrp === 'top') { if (on) dbtn(on)?.click(); btns.find((b) => b.dataset.seg === 'price')?.click(); grp = 'top'; }
      else { grp = kg.dataset.kgrp!; const first = lays(grp)[0]?.[0]; if (first && on !== first) dbtn(first)?.click(); } // 묶음의 첫 층을 바로 켠다
      paint(); focus('[aria-pressed="true"]'); return;
    }
    if (kd && dOn() !== kd.dataset.kday) { dbtn(kd.dataset.kday!)?.click(); paint(); focus('[aria-pressed="true"]'); }
  });
  // 하루 카드 '지도' 버튼이나 다른 층에서 바뀌면 칩 줄도 따라간다(한 곳의 상태)
  const sync = () => setTimeout(() => { if (!box.isConnected) return; const on = dOn(); const g = on ? Object.keys(DLAY).find((k) => DLAY[k].some(([d]) => d === on)) : null; if (g) grp = g; else if (grp !== 'top' && !on) grp = 'top'; paint(); }, 0);
  document.addEventListener('map:tour', sync);
  ['mousedown', 'dblclick', 'touchstart', 'wheel'].forEach((t) => box.addEventListener(t, (e) => e.stopPropagation(), { passive: true }));
  const put = (tries = 0) => {
    const at = document.querySelector('.map-canvas .leaflet-top.leaflet-left');
    if (at) { at.prepend(box); box.after(kbar); kbar.after(pop); seg.dataset.onMap = '1'; return; }
    if (tries < 40) setTimeout(() => put(tries + 1), 150);
  };
  put();
  const off = () => { if (document.documentElement.dataset.kokd === '1' && document.body.contains(seg)) return; box.remove(); legend.remove(); kbar.remove(); pop.remove(); document.removeEventListener('click', outside); document.removeEventListener('keydown', esc2); document.removeEventListener('rent:mode', paintKind); document.removeEventListener('dnkk:swap', off); document.removeEventListener('map:tour', sync); };
  document.addEventListener('dnkk:swap', off);
}

/** 이 동에 거래가 없는 집 종류로 지도가 열리지 않게(2026-12-03 버그 찾기 104번: 송도동이 '빌라 월세'로 열려 숫자가 없었다).
 *  고른 종류 거래가 0건이면 이 화면에서만 거래가 가장 많은 종류로 지도를 보여 주고, 떠나면 되돌린다(저장값은 안 바꿈) */
let rtBack: string | null = null;
function fitRt(root: HTMLElement) {
  const D = document.documentElement.dataset, n = (root.dataset.rtN ?? '').split(',').map(Number), order = ['v', 'o', 'a', 'h'];
  const pref = rtBack ?? D.rt ?? 'a';
  const best = order.map((t, i) => ({ t, n: n[i] ?? 0 })).filter((x) => x.n > 0 && x.t !== 'h').sort((a, b) => b.n - a.n)[0];
  const want = n.length < 4 || (n[order.indexOf(pref)] ?? 0) > 0 || !best ? pref : best.t;
  rtBack = want === pref ? null : pref;
  if (D.rt === want) return;
  D.rt = want;
  document.dispatchEvent(new CustomEvent('rent:mode'));
}
// 동 화면도 '최근 본 곳'에 남긴다(PlaceBar와 같은 dnkk:recent:v1 모양). 이사 준비하는 사람은 동 화면을 여러 개 본다(개선 9·버그 47)
function saveRecent() {
  const nm = document.querySelector('.kokd-name')?.textContent?.trim();
  if (!nm) return;
  try {
    const KEY = 'dnkk:recent:v1', h = location.pathname;
    const a = (JSON.parse(localStorage.getItem(KEY) || '[]') as { h?: string }[]).filter((x) => x && x.h !== h);
    const tt = document.title.split(' 동네 정리')[0], p = tt.endsWith(nm) ? tt.slice(0, -nm.length).trim() : ''; // 같은 이름 동(중동 등)을 가르는 '마포구'
    a.unshift({ l: nm, h, lv: 2, t: 'kok', m: '동 화면', ...(p ? { p } : {}) } as never);
    localStorage.setItem(KEY, JSON.stringify(a.slice(0, 12)));
  } catch { /* 저장 못 해도 그만 */ }
}
export function initKokDong() {
  onPage(() => {
    const root = document.getElementById('kokd');
    if (!root && rtBack != null) { document.documentElement.dataset.rt = rtBack; rtBack = null; document.dispatchEvent(new CustomEvent('rent:mode')); }
    // 지도가 옆 동으로 따라갈 때 전월세 화면 대신 콕보기 동 페이지로(map/rent.ts sync)
    if (root) document.documentElement.dataset.kokd = '1'; else delete document.documentElement.dataset.kokd;
    if (root && !root.dataset.ready) { saveRecent(); mount(root); }
  });
}

/** 집값 막대 전세 ↔ 월세(2026-12-02 그래프): 두 막대 묶음 중 하나만 보인다 */
function kcToggle(root: HTMLElement) {
  const g = root.querySelector<HTMLElement>('[data-kc-tg]');
  if (!g) return;
  g.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLButtonElement>('button[data-k]');
    if (!b) return;
    g.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    root.querySelectorAll<HTMLElement>('[data-kc-k]').forEach((x) => { x.hidden = x.dataset.kcK !== b.dataset.k; });
  });
}
