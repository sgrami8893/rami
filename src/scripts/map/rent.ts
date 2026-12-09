// 전월세 지도 v2(2026-11-26 '지도도 처음부터, 가장 편하게').
// 2026-11-30 사용자 '클릭은 너무 불편, 줌에 따라 자연스럽게 접히고 펼쳐져야': 무엇을 보여 줄지는 확대 단계가 정한다(vl).
//   멀리 = 시·군·구 가격, 가까이(Z_DONG~) = 화면 안 모든 동 가격, 더 가까이(Z_BLD~) = 건물 가격. 고른 지역 바깥도 다 보인다.
//   칸을 누르면 그 가운데로 다음 단계만큼 확대. 지도를 옮겨 멈추면 가운데 동네의 페이지로 주소·시트가 따라간다(quiet soft-nav).
// 아래는 예전(초점이 단계를 정하던 때) 설명: 초점은 이제 '페이지(시트·주소)'와 처음 화면 위치만 정한다.
// - 처음(/, /rent/): 수도권 시·군·구 전부를 중위값 색 + '마포구 2.1억' 라벨
// - 시·도(/rent/seoul/): 그 시·도의 시·군·구만 색·라벨, 바깥은 흐린 회색(눌러서 이동 가능)
// - 시·군·구(/rent/seoul/mapo/): 그 시·군·구의 동만 색·라벨, 이웃 시·군·구는 흐린 회색
// - 동(/rent/seoul/mapo/망원동/): 위와 같고 그 동만 진한 테두리. '건물별 거래' 탭을 열면 건물 점을 찍는다
// 색은 따뜻한 한 방향 6단계, 거래 30건 미만·값 없음은 연회색 '거래 적음'. 라벨은 흰 알약(색만으로 정보를 주지 않음), 겹치면 거래 적은 쪽을 숨긴다.
// '내 예산' 결과가 있으면(rent:budget) 처음 화면의 시·군·구를 예산 안 동네 수로 칠한다.
// 사실 숫자만(중위값·건수), 위험·안전 판정 없음. 화면에 넣는 글자는 textContent·esc()만.
import { dv } from '../dv.ts';
import type * as Leaflet from 'leaflet';
import { kk } from './log.ts';
import { mountTour } from './tour.ts';
import { mountPubRent } from './pubrent.ts';
import { createMap, releaseMap, holdPins, holdRecent, placeLabels, esc, LG, meIcon, reduced, inPoly, syncLevel, watchTouch, SYNC_Z, DONG_CARD_Z, edgeStyle, lineStyle, flashArea, selTint, flyNext, repPin } from './base.ts';
import { arm, growLine } from './motion.ts';
import { meHeld } from '../geo-hold.ts';
import * as pin from './pin-card.ts';
import { openStack, closeStack, shortNames } from './stack-pick.ts';
import type { Ctx, Focus, Layer, Pick } from './shell.ts';
import { rentMode, T_NAME } from '../v2-rent-mode.ts';
import { announce } from '../copy.ts';
import { toast, netFail, josa } from '../ui/toast.ts';
import { makeOutlines } from './outlines.ts';
import { current as currentBudget, judge, loadIndex, type Budget } from '../rent-budget-core.ts';
import { priceOk, priceRange } from '../rent-filter.ts';
import { m2py, m2pySay } from '../../lib/pyeong.ts';

type M = (number | null)[];
// '1년 변화' 보기(2026-11-30, html[data-rc="1"]): ch = [빌라 전세, 빌라 월세, 오피스텔 …, 아파트 …] 최근 12개월 중위 vs 그 전 12개월(%).
// 색은 판정 없는 두 색(내림 = 모래색, 오름 = 자두색) + 가운데 회색(±2% 안쪽). 빨강·초록·파랑 쓰지 않음.
const chgOn = () => document.documentElement.dataset.rc === '1' && !rnOn() && !slOn();
// '매매' 보기(2026-12-04 설계도 5단계, html[data-rs="1"]): 조건 칩 [전세|월세|매매]. sl = [빌라, 오피스텔, 아파트] 최근 12개월 매매 중위(만원), 건물 알약은 최근 매매가.
// 원룸·다가구는 매매 자료가 없다. 재계약·1년 변화와 함께 켜지지 않는다
const slOn = () => document.documentElement.dataset.rs === '1';
// '재계약' 보기(2026-12-04 사용자 시안 2 '시세 / 재계약', html[data-rr="1"]): rn = 같은 집 재계약 오른 폭 가운데 값(%), 10건 안 되면 null.
// 판정 색 없이 숫자만, 건물 단계 없음(건물별 재계약 자료 없음). 1년 변화와 함께 켜지지 않는다
const rnOn = () => document.documentElement.dataset.rr === '1' && !slOn();
// 동네 비교(2026-11-30 사용자 '더 직관적이어야'): /rent/compare/ 화면에선 동 칸을 누르면 확대 대신 비교에 더하고(rent:cmp-pick), 고른 동은 번호 표시.
// 지도를 움직여도 동 화면으로 바뀌지 않는다(sync 멈춤). html[data-cmp="1"], 고른 코드는 html[data-cmp-pick="코드,코드"]
const cmpOn = () => document.documentElement.dataset.cmp === '1';
const cmpPick = () => (document.documentElement.dataset.cmpPick ?? '').split(',').filter(Boolean);
// 동네 콕보기(/kok/, 2026-12-01): html[data-kok="1"]. 예산 안 거래가 없는 동은 회색·이름표 없음, 동 칸을 누르면 그 동 카드(kok:pick).
// 지도를 움직이면 범위를 알려 목록이 따라온다(kok:bounds). 지도가 동 화면으로 따라가지 않는다(sync 멈춤). 담은 동은 html[data-kok-pick]
const kokOn = () => document.documentElement.dataset.kok === '1';
const kokPick = () => (document.documentElement.dataset.kokPick ?? '').split(',').filter(Boolean);
let kokHit: Record<string, number> | null = null;
// 동네 찾기 결과(2026-12-01 다듬기): 동 카드엔 출퇴근 시간(lab), 맨 위 3곳은 번호·강조(top), 출퇴근 곳 핀(dest). 지도로 바로 답이 보이게
type KokInfo = { lab: Record<string, string> | null; top: string[]; dest: { ll: [number, number]; n: string } | null; dest2?: { ll: [number, number]; n: string } | null; only?: Record<string, [number, number, string]>; pts?: Record<string, [number, number, string]>; links?: { from: [number, number]; to: [number, number]; n: string; t: string; i: number }[] };
let kokInfo: KokInfo | null = null;
// 내 월세 기준(2026-12-03, dong-near.ts 'map:myrent'): 동 화면 지도의 동 이름표를 '한 달 +5만'(그 동 같은 집 보통 한 달 값 − 내 값)으로. 동 코드 → 글자, 없으면 '거래 적음'
// 지도가 늦게 뜨면 이미 지나간 알림을 window.kkMyLab에서 읽는다
const W_ML = window as unknown as { kkMyLab?: Record<string, string> | null; kkMyNew?: Record<string, string> | null }; // kkMyNew: 비슷한 새 계약이 올라온 동(2026-12-04 시안 3, '새')
const pct = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : '±'}${Math.abs(v).toLocaleString('ko-KR')}%`;
type SggP = { f: string; nm: string; sd: string; l: [number, number]; n: number; na?: number; nh?: number; h: string | null; m: M; ch?: M; rn?: M; sl?: M };
type DongP = { k: string; c: string; l: [number, number]; n: number; h: string | null; m: M; ch?: M; rn?: M; sl?: M; hb?: [string, number, number | null, number | null, number | null][] };
type Feat<P> = { type: 'Feature'; properties: P; geometry: GeoJSON.Geometry };
type SggFC = { features: Feat<SggP>[]; low: number; breaks: Record<string, number[]> };

/** 첫 화면 범위에서 뺄 먼 섬 지역 */
// 강화군도 서쪽 섬(교동·볼음도)까지 범위가 125.96°라 넣으면 가운데가 서쪽으로 밀려 왼쪽 절반이 바다였다(2026-12-02 점검)
const FAR = new Set(['incheon__ongjin-gun', 'incheon__ganghwa-gun']);
import { eok as short } from '../../lib/money.ts';
const fmt = (v: number, k: 'j' | 'w') => (slOn() ? short(v) : rnOn() ? (v === 0 ? '그대로' : pct(v)) : chgOn() ? pct(v) : k === 'j' ? short(v) : `월 ${v}만`);

export async function mount(ctx: Ctx): Promise<Layer> {
  const { canvas, pane } = ctx;
  const src = canvas.dataset.src || '/geo/rent/';
  const bsrc = canvas.dataset.bsrc || '';
  let focus = (JSON.parse(canvas.dataset.focus || '{}') ?? {}) as Focus; // 비교 화면처럼 초점 없는 화면에서 오면 null
  const [{ L, map }, sgg] = await Promise.all([createMap(canvas), fetch(dv(`${src}sgg.json`)).then((r) => r.json() as Promise<SggFC | null>)]);
  if (ctx.signal?.aborted) return { focus: () => {}, hover: () => {}, resize: () => {}, destroy: () => {} }; // 지도를 받는 사이 이미 떠났으면 그리지 않는다(shell.ts ctx.signal)
  if (!sgg) throw new Error('rent geo missing');
  const emd = new Map<string, Promise<{ features: Feat<DongP>[] } | null>>();
  const loadEmd = (file: string) => {
    if (!emd.has(file)) emd.set(file, fetch(dv(`${src}${encodeURIComponent(file)}.json`)).then((r) => (r.ok ? r.json() : null)).catch(() => { emd.delete(file); netFail(); return null; }));
    return emd.get(file)!;
  };

  // ---- 값·색 ----
  const mode = () => rentMode();
  const idx = () => { const m = mode(); return ({ v: 0, o: 3, a: 6, h: 9 } as const)[m.t] + (m.k === 'j' ? 0 : 1); };
  const metric = () => { const m = mode(); return `${m.t}${m.k}`; };
  // 거래 적음 판정은 보는 세계의 거래 수로(아파트는 na, 2026-11-27 제미나이 13:55)
  const chIdx = () => { const m = mode(); return ({ v: 0, o: 2, a: 4, h: 6 } as const)[m.t] + (m.k === 'j' ? 0 : 1); };
  // 1년 변화는 두 해 모두 30건 이상일 때만 값이 있다(rent-trend.ts YOY_MIN)
  const nOf = (p: { n: number; na?: number; nh?: number }) => { const t = mode().t; return t === 'a' ? p.na ?? 0 : t === 'h' ? p.nh ?? 0 : p.n; };
  const slIdx = () => ({ v: 0, o: 1, a: 2, h: -1 } as const)[mode().t];
  const valueOf = (p: { n: number; na?: number; nh?: number; m: M; ch?: M; rn?: M; sl?: M }) => (slOn() ? (slIdx() < 0 ? null : p.sl?.[slIdx()] ?? null) : rnOn() ? p.rn?.[chIdx()] ?? null : chgOn() ? p.ch?.[chIdx()] ?? null : nOf(p) >= sgg.low ? p.m[idx()] ?? null : null);
  // 가격 필터(2026-11-30 사용자 '가격 필터 내가 설정'): 지금 유형·전월세의 중위값이 범위 밖이면 회색 칸, 이름표 없음(거래 적음과 같은 대접).
  // 월세는 보증금 중위(m[idx+1])와 월세 중위 둘 다 범위 안이어야. 1년 변화 보기에서도 가격 범위는 그대로 적용
  const outOf = (p: { m: M }) => {
    if (!priceRange() || slOn()) return false;
    const v = p.m[idx()]; if (v === null || v === undefined) return false;
    return mode().k === 'j' ? !priceOk(v, null) : !priceOk(p.m[idx() + 1] ?? 0, v);
  };
  const kindLabel = () => { const m = mode(); return `${T_NAME[m.t]} ${slOn() ? '매매' : m.k === 'j' ? '전세' : '월세'}`; };
  const plainK = () => `${kindLabel()} 시세`; // 2026-12-01 쉬운 말: '아파트 전세 중위' → '아파트 전세 시세'

  // ---- 내 예산(처음 화면만) ----
  let budget: Budget | null = currentBudget();
  let counts: Map<string, number> | null = null;
  const loadCounts = async () => {
    if (!budget) { counts = null; return; }
    const ix = await loadIndex(src);
    const c = new Map<string, number>();
    for (const d of ix.d) if (judge(d, ix.low, budget).s === 'ok') c.set(d.f, (c.get(d.f) ?? 0) + 1);
    counts = c;
  };

  // ---- 칸 ----
  const fill = map.getPane('v2-fill') ? 'v2-fill' : undefined;
  // 칸 색칠은 캔버스 한 장에 그린다(2026-11-30 '뚝뚝 끊김': 수백 개 SVG 경로 + 그림자 필터가 끌기·확대 때마다 다시 그려져 느렸다)
  const fillR = L.canvas({ pane: fill, padding: 0.4, tolerance: 2 });
  const sggByF = new Map<string, Leaflet.Path & { feature: Feat<SggP> }>();
  const dongByK = new Map<string, Leaflet.Path & { feature: Feat<DongP> }>();
  let dongLayer: Leaflet.GeoJSON | null = null;
  let dongFile: string | null = null;
  const fileOf = () => (focus.sido && focus.slug ? `${focus.sido}__${focus.slug}` : null);
  const level = () => (focus.dong ? 'dong' : focus.slug ? 'sgg' : focus.sido ? 'sido' : 'home');
  const sidoOf = (f: string) => f.split('__')[0];
  /** 목록 줄의 data-key와 같은 값: 처음 화면은 '시도__시군구', 시·도 화면은 시·군·구 slug */
  const sggKey = (f: string) => (level() === 'home' ? f : f.split('__')[1]);

  const Z_DONG = DONG_CARD_Z, Z_BLD = SYNC_Z.dong, H_DONG = Z_DONG + 1; // 단계 값은 주차장 지도와 같은 것(base.ts)
  // 원룸·다가구는 건물 알약이 없어(지번 일부 비공개) 크게 확대해도 동 단계 그대로: 동 칸 색·가격 이름표가 계속 주인공(2026-12-01)
  // 동네 찾기 전용 지도(2026-12-02 사용자 '동네찾기 전용지도로'): 건물 알약 단계가 없다(누르면 전월세 건물 화면으로 넘어갔다)
  // 동네 찾기 동 화면(html[data-kokd])도 건물 가격 알약 없이 동 단계까지만(2026-12-02 사용자 '추천': 누르면 전월세 메뉴로 넘어가던 것)
  const kokd = () => document.documentElement.dataset.kokd === '1';
  const vl = () => { const z = map.getZoom(); return z >= Z_BLD && mode().t !== 'h' && !kokOn() && !rnOn() ? 'bld' : z >= Z_DONG ? 'dong' : 'sgg'; };
  const dongLayers = new Map<string, Leaflet.GeoJSON>();
  const dongAll = new Map<string, Leaflet.Path & { feature: Feat<DongP> }>(); // `${file}|${동}`
  // 모바일은 칸 색을 절반으로 옅게, 건물 단계에선 색 없이(2026-11-30 '모바일 깔끔하게': 작은 화면에선 가격 글자가 답, 색은 거들기만)
  const mf = () => (LG.matches ? 1 : 0.5);
  // 칸 색칠 없앰(2026-12-01 사용자): 가격 숫자는 카드가 말하니 칸은 옅은 경계선만. 고른 곳·예산 안 곳만 포인트 색으로 살짝 칠한다.
  // 칸은 누를 수 없다(카드만 누름, 2026-12-01 사용자 '클릭도 그냥 카드 클릭으로')
  const edge = edgeStyle; // 모든 지도 같은 경계선(base.ts)
  const tint = (o: number): Leaflet.PathOptions => ({ ...edge(), fillOpacity: o }); // 칠만(경계선은 고른 곳만, 2026-12-01)
  const picked = (): Leaflet.PathOptions => ({ ...edge(), fillOpacity: 0.16 }); // 고른 동은 옅은 칠만(선은 고를 때 한 번 번쩍, flashArea)
  const sggStyle = (p: SggP): Leaflet.PathOptions => {
    // 경계선은 평소 없음(2026-12-01 사용자 '포커스용으로만'): 고른 지역 선은 drawSel이 따로 그린다
    if (budget && level() === 'home' && vl() === 'sgg') return (counts?.get(p.f) ?? 0) > 0 ? tint(0.1) : edge();
    return edge();
  };
  const dongStyle = (p: DongP): Leaflet.PathOptions => {
    // 새 첫 화면(/start/, html[data-kok-line]): 조건에 맞는 동은 경계선을 그린다(2026-12-09 사용자 "레이어가 너무 안 보여, 경계"). 고른 동은 더 굵게. 칠은 옅게만
    if (kokOn() && kokHit && document.documentElement.dataset.kokLine === '1') {
      if (!((kokHit[p.c] ?? 0) > 0)) return edge();
      const on = kokInfo?.top.includes(p.c);
      return { ...edge(), stroke: true, opacity: on ? 1 : 0.8, weight: on ? 3 : 1.6, fillOpacity: on ? 0.16 : 0.08 };
    }
    if (kokOn() && kokHit) return kokPick().includes(p.c) ? picked() : (kokHit[p.c] ?? 0) > 0 ? tint(0.08) : edge();
    if (cmpOn()) return cmpPick().includes(p.c) ? picked() : edge();
    // 고른 동도 평소엔 칠·선 없음: 고를 때 한 번 보여 주고 사라진다(2026-12-01 사용자, drawSel)
    return edge();
  };

  // 강조선(마우스·고른 동): 맨 위 칸에 흰 3px + 그림자. 누를 수 없음
  const lines = L.layerGroup().addTo(map);
  let ghost: Leaflet.Layer | null = null;
  const outline = (g: GeoJSON.Geometry, sel: boolean) => L.geoJSON(g as GeoJSON.GeoJsonObject, { pane: 'v2-line', interactive: false,
    style: lineStyle(sel) });
  // 고른 동·마우스 칸: 검정선 대신 흰 선 + 은은한 그림자(고른 동은 자두색 번짐)로 '떠오른' 느낌(2026-11-26 사용자 '검정 외곽선 구려')

  // 콕콕 마커 v5: 숫자는 크게, 단위(억·만·곳·건)는 작게
  const unit = (t: string) => esc(t).replace(/(억|만|곳|건)/g, '<small>$1</small>');
  // ---- 라벨 ----
  const labels = L.layerGroup().addTo(map);
  let labelItems: { m: Leaflet.Marker; pri: number; w: number; h: number }[] = [];
  // 지역 카드: 이름 + 가격. 지도에서 누를 수 있는 건 카드뿐(2026-12-01 사용자). 누르면 그곳 가운데로 + 다음 단계 확대
  const cardMarker = (ll: [number, number], html: string, lyr: Leaflet.Path | undefined, isDong: boolean, onClick?: () => void) => {
    const m = L.marker([ll[0], ll[1]], { interactive: !!lyr || !!onClick, keyboard: !!lyr || !!onClick, title: '', icon: L.divIcon({ className: 'mv-lbl-wrap', iconSize: [0, 0], html }) });
    if (lyr) {
      m.on('click', (e) => { L.DomEvent.stopPropagation(e); goArea(lyr, isDong); });
      m.on('mouseover', () => { if (!LG.matches) return; const f = (lyr as unknown as { feature: Feat<SggP | DongP> }).feature; showGhost(f.geometry); ctx.hovered(isDong ? (f.properties as DongP).k : sggKey((f.properties as SggP).f)); });
      m.on('mouseout', () => { showGhost(null); ctx.hovered(null); });
    } else if (onClick) m.on('click', (e) => { L.DomEvent.stopPropagation(e); onClick(); });
    return m;
  };
  const addLabel = (ll: [number, number], name: string, val: string | null, pri: number, muted = false, lyr?: Leaflet.Path, isDong = false, sel = false, bg = false, onClick?: () => void, badge = '') => {
    const w = Math.max(name.length, (val ?? '').length) * 13 + 20;
    const m = cardMarker(ll, `<span class="kk-area${muted || !val ? ' is-muted' : ''}${sel ? ' is-sel' : ''}${bg ? ' is-bg' : ''}${val && !muted && !bg ? ' kk-tl' : ''}"><s>${esc(name)}</s>${val ? `<b>${unit(val)}</b>` : ''}${badge ? `<i class="kk-new" aria-label="${esc(badge)}">새</i>` : ''}</span>`, lyr, isDong, onClick);
    m.addTo(labels);
    labelItems.push({ m, pri, w, h: val && !bg ? 46 : 24 });
    return m;
  };
  const layoutLabels = () => {
    const sorted = [...labelItems].sort((a, b) => b.pri - a.pri);
    // 크기는 실제 이름표에서 잰다(2026-12-01 이름표를 키우면서 글자 수 추정이 어긋나 겹쳤다)
    placeLabels(sorted.map((it) => { const pt = map.latLngToContainerPoint(it.m.getLatLng()); const el = it.m.getElement()!; const sp = el?.firstElementChild as HTMLElement | null;
      // '모서리 콕' 카드는 왼쪽 아래 각진 모서리가 지역 가운데라 몸통이 오른쪽 위에 있다
      const h = sp?.offsetHeight || it.h, w = sp?.offsetWidth || it.w; const kok = sp?.classList.contains('kk-tl');
      return { el, x: pt.x + (kok ? w / 2 : 0), y: pt.y - (kok ? h / 2 : 0), w, h }; }).filter((x) => x.el));
  };
  // 확대가 끝난 순간 옛 이름표로 다시 배치하면 일부가 숨었다가 60ms 뒤 새로 그려지며 깜빡였다(2026-12-03 점검) → 다시 그릴 때(drawLabels) 한 번만 배치

  // 원룸·다가구 월세는 보증금이 함께 있어야 뜻이 있다(2026-12-01): '1,000/48만'
  // 보증금은 100만 단위로(2026-12-03 버그 찾기 107번: 짝수 건 가운데 두 값의 평균이 '2,905'처럼 떴다)
  const dw = (dep0: number | null | undefined, mon: number) => { const dep = dep0 == null ? dep0 : Math.round(dep0); return `${dep === null || dep === undefined ? '' : `${short(dep)}/`}월 ${mon}만`; }; // 2026-12-08 검사: '월세 1억/56만'이 월세 1억으로 읽혔다 → 뒤 숫자에 '월'을 붙여 보증금/월세가 갈리게 // 판 목록과 같은 값·같은 모양(보증금에도 '만', 2026-12-08 검사: 지도 4,900/32만 · 목록 4,942만/32만이 달랐다)
  // 월세는 보증금 없이 볼 수 없다(2026-12-03 사용자): 모든 유형 '보증금/월세'
  const valTxt = (p: { m: M }, v: number, k: 'j' | 'w') => (!chgOn() && !rnOn() && !slOn() && k === 'w' ? dw(p.m[idx() + 1], v) : fmt(v, k));
  // 원룸 크기별 카드(건물 단계 거리부터): 동 이름 + 크기별 한 줄씩. 사실 숫자(중위·건수)만
  const addCard = (ll: [number, number], name: string, rows: [string, string][], pri: number, sel: boolean, lyr: Leaflet.Path) => {
    const w = 150, h = 30 + rows.length * 19;
    const m = cardMarker(ll, `<span class="kk-area kk-card${sel ? ' is-sel' : ''}"><s>${esc(name)} 원룸·다가구</s>${rows.map(([a, b]) => `<span class="r"><i>${esc(a)}</i><b>${unit(b)}</b></span>`).join('')}</span>`, lyr, true);
    m.addTo(labels);
    labelItems.push({ m, pri, w, h });
  };
  const drawLabels = () => {
    labels.clearLayers(); labelItems = [];
    if (kokOn() && kokInfo?.only) return; // 담은 동네 나란히: 담은 동네 카드만(kok:info가 따로 그림)
    // 동네 찾기 전용 지도: 결과 전엔 전월세 가격 이름표를 띄우지 않는다. 멀리(시·군·구 단계)선 결과 3곳만(drawKokTop)
    // 고르기 전(2026-12-03 개선 22: 지도가 비어 보였다): 값 없이 이름만 옅게. 시·군·구 단계는 시군구 이름, 가까이는 동 이름
    if (kokOn() && !kokHit) {
      kokTopL.clearLayers();
      // 2026-12-04 사용자 '여기 두 개 핀은 의도인가': 이름만 옅게 띄운 알약이 바탕 지도의 시·군·구·동 이름과 똑같이 두 번 보였다 → 이름만 되풀이하는 이름표는 두지 않는다(설계도 3-11). 경계선은 그대로
      return;
    }
    if (kokOn() && vl() === 'sgg') { drawKokTop(); return; }
    kokTopL.clearLayers();
    const k = mode().k;
    const view = map.getBounds().pad(0.1);
    const inView = (ll: [number, number]) => view.contains([ll[0], ll[1]]);
    if (vl() === 'sgg') {
      // 내 예산으로 찾기 수도권 첫 화면: 서울·인천 구는 좁은 곳에 몰려 이름표가 겹쳐 '성북구 17곳' 하나만 보였다(2026-12-03 버그 찾기 58번).
      // 멀리서는 시 하나로 묶어 '서울 N곳'으로, 누르면 그 시로 다가간다. 가까이(줌 10+)는 구마다
      const GROUP: Record<string, string> = { seoul: '서울', incheon: '인천' };
      const grouped = new Map<string, { n: number; la: number; ln: number; k: number; b: Leaflet.LatLngBounds | null }>();
      // 예산 없이 볼 때도 같은 줌에선 묶는다(2026-12-03 버그 찾기 106번: 빌라 월세 수도권 전체에서 서울은 송파구 값 하나만 떠 서울 값으로 읽혔다).
      // 이때는 값 대신 '구 N곳'(구 값을 섞어 만든 숫자는 실거래 시세가 아니라 쓰지 않는다)
      const groupOn = level() === 'home' && map.getZoom() < 10 && !kokOn() && !cmpOn();
      for (const f of sgg.features) {
        const p = f.properties;
        if (groupOn && GROUP[p.f.split('__')[0]] && !FAR.has(p.f)) {
          const sd = p.f.split('__')[0], g = grouped.get(sd) ?? { n: 0, la: 0, ln: 0, k: 0, b: null };
          g.n += budget ? counts?.get(p.f) ?? 0 : !outOf(p) && valueOf(p) !== null ? 1 : 0; g.la += p.l[0]; g.ln += p.l[1]; g.k++;
          const bb = (sggByF.get(p.f) as unknown as Leaflet.Polygon | undefined)?.getBounds(); if (bb) g.b = g.b ? g.b.extend(bb) : L.latLngBounds(bb.getSouthWest(), bb.getNorthEast());
          grouped.set(sd, g); continue;
        }
        if (!inView(p.l)) continue;
        if (budget && level() === 'home') { const c = counts?.get(p.f) ?? 0; addLabel(p.l, p.nm, c ? `${c}곳` : null, c * 1000 + p.n, !c, sggByF.get(p.f)); continue; }
        const v = outOf(p) ? null : valueOf(p);
        if (v === null) continue; // 가격 조건 밖·거래가 적어 숫자가 없는 곳은 이름표도 띄우지 않는다(2026-11-30 사용자)
        addLabel(p.l, p.nm, valTxt(p, v, k), p.n, false, sggByF.get(p.f));
      }
      for (const [sd, g] of grouped) {
        const ll: [number, number] = [g.la / g.k, g.ln / g.k];
        addLabel(ll, GROUP[sd], g.n ? (budget ? `${g.n}곳` : `구 ${g.n}곳 ›`) : null, 1e9 + g.n, !g.n, undefined, false, false, false, () => { touched = true; if (g.b) map.flyToBounds(g.b, { padding: [24, 24], animate: !reduced() }); });
      }
    } else {
      const bld = vl() === 'bld';
      for (const [key, lyr] of dongAll) {
        const p = lyr.feature.properties;
        if (!inView(p.l) && !(mode().t === 'h' && map.getZoom() >= Z_BLD && inPoly([map.getCenter().lng, map.getCenter().lat], lyr.feature.geometry))) continue;
        const pi = cmpOn() ? cmpPick().indexOf(p.c) : -1;
        const mine = cmpOn() ? pi >= 0 : key === `${fileOf()}|${focus.dong}`;
        if (kokOn() && kokHit && !((kokHit[p.c] ?? 0) > 0)) continue; // 콕보기: 예산 안 거래가 없는 동은 이름표 없이
        if (kokOn() && kokInfo && !bld) {
          const ti = kokInfo.top.indexOf(p.c), t = kokInfo.lab?.[p.c];
          if (t || ti >= 0) { addLabel(p.l, p.k, t ?? (outOf(p) ? null : valueOf(p) === null ? null : valTxt(p, valueOf(p)!, k)), (ti >= 0 ? 2e9 - ti : 0) + p.n, false, lyr, true, ti >= 0); continue; }
        }
        const myLab = W_ML.kkMyLab; if (myLab && kokd() && !bld && !chgOn() && !rnOn()) { const t = myLab[p.c]; addLabel(p.l, p.k, t ?? null, (mine ? 1e9 : 0) + p.n + (t ? 1e6 : 0), !t, lyr, true, mine && !!t, false, undefined, W_ML.kkMyNew?.[p.c] ?? ''); continue; }
        const v = outOf(p) ? null : valueOf(p);
        // 동 화면도 옆 동 값을 함께(2026-12-07 사용자 '너무 볼 게 없어' → 시안 C: 처음엔 옆 동, 확대하면 건물). 이 동 이름표가 늘 맨 위(pri 1e9)·진한 띠라 먼저 보인다
        if (v === null && !mine) continue; // 숫자 없는 동은 이름표 없이(고른 동은 어디인지 보이게 남김)
        // 원룸·다가구는 건물 단계 거리에서 동 알약이 크기별 카드로 펼쳐진다(건물 알약 대신)
        if (mode().t === 'h' && !chgOn() && !rnOn() && !cmpOn() && map.getZoom() >= Z_BLD && v !== null && p.hb?.length) {
          const rows = p.hb.map(([lb, n, j, d, w]) => [lb, k === 'j' ? (j !== null ? short(j) : '') : (w !== null ? dw(d, w) : '')] as [string, string]).filter(([, t]) => t);
          // 큰 동은 이름표 자리(p.l)가 화면 밖일 수 있어, 화면 가운데가 그 동 안이면 카드를 가운데에 둔다
          const c = map.getCenter();
          const at: [number, number] = inPoly([c.lng, c.lat], lyr.feature.geometry) ? [c.lat, c.lng] : p.l;
          if (rows.length) { addCard(at, p.k, rows, (mine ? 1e9 : 0) + p.n + (at !== p.l ? 1e8 : 0), mine, lyr); continue; }
        }
        // 건물 단계: 동 이름표는 작은 흰 한 줄(건물 알약이 주인공)
        // 구 화면에서 구 밖 동은 회색 이름표·낮은 순위(2026-12-07 사용자 'B 구 밖은 흐리게': 한 화면 이름표 약 100개 중 대부분이 구 밖이라 난잡했다. 옆 구와 견주기는 남김)
        // 동 화면 집값 층도 같게: 이 동만 초록, 옆 동은 회색(같은 날 사용자 '동네 지도도 하는 건 어때')
        const out = !cmpOn() && !kokOn() && !bld && (level() === 'sgg' ? !key.startsWith(`${fileOf()}|`) : kokd() && !mine);
        const lm = addLabel(p.l, kokd() && mine && !bld && !chgOn() && !rnOn() && !cmpOn() ? `${p.k} · 최근 1년` : p.k, v === null ? null : valTxt(p, v, k), out ? p.n / 1e4 : (mine ? 1e9 : 0) + p.n, v === null, lyr, true, mine && !bld, bld && !(pi >= 0));
        if (out) lm.getElement()?.querySelector('.kk-area')?.classList.add('is-out'); // 동 화면 기준 글자 '최근 1년'은 칩 줄 대신 이 동 이름표 머리에
      }
    }
    requestAnimationFrame(layoutLabels);
  };

  // 동네 찾기: 멀리서도 결과 3곳은 보이게(누르면 그 동 카드)
  const kokTopL = L.layerGroup().addTo(map);
  function drawKokTop() {
    kokTopL.clearLayers();
    if (!kokOn() || !kokHit || !kokInfo?.pts || kokInfo.only) return;
    Object.entries(kokInfo.pts).forEach(([c, [la, ln, n]]) => {
      const i = kokInfo!.top.indexOf(c), v = kokInfo!.lab?.[c] ?? '';
      const m = L.marker([la, ln], { keyboard: true, zIndexOffset: 1500, title: n, icon: L.divIcon({ className: 'mv-lbl-wrap', iconSize: [0, 0], html: `<span class="kk-area is-sel kk-tl"><s>${esc(n)}</s>${v ? `<b>${unit(v)}</b>` : ''}</span>` }) });
      m.on('click', (e) => { L.DomEvent.stopPropagation(e); kokCard(c, n); touched = true; flashAt = [la, ln]; map.flyTo([la, ln], Z_DONG + 1, { animate: !reduced(), duration: 0.8 }); });
      m.addTo(kokTopL);
    });
  }
  // 동 칸을 누르면 전월세 화면으로 넘어가지 않고 지도 위 카드 한 장(내용은 동네 찾기 화면이 채운다: kok:card)
  const kokCard = (c: string, k: string) => {
    document.dispatchEvent(new CustomEvent('kok:pick', { detail: { c, k } }));
    ctx.pick({ key: `kok:${c}`, title: k, detail: (body) => document.dispatchEvent(new CustomEvent('kok:card', { detail: { c, body } })) });
  };

  // ---- 고르기·마우스 ----
  const pickOf = (p: SggP | DongP, isDong: boolean): Pick => {
    const name = isDong ? (p as DongP).k : `${(p as SggP).sd} ${(p as SggP).nm}`;
    const key = isDong ? (p as DongP).k : sggKey((p as SggP).f);
    if (!isDong && budget && level() === 'home') {
      const c = counts?.get((p as SggP).f) ?? 0;
      return { key, title: name, value: c ? `예산 안 동네 ${c}곳` : '예산 안 동네 없음', sub: `최근 12개월 ${budget.type === 'h' ? '원룸·다가구 ' : ''}거래 ${(budget.type === 'h' ? p.nh ?? 0 : p.n).toLocaleString('ko-KR')}건`, href: p.h };
    }
    const v = valueOf(p);
    const m = mode();
    const dep = m.k === 'w' ? p.m[idx() + 1] : null;
    const outN = outOf(p) ? ' 고른 가격 범위 밖이에요.' : '';
    // 거래가 적어 동 페이지가 없거나 숫자가 없는 동: 막다른 카드 대신 그 시·군·구 시세로 보낸다
    const up = isDong && (v === null || !p.h) ? sggByF.get(fileOf() ?? '')?.feature.properties : undefined;
    const upHref = up?.h && up.h !== location.pathname ? up.h : null;
    return {
      key, title: name, href: upHref ?? p.h,
      linkLabel: upHref ? `${up!.nm} 전체 시세 보기` : undefined,
      value: v === null ? undefined : slOn() ? `${plainK()} ${short(v)}` : rnOn() ? `${kindLabel()} 재계약하면 보통 ${fmt(v, m.k)}` : chgOn() ? `${plainK()} 1년 전보다 ${pct(v)}` : m.k === 'j' ? `${plainK()} ${short(v)}` : `${plainK()} ${dep !== null ? `${short(dep)} / ` : ''}월 ${v}만`,
      sub: (slOn() ? '최근 12개월 매매, 가운데 값' : rnOn() ? '최근 1년 같은 집 재계약 금액, 가운데 값' : chgOn() ? '최근 12개월과 그 전 12개월 시세 비교' : `최근 12개월 ${m.t === 'v' || m.t === 'o' ? '' : `${T_NAME[m.t]} `}거래 ${nOf(p).toLocaleString('ko-KR')}건`) + outN + (isDong && W_ML.kkMyNew?.[(p as DongP).c] ? ` · ${W_ML.kkMyNew[(p as DongP).c]}` : ''),
      note: v === null && slOn() ? (mode().t === 'h' ? '원룸·다가구는 매매 자료가 없어요.' : '최근 12개월 매매가 3건 안 돼 숫자를 보여 드리지 않아요.') : v === null && rnOn() ? '재계약이 10건 안 돼 숫자를 보여 드리지 않아요.' : v === null && chgOn() && m.t === 'h' ? '원룸·다가구는 건물별 자료가 없어 1년 변화를 계산하지 않아요.' : v === null && chgOn() ? '두 해 중 거래가 30건 안 되는 해가 있어 변화를 계산하지 않아요.' : v === null ? `${nOf(p) ? '거래가 적어 숫자를 비교하지 않아요.' : '최근 12개월 거래가 없어요.'}${upHref ? ' 시·군·구 전체 시세는 볼 수 있어요.' : ''}` : undefined,
    };
  };
  const TIP = { sticky: true, direction: 'top' as const, offset: [0, -14] as [number, number], className: 'rm-tip', opacity: 1 };
  const showGhost = (g: GeoJSON.Geometry | null) => { if (ghost) lines.removeLayer(ghost); ghost = g ? outline(g, false).addTo(lines) : null; };
  // 마우스 카드는 한 번에 하나만, 지도를 움직이기 시작하면 닫는다(2026-11-30 '팝업들이 남아 있음')
  let tipOn: Leaflet.Layer | null = null;
  // 칸 카드는 지도 전체에 하나만 두고 내용·자리만 바꾼다(칸마다 따로 붙이면 빠르게 움직일 때 닫힘 신호를 놓쳐 여러 장이 남았다)
  const areaTip = L.tooltip({ ...TIP, sticky: false });
  const closeTips = () => { map.closeTooltip(areaTip); tipOn?.closeTooltip(); tipOn = null; };
  map.on('movestart zoomstart', closeTips);
  map.getContainer().addEventListener('mouseleave', closeTips);
  function goArea(lyr: Leaflet.Path, isDong: boolean) {
      const f = (lyr as unknown as { feature: Feat<SggP | DongP> }).feature;
      if (isDong && (kokOn() || cmpOn())) flashArea(L, flashes, f.geometry, 'v2-line');
      if (isDong && kokOn()) { const p = f.properties as DongP; kk('동네 찾기: 동 카드 누름', { 이름: p.k }); kokCard(p.c, p.k); return; }
      if (kokOn()) { flyNext(map, L, (lyr as unknown as Leaflet.Polygon).getBounds(), Z_DONG, f.properties.l); touched = true; return; } // 동네 찾기: 시·군·구는 확대만
      if (isDong && cmpOn()) { const p = f.properties as DongP; kk('비교: 동 카드 누름', { 이름: p.k }); document.dispatchEvent(new CustomEvent('rent:cmp-pick', { detail: { c: p.c, k: p.k } })); return; }
      flashArea(L, flashes, f.geometry, 'v2-line');
      kk('지역 카드 누름 → 그곳으로 확대', { 이름: isDong ? (f.properties as DongP).k : sggKey((f.properties as SggP).f) });
      // 회색 칸을 눌렀을 때 왜 가격이 없는지(2026-12-01 사용자 '안 되는 이유를 토스트로'). 건물 단계는 알약 사이를 누르는 일이 잦아 알리지 않는다
      if (vl() !== 'bld' && !budget) {
        const p = f.properties;
        const nm = isDong ? (p as DongP).k : (p as SggP).nm;
        if (outOf(p)) toast(`${nm} ${plainK()}는 필터에서 고른 가격 범위 밖이에요. 범위를 넓히면 가격이 보여요.`, { key: `area:${nm}` });
        else if (valueOf(p) === null) toast(slOn() ? (mode().t === 'h' ? '원룸·다가구는 매매 자료가 없어요. 빌라·오피스텔·아파트를 골라 주세요.' : `${nm}${josa(nm, '은', '는')} 최근 12개월 ${kindLabel()}가 3건이 안 돼 가격을 보여 드리지 않아요.`) : rnOn() ? `${nm}${josa(nm, '은', '는')} 최근 12개월 ${kindLabel()} 재계약이 10건이 안 돼 오른 폭을 보여 드리지 않아요.` : chgOn() ? `${nm}${josa(nm, '은', '는')} 두 해 모두 ${kindLabel()} 거래가 30건을 넘지 않아 1년 변화를 보여 드리지 않아요.` : `${nm}${josa(nm, '은', '는')} 최근 12개월 ${kindLabel()} 거래가 적어 가격을 보여 드리지 않아요.`, { key: `area:${nm}` });
      }
      // 누르면 그 가운데로, 다음 단계(시·군·구 → 동 → 건물)만큼 확대(2026-11-30 사용자 '누르면 중심으로 이동 + 다음 뎁스')
      const bb = (lyr as unknown as Leaflet.Polygon).getBounds();
      touched = true; tapNav = true; holdPins(map); // 다음 단계 핀이 그려질 때까지 옛 핀 그림을 남긴다(확대하는 동안 옅어짐)
      flyNext(map, L, bb, isDong ? Z_BLD : Z_DONG, f.properties.l); // 생활 지도 이름 카드와 같은 동작(base.ts)
  }

  const sggLayer = L.geoJSON(sgg as unknown as GeoJSON.GeoJsonObject, { pane: fill, ...({ renderer: fillR } as object), style: (f) => sggStyle((f as Feat<SggP>).properties),
    interactive: false, onEachFeature: (f, lyr) => { sggByF.set((f as Feat<SggP>).properties.f, lyr as never); } }).addTo(map);

  // ---- 동 칸(시·군·구·동 단계) ----
  /** 화면(조금 넓게) 안에 걸친 시·군·구 파일들 */
  const filesInView = (pad = 0.15) => { const v = map.getBounds().pad(pad); return [...sggByF].filter(([, l]) => v.intersects((l as unknown as Leaflet.Polygon).getBounds())).map(([f]) => f); };
  const drawDongs = async () => {
    const want = new Set(vl() === 'sgg' ? [] : filesInView());
    const cur = fileOf();
    if (cur && (level() === 'sgg' || level() === 'dong')) want.add(cur); // 목록 줄 마우스·고른 동 테두리용
    for (const [f, lyr] of dongLayers) if (!want.has(f) || vl() === 'sgg') { lyr.remove(); dongLayers.delete(f); for (const k of [...dongAll.keys()]) if (k.startsWith(`${f}|`)) dongAll.delete(k); }
    if (vl() === 'sgg') { dongByK.clear(); dongLayer = null; dongFile = null; return; }
    // 가운데 시·군·구부터 요청하고, 오는 대로 그 동 가격표를 바로 띄운다(2026-12-03 점검: 12개를 다 기다려 가장 느린 파일(3.4초)까지 아무것도 안 보였음)
    const mid = map.getCenter();
    const need = [...want].filter((f) => !dongLayers.has(f)).sort((a, b) => {
      const d = (f: string) => { const l = sggByF.get(f) as unknown as Leaflet.Polygon | undefined; return l ? l.getBounds().getCenter().distanceTo(mid) : 1e12; };
      return d(a) - d(b);
    });
    let partT = 0;
    const part = () => { if (partT) return; partT = requestAnimationFrame(() => { partT = 0; if (vl() === 'sgg') return; drawLabels(); }); };
    await Promise.all(need.map(async (file) => {
      const fc = await loadEmd(file);
      if (!fc || dongLayers.has(file) || vl() === 'sgg') return;
      const lyr = L.geoJSON(fc as unknown as GeoJSON.GeoJsonObject, { pane: fill, ...({ renderer: fillR } as object), style: (f) => dongStyle((f as Feat<DongP>).properties),
        interactive: false, onEachFeature: (f, l) => { dongAll.set(`${file}|${(f as Feat<DongP>).properties.k}`, l as never); } }).addTo(map);
      dongLayers.set(file, lyr);
      if (need.length > 1) part();
    }));
    if (partT) { cancelAnimationFrame(partT); partT = 0; }
    for (const lyr of dongLayers.values()) lyr.setStyle((f) => dongStyle((f as Feat<DongP>).properties));
    // 지금 페이지 시·군·구의 동(목록 줄 key = 동 이름)
    dongByK.clear(); dongFile = cur; dongLayer = cur ? dongLayers.get(cur) ?? null : null;
    if (cur) for (const [k, l] of dongAll) if (k.startsWith(`${cur}|`)) dongByK.set(k.slice(cur.length + 1), l);
  };

  // ---- 화면 맞추기 ----
  const fit = async (animate: boolean) => {
    let b: Leaflet.LatLngBounds | null = null;
    if (level() === 'dong') {
      const fc = await loadEmd(fileOf()!);
      const ft = fc?.features.find((x) => x.properties.k === focus.dong);
      const d = ft ? (L.geoJSON(ft as unknown as GeoJSON.GeoJsonObject) as unknown as Leaflet.Polygon) : null;
      if (d) {
        let bb = (d as unknown as Leaflet.Polygon).getBounds();
        // 법정동 경계에 강·산이 넓게 들어간 동(망원동: 절반이 한강)은 경계 상자 가운데가 물이었다(2026-12-03 버그 찾기 13번).
        // 이 동 건물 자리(가운데 80%)로 맞춘다. 건물 파일은 어차피 알약에 쓰므로 먼저 받아 두고, 1.5초 안에 안 오면 경계로
        if (bsrc && mode().t !== 'h') {
          const f = fileOf()!;
          const got = await Promise.race([import('../rent-bld.ts').then((m) => { fns ??= m; return m.loadBld(bsrc, f); }).catch(() => null), new Promise<null>((r) => setTimeout(() => r(null), 1500))]);
          const pts = got?.list.filter((x) => x.dong === focus.dong && x.lat !== null && x.lng !== null) ?? [];
          if (pts.length >= 5) {
            const q = (xs: number[], p: number) => { const a = [...xs].sort((x, y) => x - y); return a[Math.min(a.length - 1, Math.floor(p * a.length))]; };
            const la = pts.map((x) => x.lat!), ln = pts.map((x) => x.lng!);
            const pb = L.latLngBounds([q(la, 0.1), q(ln, 0.1)], [q(la, 0.9), q(ln, 0.9)]);
            if (bb.contains(pb.getCenter())) bb = pb;
          }
        }
        // 동 화면: 이 동 경계 전체를 지도 칸(위 칩 줄·폰 아래 동 카드·PC 오른쪽 아래 단추를 뺀 자리) 가운데에(2026-12-08 디자인 검사: 신림동이 오른쪽 아래로 잘리고 이 동 이름표가 단추 옆 구석에 붙었다)
        if (kokd()) {
          const pk = document.documentElement.classList.contains('dk-peek-on'), wide = innerWidth >= 1024;
          const tl = L.point(24, pk ? 120 : 76), br = L.point(wide ? 88 : 24, pk ? 190 : 40);
          const pb0 = (d as unknown as Leaflet.Polygon).getBounds();
          const z = Math.max(Z_DONG, Math.min(Z_BLD - 1, map.getBoundsZoom(pb0, false, tl.add(br)), map.getBoundsZoom(bb, false, L.point(64, 64)) - 1.5)); // 옆 동 값이 같이 보이는 거리(시안 C)는 그대로
          const c = map.project(pb0.getCenter(), z).add(br.subtract(tl).divideBy(2));
          map.setView(map.unproject(c, z), z, { animate }); return;
        }
        const fz = map.getBoundsZoom(bb, false, L.point(64, 64));
        // 원룸·다가구는 건물 알약이 없으니 동 전체와 옆 동 가격이 함께 보이는 거리(건물 단계 바로 앞, H_DONG~)에서 멈춘다
        // 동 화면(시안 C)은 옆 동 값이 같이 보이는 거리로 열고, 손으로 확대하면(Z_BLD~) 건물 값 핀
        map.setView(bb.getCenter(), kokd() ? Math.max(Z_DONG, Math.min(Z_BLD - 1, fz - 1.5)) : mode().t === 'h' ? Math.max(H_DONG, Math.min(Z_BLD - 1, fz)) : Math.max(Z_BLD, Math.min(16, fz)), { animate }); return;
      }
    }
    if (level() === 'sgg' || level() === 'dong') {
      const s = sggByF.get(fileOf()!);
      if (s) { const bb = (s as unknown as Leaflet.Polygon).getBounds(); map.setView(bb.getCenter(), Math.max(Z_DONG, map.getBoundsZoom(bb, false, L.point(24, 24))), { animate }); return; }
    }
    else {
      // 수도권·시도 첫 화면: 먼 섬(옹진군: 백령·연평 등)은 범위 계산에서 뺀다. 넣으면 서해로 치우쳐 서울·경기가 오른쪽에 작게 보인다(2026-11-27 사용자)
      for (const [f, lyr] of sggByF) {
        if (FAR.has(f) || (level() === 'sido' && sidoOf(f) !== focus.sido)) continue;
        const bb = (lyr as unknown as Leaflet.Polygon).getBounds(); b = b ? b.extend(bb) : L.latLngBounds(bb.getSouthWest(), bb.getNorthEast());
      }
    }
    if (!b) b = sggLayer.getBounds();
    // 왼쪽 위 범례·오른쪽 아래 확대 버튼에 가리지 않게 여백
    const pad = { paddingTopLeft: L.point(24, 56), paddingBottomRight: L.point(48, 16) };
    // 수도권 첫 화면: 확대 단계는 범례·버튼 여백을 빼고 정하되, 가운데는 수도권 범위의 한가운데(여백 때문에 한쪽으로 밀리지 않게, 2026-11-27 사용자)
    if (level() === 'home') { map.setView(b.getCenter(), map.getBoundsZoom(b, false, pad.paddingTopLeft.add(pad.paddingBottomRight)), { animate }); return; }
    map.fitBounds(b, level() === 'sido' ? { ...pad, animate } : document.documentElement.classList.contains('dk-peek-on') ? { paddingTopLeft: [24, 120], paddingBottomRight: [24, 190], animate } : { padding: [24, 24], animate }); // 폰 동 화면: 위 칩 줄·아래 동 카드를 비켜 맞춤
  };

  const drawSel = () => {
    // 경계선은 고른 지역만, 고를 때 한 번 보여 주고 사라진다(2026-12-01 사용자 '전체 경계 지우고 포커스용으로만 … 자연스럽게 사라지게').
    // 고른 동, 동을 안 골랐으면 고른 시·군·구. 지도를 움직여 따라간 지역(조용한 따라가기)은 번쩍이지 않는다(wantFlash)
    if (!wantFlash) return;
    const d = focus.dong ? dongByK.get(focus.dong) : null;
    const s = !d && level() === 'sgg' ? sggByF.get(fileOf() ?? '') : null;
    const g = d?.feature.geometry ?? s?.feature.geometry;
    if (g) { wantFlash = false; flashArea(L, flashes, g, 'v2-line'); }
  };
  const flashes = L.layerGroup().addTo(map);
  let wantFlash = true; // 처음 연 화면의 고른 지역도 한 번
  let flashAt: [number, number] | null = null; // 동네 찾기 목록에서 고른 동: 날아간 뒤 그 동을 한 번

  // ---- 건물 알약(동 단계에서 항상, 2026-11-27 사용자 '건물별 거래 활용이 어려워' → 제미나이 13:45 합의) ----
  // - 흰 알약 'N건'(최근 3년 계약 건수). 3건 미만 건물은 원래대로 안 찍는다(목록 기준과 같음).
  // - 화면에서 44px 안에 겹치는 건물은 'N곳' 한 알약으로 묶는다. 누르면 그 범위로 확대, 최대로 확대해도 같은 자리면 시트에 그 건물들 목록.
  // - 건물이 많은 동은 화면에 보이는 알약을 거래 많은 순 20개(묶음 포함)까지만. 확대하면 더 보인다.
  type B = import('../rent-bld.ts').Bld;
  const bldGroup = L.layerGroup().addTo(map);
  const bldMarkers = new Map<string, Leaflet.Marker>();
  let bldList: B[] = [];
  let activeBld: string | null = null;
  // 건물 외곽선·단지 경계(줌 16+, outlines.ts). 알약을 누른 것과 같게 연다
  const osrc = canvas.dataset.osrc || '';
  let ol: ReturnType<typeof makeOutlines> | null = null;
  // 화면 넓이에 비례(PC 1280×760 기준 32개, 폰은 10개 안팎): 작은 화면에 알약이 빽빽하지 않게
  const bldCap = () => { const z = map.getSize(); return Math.max(10, Math.round((32 * z.x * z.y) / (1280 * 760))); };
  let bldSpan = 36;
  let bldFrom = '';
  type Fns = typeof import('../rent-bld.ts');
  let fns: Fns | null = null;
  // 알약 글자: 고른 종류(전세/월세)의 대표 가격(최근 1년 중위). 그 종류 거래가 없는 건물은 흐린 'N건'
  const pillOf = (b: B) => {
    if (slOn()) { const r = fns?.repSale(b, bldSpan); return r ? { label: r.text, area: m2py(r.area), sub: `${r.yr ? '1년' : '3년'} ${r.n}건`, dim: false, ok: true, say: `전용 ${m2pySay(r.area)} 매매 중위 ${r.text}${r.yr ? '(최근 1년)' : '(3년)'}` } : { label: '매매 없음', area: '', sub: '', dim: true, ok: false, say: '매매 거래 없음' }; }
    const k = mode().k; const r = fns?.repArea(b, k, bldSpan); return r ? { label: r.text, area: m2py(r.area), sub: `${r.yr ? '1년' : '3년'} ${r.n}건`, dim: false, ok: priceOk(r.dep, r.mon, k), say: `전용 ${m2pySay(r.area)} ${k === 'j' ? '전세' : '월세'} 중위 ${r.text}${r.yr ? '(최근 1년)' : '(3년)'}` } : { label: `${b.n}건`, area: '', sub: '', dim: true, ok: false, say: `${k === 'j' ? '전세' : '월세'} 거래 없음` }; };
  const estW = (t: string) => Math.max(56, t.length * 10 + 26); // 알약 키움(2026-11-30 '알약 너무 작아')
  // 폰(마우스 올리기 없음)은 알약 위 줄에 건물 이름도(2026-12-03 사용자 '모바일은 핀에 이름도'). 괄호 지번은 빼고 7자까지, 이름이 지번뿐이면 안 붙임
  const touch = () => matchMedia('(hover: none)').matches;
  const nameOf = (b: B) => { const n = (b.name || '').replace(/\([^)]*\)/g, '').trim(); return !n ? '' : n.length > 7 ? `${n.slice(0, 6)}…` : n; };
  const pillW = (b: B) => { const p = pillOf(b); return Math.max(estW(p.label) + 12, p.area.length * 8 + 44, touch() ? nameOf(b).length * 12 + 44 : 0); }; // 잎 곡선에서 글자를 띄운 만큼(2026-12-03 '너무 붙어') // 면적 줄 '18평(59㎡)'이 더 길 수 있음
  // 알약 v4: 숫자는 진하게, 단위(억·만·곳·건)는 작고 옅게
  // 알약은 다시 배치할 때 그대로인 것은 그 자리에 두고(깜빡임 없음), 새로 생긴 것만 살짝 커지며 나타나고 빠지는 것은 흐려지며 사라진다
  // (2026-11-30 사용자 '전월세도 주차장처럼 애니메이션으로 접히고 펼쳐지게')
  let bldByKey = new Map<string, Leaflet.Marker>();
  // 주차장 묶음처럼 펼쳐지고 모이는 움직임(2026-11-30 사용자): 건물마다 '지금 어느 알약에 담겨 보이는지'(ownerLL)를 기억해 두고,
  //  확대해서 새로 생긴 알약은 전에 담겨 있던 알약 자리에서 제자리로 날아가고, 축소해서 사라지는 알약은 자기를 담게 된 알약 자리로 날아가 합쳐진다
  let ownerLL = new Map<string, Leaflet.LatLng>();
  const markerId = new WeakMap<Leaflet.Marker, string>();
  const slide = (m: Leaflet.Marker, from: Leaflet.LatLng, to: Leaflet.LatLng, out: boolean) => {
    const pin = m.getElement()?.querySelector<HTMLElement>('.kk-lf');
    if (!pin) return false;
    const a = map.latLngToContainerPoint(from), b = map.latLngToContainerPoint(to);
    const d = out ? b.subtract(a) : a.subtract(b);
    if (Math.hypot(d.x, d.y) < 4 || Math.hypot(d.x, d.y) > 900) return false;
    // 주차장 묶음(markercluster)과 같은 움직임: 0.3초, 자리 이동 ease-out, 나타남·사라짐 ease-in(2026-11-30 사용자 '속도 주차장이랑 통일')
    pin.style.transition = 'none';
    pin.style.translate = out ? '0px 0px' : `${d.x}px ${d.y}px`;
    if (!out) pin.style.opacity = '0';
    requestAnimationFrame(() => requestAnimationFrame(() => {
      pin.style.transition = 'translate .3s ease-out, opacity .3s ease-in';
      pin.style.translate = out ? `${d.x}px ${d.y}px` : '0px 0px';
      pin.style.opacity = out ? '0' : '1';
    }));
    return true;
  };
  const fadeOut = (ms: Iterable<Leaflet.Marker>) => { for (const m of ms) {
    const el = m.getElement(); if (!el || reduced()) { bldGroup.removeLayer(m); continue; }
    const id = markerId.get(m), to = id ? ownerLL.get(id) : undefined;
    if (to && slide(m, m.getLatLng(), to, true)) { el.style.pointerEvents = 'none'; setTimeout(() => bldGroup.removeLayer(m), 320); continue; }
    el.classList.add('kk-out'); setTimeout(() => bldGroup.removeLayer(m), 320);
  } };
  // 잎 핀(2026-12-03 사용자 Y2): 맨 위 초록 띠(보통 = 넓이, 올림·고름 = 이름 · 3년 N건 · +N ›) + 큰 값 + 올림 때만 '넓이 · 최근 거래'.
  // 폰은 마우스 올리기가 없으니 띠에 이름, 값 아래에 넓이(2026-12-03 '모바일은 핀에 이름도')
  // 매매 칩이면 건수·최근 거래도 매매 것으로(2026-12-07 PC 점검: 매매 핀에 전월세 '3년 4건 · 최근 거래 2026.09'가 붙어 건물 이력 매매 1건과 달랐다)
  const nLast = (b: B) => { if (!slOn()) return { n: b.n, last: b.last }; const ms = b.sales.flatMap((u) => u.deals.map((d) => d.m)); return { n: ms.length, last: ms.length ? Math.max(...ms) : NaN }; };
  const leafHtml = (g: { items: B[] }, one: boolean, b: B, pl: ReturnType<typeof pillOf>, label: string, nMore: number, on: boolean) => {
    const t = touch(), nm = one ? nameOf(b) : '', nl = nLast(b);
    const head = one ? (t && nm ? esc(nm) : pl.area) : `같은 자리 ${g.items.length}곳`;
    const hov = one ? `${esc(b.name || '이름 없는 건물')} · 3년 ${slOn() ? '매매 ' : ''}${nl.n}건` : `같은 자리 건물 ${g.items.length}곳`;
    const last = one && bldFrom && Number.isFinite(nl.last) ? `최근 거래 <b>${fns?.ymText(bldFrom, nl.last) ?? ''}</b>` : '';
    const sub = !one ? '' : t ? (nm ? pl.area : '') : [pl.area, last].filter(Boolean).join(' · ');
    return `<span class="kk-lf kk-t${mode().t}${on ? ' is-on' : ''}"><span class="kk-lfi"><span class="kk-h"><span class="kk-h1">${head}</span><span class="kk-h2">${hov}</span>${nMore ? `<em class="kk-more" aria-hidden="true">+${nMore}</em>` : ''}<i class="kk-ar" aria-hidden="true">›</i></span><b class="kk-v">${unit(label)}</b>${sub ? `<small class="kk-s">${sub}</small>` : ''}</span></span>`;
  };
  const bldCard = (items: B[], one: boolean, b: B, pl: ReturnType<typeof pillOf>, label: string) => {
    const k = slOn() ? '매매' : mode().k === 'j' ? '전세' : '월세';
    const nl = nLast(b), last = Number.isFinite(nl.last) && bldFrom ? fns?.ymText(bldFrom, nl.last) ?? '' : '';
    // 매매일 땐 '같은 넓이 빌리면 / 사면' 한 줄(2026-12-07 설계도 3-10 #3: 폰 매매 카드에 없었다)
    const rb = one && slOn() ? fns?.rentBuy(b, bldSpan) ?? null : null;
    ctx.pick({ key: `bld:${items.map((x) => x.id).join(',')}`, title: one ? b.name || '이름 없는 건물' : `같은 자리 건물 ${items.length}곳`, detail: (body) => {
      body.innerHTML = one
        ? `<p class="pc-v"><b>${unit(label)}</b><small>${pin.esc(pl.area ? `${pl.area} ${k}` : k)}</small></p><p class="pc-s">${slOn() ? `매매 ${pl.sub}` : `최근 3년 ${b.n}건`}${last ? ` · 최근 거래 ${pin.esc(last)}` : ''}</p>`
          + (rb ? `<p class="pc-s pc-rb">${rb.j ? `같은 넓이 빌리면 <b>전세 ${unit(rb.j)}</b> / 사면 <b>${unit(rb.s)}</b>` : '같은 넓이 3년 전세 거래는 없어요'}</p>` : '')
          + pin.acts([{ label: '3년 이력 보기', icon: 'list', pri: true, act: 'hist' }, pin.wayAct(b.name || '건물', b.lat!, b.lng!)])
        : `<ul class="pc-list">${items.map((x, i) => { const q = pillOf(x); return `<li><button type="button" data-pc-act="b${i}"><span>${pin.esc(x.name || '이름 없는 건물')}<small>${pin.esc(q.area)} · 3년 ${x.n}건</small></span><b>${unit(q.label)}</b>${pin.ic('chevron-right', 16)}</button></li>`; }).join('')}</ul>`;
      const go = (x: B[], o: boolean) => () => { pin.closePinCard(); sendBld(x, o); };
      pin.wire(body, Object.fromEntries([['hist', go([b], true)], ...items.map((x, i) => [`b${i}`, go([x], true)])]));
    } });
  };
  // 같은 자리 묶음 펼치기: 고르면 그 건물 하나만(PC는 건물 이력, 폰은 작은 카드). 이름은 9자까지
  const pickStack = (items: B[], from: Leaflet.Marker) => {
    const nms = shortNames(items.map((x) => x.name || '이름 없는 건물'));
    const ll = L.latLng(items[0].lat!, items[0].lng!);
    kk('같은 자리 펼침', { 곳: items.length, 이름: items.map((x) => x.name).join(' / ') });
    openStack(L, map, ll, items.map((x, i) => { const q = pillOf(x); return { head: nms[i], value: unit(q.label), sub: q.area || undefined, aria: `${x.name || '이름 없는 건물'}, ${q.say}, 최근 3년 ${x.n}건` }; }),
      (i) => { const x = items[i], q = pillOf(x); if (!LG.matches) bldCard([x], true, x, q, q.label); else sendBld([x], true); },
      { title: `같은 자리 건물 ${items.length}곳`, from: from.getElement() });
  };
  // 목록이 지도 범위를 따르게(2026-12-07 전체 점검 A-9, 설계도 3-10 #5): 핀(+N 포함)에 담긴 건물 id를 목록에 알린다. 건물 줌이 아니면 null(동 전체)
  let viewKey = '';
  const sendView = (ids: string[] | null) => {
    const k = ids ? ids.slice().sort().join(',') : '-';
    if (k === viewKey) return;
    viewKey = k;
    document.dispatchEvent(new CustomEvent('rent:bld-view', { detail: ids }));
  };
  const layoutBld = () => {
    ol?.draw(bldList, activeBld);
    const prev = bldByKey; bldByKey = new Map(); bldMarkers.clear();
    const prevOwner = ownerLL; ownerLL = new Map();
    if (!bldList.length || vl() !== 'bld') { fadeOut(prev.values()); sendView(null); return; }
    const view = map.getBounds().pad(0.05);
    // 배치(2026-11-27 제미나이 14:06): 요즘 거래 많은 건물부터 가격 알약을 겹치지 않게 놓는다(최대 bldCap()개).
    // 자리를 못 얻은 건물은 가까운 것끼리 'N곳' 묶음으로, 그 묶음도 알약과 겹치지 않을 때만(최대 8개). 고른 건물은 항상 보인다.
    type G = { pt: Leaflet.Point; w: number; items: B[]; up?: boolean };
    // 한 건물 알약은 점 위로 서고(말풍선), 묶음은 점 가운데에 놓인다 → 겹침 판정은 실제 그려지는 가운데로(2026-11-30 겹침 수정)
    // 잎 핀은 왼쪽 아래 끝이 자리라 카드가 점의 오른쪽 위에 놓인다(가운데 = 점 + (너비/2, -24))
    const cy = (g: G) => g.pt.y - 24, cx = (g: G) => g.pt.x + g.w / 2;
    const boxes: G[] = [];
    const hit = (pt: Leaflet.Point, w: number) => { const x0 = pt.x + w / 2, y = pt.y - 24; return boxes.some((x) => Math.abs(cx(x) - x0) < (x.w + w) / 2 + 10 && Math.abs(cy(x) - y) < 54); };
    const rest: { b: B; pt: Leaflet.Point }[] = [];
    // 고른 종류(전세/월세) 거래가 없는 건물은 찍지 않는다: 알약은 늘 '가격' 한 형식(2026-11-30 사용자 '어떤 건 돈, 어떤 건 건수')
    const vis = bldList.filter((b) => view.contains([b.lat!, b.lng!]) && (b.id === activeBld || (!pillOf(b).dim && pillOf(b).ok))); // 가격 범위 밖 건물도 찍지 않음
    const act = activeBld ? vis.find((b) => b.id === activeBld) : undefined;
    for (const b of act ? [act, ...vis.filter((x) => x !== act)] : vis) { // 이미 요즘 거래 많은 순
      const pt = map.latLngToContainerPoint([b.lat!, b.lng!]);
      const w = pillW(b);
      if (boxes.length < bldCap() && !hit(pt, w)) boxes.push({ pt, w, items: [b], up: true }); else rest.push({ b, pt });
    }
    // 실제로 거의 같은 자리(15m 안, 같은 필지·붙은 건물)에 있는 건물은 그 알약에 합쳐 가격 범위로(가격 하나가 여러 건물을 대표하는 것처럼 보이지 않게)
    const rest2 = rest.filter((r) => { const g = boxes.find((x) => map.distance([x.items[0].lat!, x.items[0].lng!], [r.b.lat!, r.b.lng!]) < 15); if (!g) return true; g.items.push(r.b); g.w = Math.max(g.w, 92); return false; });
    // 자리를 못 얻은 건물(2026-11-30 사용자 'N곳 없애고 기본은 가격'): 따로 'N곳'을 띄우지 않고 가장 가까운 알약에 '+N'으로 붙인다. 자리마다 작은 점은 그대로 찍어 어디 있는지 보이게
    const extra = new Map<G, B[]>();
    for (const r of rest2) {
      let best: G | null = null, bd = 64;
      for (const x of boxes) { const d = Math.hypot(x.pt.x - r.pt.x, x.pt.y - r.pt.y); if (d < bd) { bd = d; best = x; } }
      if (best) extra.set(best, [...(extra.get(best) ?? []), r.b]);
      else if (boxes.length < bldCap() + 8 && !hit(r.pt, pillW(r.b))) boxes.push({ pt: r.pt, w: pillW(r.b), items: [r.b], up: true });
    }
    const shown = boxes;
    for (const g of shown) { const ll = L.latLng(g.items[0].lat!, g.items[0].lng!); for (const x of [...g.items, ...(extra.get(g) ?? [])]) ownerLL.set(x.id, ll); }
    // 단지 면적별 펼침은 없앴다(2026-11-30 사용자 '같은 단지인데 면적별로 보여 줄 필요가 있어?'): 확대해도 단지 알약 하나(대표 면적·가격).
    // 면적은 지도 위 '면적' 칩과 이력 화면의 면적 고르기로.
    shown.forEach((g, i) => {
      const one = g.items.length === 1, b = g.items[0];
      const more = extra.get(g) ?? [];
      const on = g.items.some((x) => x.id === activeBld);
      const pl = pillOf(b);
      const rng = one ? null : (slOn() ? fns?.saleRange(g.items, bldSpan) : fns?.groupRange(g.items, mode().k, bldSpan)) ?? null;
      const label = one ? pl.label : rng ?? pl.label;
      const name = one ? `${b.name || '이름 없는 건물'}, ${pl.say}, 최근 3년 ${b.n}건` : `같은 자리 건물 ${g.items.length}곳, ${rng ?? pl.label}`;
      const ll = L.latLng(b.lat!, b.lng!);
      const key = `${b.id}|${label}|${more.length}|${on ? 1 : 0}|${g.items.length}`;
      // 누름(고름) 표시만 바뀐 같은 핀은 새로 만들지 않고 그 자리에서 모양만 바꾼다: 새로 만들면 옛 핀이 사라지는 동안 새 핀이 '처음 나타남'으로 한 번 더 떠 깜빡였다(2026-12-08 사용자 "건물 핀 눌렀을 때 한 번 깜박")
      const flip = `${b.id}|${label}|${more.length}|${on ? 0 : 1}|${g.items.length}`;
      const was = prev.get(key) ? null : prev.get(flip);
      if (was) { prev.delete(flip); const html = leafHtml(g, one, b, pl, label, more.length, on); (was.options.icon as Leaflet.DivIcon).options.html = html; const el = was.getElement(); if (el) el.innerHTML = html; prev.set(key, was); }
      const old = prev.get(key);
      if (old) { prev.delete(key); old.setZIndexOffset(on ? 3000 : 1000 - i); bldByKey.set(key, old); for (const x of g.items) bldMarkers.set(x.id, old); return; }
      const m = L.marker(ll, { keyboard: true, title: '', zIndexOffset: on ? 3000 : 1000 - i,
        icon: L.divIcon({ className: 'mv-bpin-wrap', iconSize: [0, 0], html: leafHtml(g, one, b, pl, label, more.length, on) }) });
      m.on('mouseover', () => { map.closeTooltip(areaTip); if (tipOn && tipOn !== m) tipOn.closeTooltip(); tipOn = m; });
      m.on('add', () => { const el = m.getElement(); el?.classList.add('kk-new'); el?.addEventListener('animationend', () => el.classList.remove('kk-new'), { once: true }); /* 처음 나타남은 한 번만: 클래스가 남아 있으면 다시 그릴 때 움직임이 처음부터 다시 돌아 깜빡였다(2026-12-08) */ el?.setAttribute('role', 'button'); el?.setAttribute('aria-label', `${name}${more.length ? `, 근처 ${more.length}곳 더` : ''}`); });
      m.on('click', (e) => {
        L.DomEvent.stopPropagation(e);
        // '+N' 배지를 누르면 근처 건물이 보이게 확대(최대로 확대했으면 목록). 알약을 누르면 그 건물(같은 자리 여러 곳이면 목록)
        const oe = (e as Leaflet.LeafletMouseEvent).originalEvent;
        if (more.length && oe?.target instanceof Element && oe.target.closest('.kk-more')) {
          const all = [...g.items, ...more];
          if (map.getZoom() >= map.getMaxZoom() - 0.5) { sendBld(all, false); return; }
          map.fitBounds(L.latLngBounds(all.map((x) => [x.lat!, x.lng!] as [number, number])), { padding: [72, 72], maxZoom: map.getMaxZoom(), animate: !reduced() }); return;
        }
        // 같은 자리 여러 곳(2026-12-07 사용자 '같은자리 두곳은 내가 지도에서도 선택하게'): 목록으로 넘기지 않고 그 자리에서 펼쳐 하나를 고른다(stack-pick.ts)
        if (!one) { pickStack(g.items, m); return; }
        // 폰(2026-12-03 사용자 '핀 누를 때 바로 이동은 불친절'): 이력 화면으로 바로 넘기지 않고 작은 카드 먼저(값·넓이·3년 N건 + 이력 보기·길찾기)
        if (!LG.matches) { bldCard(g.items, one, b, pl, label); return; }
        sendBld([b], true);
      });
      // 마우스를 올리면 알약이 커지며 이름·지번·거래 수가 위에 붙는다(누른 것처럼). 누르면 그 모양으로 고정 + 왼쪽에 전체 이력(2026-11-30 사용자)
      m.addTo(bldGroup);
      markerId.set(m, b.id);
      const from = prevOwner.get(b.id);
      if (from && !reduced() && !from.equals(ll) && slide(m, from, ll, false)) m.getElement()?.classList.remove('kk-new');
      bldByKey.set(key, m);
      for (const x of g.items) bldMarkers.set(x.id, m);
    });
    sendView([...ownerLL.keys()]);
    kk('건물 알약 배치', { 보이는알약: shown.length, 묶인건물: shown.reduce((n, g) => n + g.items.length - 1, 0), 빠진알약: prev.size, 확대: map.getZoom() });
    fadeOut(prev.values());
  };

  // 건물 단계: 화면 안 시·군·구 파일의 건물을 모두(고른 동만이 아니라). 요즘 거래 많은 순
  // 건물이 지금 페이지 동이 아니면(동 경계 너머) 그 동 페이지로 옮겨서 연다. 지도 확대·위치는 그대로(2026-11-30 '옆이 다른 지역이면 안 눌림')
  const bldFile = new Map<string, string>();
  const sendBld = (items: B[], one: boolean, area?: number) => {
    const b = items[0];
    const f = bldFile.get(b.id);
    const ids = items.map((x) => x.id);
    const hasList = !!document.getElementById('rent-bld'); // 이 화면에 '건물별 거래' 목록이 있나(동 화면만 있음)
    const pageOf = (dong: string) => (f ? dongAll.get(`${f}|${dong}`)?.feature.properties.h : undefined);
    const hOwn = pageOf(b.dong);
    const fire = () => document.dispatchEvent(one ? new CustomEvent('rent:bld-open', { detail: { id: b.id, file: f, area } }) : new CustomEvent('rent:bld-group', { detail: ids }));
    const go = (h: string, why: string) => {
      const u = new URL(h + location.search, location.href);
      u.hash = one ? `bld=${encodeURIComponent(b.id)}${area ? `~${area}` : ''}` : `bldg=${ids.map(encodeURIComponent).join(',')}`;
      kk('알약 → 다른 화면에서 열기', { 건물: b.name, id: b.id, 동: b.dong, 이유: why, 이동: decodeURIComponent(u.pathname) });
      if (ac.signal.aborted) return;
      syncing = true;
      void import('../soft-nav.ts').then((m) => m.navigate(u)).finally(() => { syncing = false; });
    };
    // ① 지금 화면 목록에서 열 수 있으면 여기서(같은 동, 또는 따로 페이지가 없는 동)
    if (hasList && ((f === fileOf() && b.dong === focus.dong) || !hOwn)) { kk('알약 → 이 화면에서 열기', { 건물: b.name, id: b.id, 동: b.dong, 묶음: items.length }); fire(); return; }
    // ② 그 건물 동의 페이지로
    if (hOwn) { go(hOwn, hasList ? '다른 동 건물' : '이 화면엔 건물 목록이 없음'); return; }
    // ③ 그 동 페이지가 없고(아파트만 있는 동 등) 이 화면에 목록도 없음 → 같은 시·군·구에서 가장 가까운 동 페이지로 가서 연다
    let best: { h: string; d: number } | null = null;
    const ll = L.latLng(b.lat!, b.lng!);
    for (const [k, lyr] of dongAll) {
      if (!k.startsWith(`${f}|`)) continue;
      const h = lyr.feature.properties.h; if (!h) continue;
      const d = (lyr as unknown as { getBounds(): Leaflet.LatLngBounds }).getBounds().getCenter().distanceTo(ll);
      if (!best || d < best.d) best = { h, d };
    }
    if (best) { go(best.h, `'${b.dong}'은 따로 페이지가 없어 가까운 동 화면에서 엶`); return; }
    kk('알약 → 열 곳 없음', { 건물: b.name, id: b.id, 동: b.dong, 파일: f ?? '(모름)' });
    toast(`${b.name || '이 건물'} 이력을 열 화면을 찾지 못했어요. ${b.dong} 목록에서 찾아 주세요.`);
  };
  let bldSeq = 0;
  const drawBld = async () => {
    const my = ++bldSeq;
    if (vl() !== 'bld' || !bsrc) { bldList = []; layoutBld(); return; }
    const fsn = filesInView(0.05);
    // 외곽선 파일은 건물 파일과 동시에 받기 시작한다(전엔 건물 파일 → 외곽선 차례로 받아 폰 첫 알약 11.9초, 2026-12-03 점검)
    if (osrc) { ol ??= makeOutlines(L, map, osrc, (b) => sendBld([b as B], true)); ol.warm(fsn); }
    fns ??= await import('../rent-bld.ts');
    if (my !== bldSeq || vl() !== 'bld') return;
    const t = fns.bldType();
    // 시·군·구 파일이 오는 대로 그 알약부터 그린다(2026-12-03 2차 점검: 화면에 걸친 3곳을 다 기다려, 미리 받아 둔 가운데 알약도 9초에 같이 떴음)
    const got: (Awaited<ReturnType<Fns['loadBld']>>)[] = fsn.map(() => null);
    let raf = 0;
    const relayout = () => {
      raf = 0;
      if (my !== bldSeq || vl() !== 'bld') return;
      const ok = got.filter((x): x is NonNullable<typeof x> => !!x);
      if (ok.length) { bldSpan = ok[0].span; bldFrom = ok[0].from; }
      bldList = ok.flatMap((x) => x.list).filter((b) => b.t === t && b.lat !== null && b.lng !== null).sort((a, b) => b.recent - a.recent || b.n - a.n);
      layoutBld();
    };
    const soon = () => { if (!raf) raf = requestAnimationFrame(relayout); };
    await Promise.all(fsn.map(async (f, i) => {
      const x = await fns!.loadBld(bsrc, f);
      if (!x || my !== bldSeq) return;
      x.list.forEach((b) => bldFile.set(b.id, f));
      const olDone = ol?.prepare([f], x.list);
      // 외곽선 자료는 아파트 알약 자리(단지 안쪽 가운데)를 정할 때만 필요하다 → 아파트가 아니면 알약 먼저, 외곽선(줌 16+)은 오면 덧그린다
      if (olDone && t === 2) await olDone;
      got[i] = x; soon();
      if (olDone && t !== 2) void olDone.then(soon);
    }));
  };
  // 건물 단계(줌 15) 바로 앞(줌 13~14)에서 멈추면 화면 가운데 시·군·구 건물·외곽선 파일과 알약 코드를 미리 받아 둔다
  // (2026-12-03 확대 속도 점검: 폰 느린 4G에서 줌 15 첫 알약이 코드 2.3초 + 파일 8초를 차례로 기다림). 가운데 한 곳만 받아 데이터를 아낀다
  let warmT = 0;
  const warmBld = () => {
    clearTimeout(warmT);
    if (!bsrc || mode().t === 'h' || vl() === 'bld' || map.getZoom() < Z_BLD - 2) return; // 원룸·다가구는 건물 알약이 없다
    warmT = window.setTimeout(() => {
      if (vl() === 'bld' || map.getZoom() < Z_BLD - 2) return;
      // 줌 13: 가운데 시·군·구 한 곳만(데이터 아끼기). 줌 14: 한 단계 더 확대하면 보일 가운데 절반(-0.25)에 걸친 시·군·구만
      // (2026-12-03 3차 점검: 화면 전체에 걸친 곳을 다 받으니 폰 2.6MB·느린 4G 18초로 네이버 타일과 대역폭을 다퉜음)
      const c = map.getCenter(), pt: [number, number] = [c.lng, c.lat];
      const mid = sgg.features.find((x) => inPoly(pt, x.geometry))?.properties.f;
      const fs = map.getZoom() >= Z_BLD - 1 ? filesInView(-0.25) : mid ? [mid] : [];
      if (!fs.length) return;
      if (osrc) { ol ??= makeOutlines(L, map, osrc, (b) => sendBld([b as B], true)); ol.warm(fs); }
      void import('../rent-bld.ts').then((m) => { fns ??= m; return Promise.all(fs.map((f) => m.loadBld(bsrc, f))); }).catch(() => null);
    }, 500);
  };
  const ac = new AbortController();
  // 전월세 화면 오른쪽 생활 툴바(2026-12-02 사용자): 동네 찾기(첫 화면) 지도에는 두지 않는다
  // 동네 찾기에서 같은 지도로 넘어와도 집값 화면이면 붙인다(2026-12-04)
  // 생활 편의 핀(약국·주차장…)은 이제 모든 지도 화면이 같이 쓰는 스위치 줄에서 켠다(설계도 0-3, sw-pins.ts)
  // 공공임대 접수 중(2026-12-05): 판 한 줄 [data-rm-p]을 누르면 공고 목록·접수 중 단지 핀(map/pubrent.ts). 켤 때만 자료를 받는다
  const pubOv = mountPubRent(ctx, L, map, ac.signal);
  const sig = { signal: ac.signal };
  // 동네 찾기 '중요한 것' 고르는 동안 지도가 바로 답한다(2026-12-02 시안 6A)
  if (kokOn()) void import('./kok-hint.ts').then((m) => m.kokHint(L, map, ac.signal));
  let bldPrev: { c: Leaflet.LatLng; z: number } | null = null;
  // 창밖·밤길(2026-12-03 B안): 건물을 열면 200m 원(걸어서 3분)과 가장 가까운 지상 철길까지 선·거리. 업소 자리는 그리지 않는다
  const nightL = L.layerGroup().addTo(map);
  if (!map.getPane('kk-night')) { const pn = map.createPane('kk-night'); pn.style.zIndex = '435'; pn.style.pointerEvents = 'none'; } // 건물 칠(410~430) 위
  type NightT = [number, string, number, number, number, string, number, number?, number?, number[]?];
  /** [위도, 경도, …] 볼록 껍질에서 r m 띄운 둥근 범위: 꼭짓점마다 원을 찍고 다시 볼록 껍질 */
  const bufferRing = (h: number[], r: number): [number, number][] => {
    const lat0 = h[0], mx = 111320 * Math.cos((lat0 * Math.PI) / 180), my = 110540, p: [number, number][] = [];
    for (let i = 0; i + 1 < h.length; i += 2) for (let k = 0; k < 32; k++) { const a = (k / 32) * 2 * Math.PI; p.push([(h[i + 1] - 127) * mx + r * Math.cos(a), (h[i] - lat0) * my + r * Math.sin(a)]); }
    p.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const cr = (o: number[], a: number[], b: number[]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), lo: [number, number][] = [], up: [number, number][] = [];
    for (const q of p) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
    for (const q of [...p].reverse()) { while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
    return [...lo.slice(0, -1), ...up.slice(0, -1)].map(([x, y]) => [y / my + lat0, x / mx + 127]);
  };
  const drawNight = (d: { lat: number | null; lng: number | null; night?: NightT | null } | null) => {
    nightL.clearLayers();
    if (d?.lat != null && d.lng != null && d.night) {
      const c: [number, number] = [d.lat, d.lng], [rm, , rla, rln, , , , fla, fln, hl] = d.night;
      const ring = { pane: 'kk-night', interactive: false, color: '#3B7366', weight: 1.5, opacity: 0.8, dashArray: '6 6', fillColor: '#3B7366', fillOpacity: 0.05 };
      // 큰 단지·건물은 외곽선에서 200m 띄운 둥근 범위(2026-12-03 사용자), 아니면 가운데 점에서 200m 원
      if (hl && hl.length >= 2) L.polygon(bufferRing(hl, 200), ring).addTo(nightL);
      else L.circle(c, { ...ring, radius: 200 }).addTo(nightL);
      if (rm && rm <= 300) {
        const o: [number, number] = fla && fln ? [fla, fln] : c, q: [number, number] = [rla, rln], mid: [number, number] = [(o[0] + q[0]) / 2, (o[1] + q[1]) / 2];
        L.polyline([o, q], { pane: 'kk-night', interactive: false, color: '#3B7366', weight: 2.5, opacity: 0.9 }).addTo(nightL);
        L.circleMarker(q, { pane: 'kk-night', interactive: false, radius: 4, color: '#3B7366', weight: 0, fillColor: '#3B7366', fillOpacity: 1 }).addTo(nightL);
        L.marker(mid, { interactive: false, keyboard: false, zIndexOffset: 1200, icon: L.divIcon({ className: 'mv-lbl-wrap', iconSize: [0, 0], html: `<span class="kk-night-d" style="position:absolute;transform:translate(-50%,-50%);white-space:nowrap">철길 ${rm >= 1000 ? (rm / 1000).toFixed(1) + 'km' : Math.max(10, Math.round(rm / 10) * 10) + 'm'}</span>` }) }).addTo(nightL);
      }
    }
  };
  document.addEventListener('rent:bld-focus', (e) => {
    const d = (e as CustomEvent<{ id: string | null; lat: number | null; lng: number | null; night?: NightT | null; stay?: boolean; keep?: boolean } | null>).detail;
    activeBld = d?.id ?? null;
    drawNight(d?.id ? d : null);
    // 전세↔월세 등으로 같은 건물을 다시 그리거나(stay) 종류가 바뀌어 닫힐 때(keep)는 지도를 옮기지 않는다(2026-12-03 사용자 '건물 상세 보다 지도 옮기고 바꾸면 위치가 바껴')
    if (d?.stay || d?.keep) { if (d.keep) bldPrev = null; layoutBld(); return; }
    // 건물을 닫으면 열기 전 보던 자리로 그대로(2026-12-01 사용자 '돌아가면 보던 위치에서 다시 이상한 곳으로'): 두 번 움직이지 않게
    // 열 때 자리를 적어 두고 touched를 켜서, 시트 높이가 바뀌며 부르는 resize()가 동 전체 맞추기(fit)로 다시 옮기지 않게 한다
    if (d?.lat != null && d.lng != null) {
      if (!bldPrev) bldPrev = { c: map.getCenter(), z: map.getZoom() };
      touched = true;
      map.setView([d.lat, d.lng], Math.max(map.getZoom(), 17), { animate: !reduced() });
    } else if (!d && bldPrev) {
      map.setView(bldPrev.c, bldPrev.z, { animate: false });
      bldPrev = null;
    }
    layoutBld();
  }, sig);
  document.addEventListener('rent:bld-hover', (e) => {
    const id = (e as CustomEvent<string>).detail;
    bldMarkers.get(id)?.openTooltip();
  }, sig);

  // ---- 확대·이동하면 다시 그리기 + 가운데 동네로 페이지 따라가기 ----
  let lastVl = '';
  let syncing = false;
  // 카드를 눌러 옮긴 경우(goArea): 그다음 따라가기는 '뒤로'로 돌아올 수 있게 기록을 쌓는다. 손으로 끌고 확대한 건 지금처럼 바꿔치기만(2026-12-02 점검: 카드로 시·군·구→동까지 들어간 뒤 '뒤로'가 전월세 첫 화면을 건너뛰고 이전 메뉴로 갔음)
  let tapNav = false;
  const sync = async () => {
    // 건물 이력이 열려 있으면(html.bld-on, 폰은 #bld=·#bldg=도) 따라가지 않는다: 따로 페이지가 없는 동(최근 1년 거래 0, 3년 이력만)의 건물을 열면
    // 지도가 그 건물로 옮겨 간 뒤 시·군·구 화면으로 넘어가 이력이 바로 닫혔다(2026-12-02 전체 점검, 안성 아양동). 닫은 뒤 움직이면 다시 따라간다
    if (ac.signal.aborted) return; // 다른 메뉴로 넘어간 뒤 늦게 온 따라가기(지도 멈춤)로 전월세에 되돌아오지 않게
    const tap = tapNav; tapNav = false;
    if (!tap && (document.documentElement.classList.contains('bld-on') || /^#bldg?=/.test(location.hash))) return;
    if (!touched || budget || cmpOn() || kokOn() || document.documentElement.dataset.tour === '1') return;
    if (meHeld()) return; // 내 위치로 옮긴 자리면 그 동 화면으로 따라가지 않는다(서버·주소창·분석 도구에 내 동이 남지 않게, geo-hold.ts) // 둘러보기 핀(map/tour.ts)을 보는 중엔 따라가지 않는다
    const c = map.getCenter(), pt: [number, number] = [c.lng, c.lat];
    const s = sgg.features.find((f) => inPoly(pt, f.geometry))?.properties;
    // 단계 값은 주차장과 같다(base.ts SYNC_Z). 동 화면이 없는 동(아파트만 있는 동 등)은 시·군·구 화면에 머문다
    // 원룸·다가구는 건물 단계가 없어 동 화면을 H_DONG부터 따라간다(동 화면을 연 거리에서 조금 움직여도 시·군·구로 튀지 않게)
    const z = map.getZoom();
    const lv = mode().t === 'h' && z >= H_DONG && z < Z_BLD ? 'dong' : syncLevel(z);
    let href: string | null = '/rent/';
    if (lv !== 'home' && s?.h) {
      href = lv === 'sido' ? s.h.split('/').slice(0, 3).join('/') + '/' : s.h;
      if (lv === 'dong') { for (const [k, l] of dongAll) if (k.startsWith(`${s.f}|`) && inPoly(pt, l.feature.geometry)) { href = l.feature.properties.h ?? s.h; break; } }
    }
    // 콕보기 동 페이지(html[data-kokd]): 지도를 옮기면 옆 동의 콕보기 동 페이지로만 따라간다(전월세 화면으로 넘어가지 않게, 조건 주소 유지)
    if (document.documentElement.dataset.kokd === '1') {
      if (lv !== 'dong' && lv !== 'bld') return;
      const p = (href ?? '').split('/').filter(Boolean);
      if (p.length !== 4) return;
      href = `/kok/${p.slice(1).join('/')}/`;
    }
    if (!href || href === location.pathname) return;
    syncing = true;
    const { navigate } = await import('../soft-nav.ts');
    await navigate(new URL(href + location.search, location.href), tap, true);
    syncing = false;
  };
  let tmr = 0;
  map.on('moveend', () => {
    clearTimeout(tmr);
    tmr = window.setTimeout(async () => {
      keep();
      const v = vl();
      if (v !== lastVl) { lastVl = v; const h = document.documentElement; h.dataset.vl = v;
        // 단계가 바뀌면 핀이 통째로 바뀐다: 옛 핀이 뚝 사라지지 않고 새 핀과 맞바뀌게. 값 이름표를 눌러 온 길이면 이미 맞바꾸는 중이거나 방금 맞바꿨으니
        // 또 붙들지도, 새 핀을 다시 '처음 나타남'으로 움직이지도 않는다(2026-12-07 잼: 새 건물 핀이 떴다가 흐려졌다가 다시 떴음)
        if (!holdRecent(map, 1500)) { holdPins(map); h.classList.add('vl-anim'); setTimeout(() => h.classList.remove('vl-anim'), 450); arm(map); } }
      await drawDongs();
      sggLayer.setStyle((f) => sggStyle((f as Feat<SggP>).properties));
      drawSel(); drawLabels(); void drawBld(); warmBld();
      if (flashAt) { const pt: [number, number] = [flashAt[1], flashAt[0]]; flashAt = null; for (const l of dongAll.values()) if (inPoly(pt, l.feature.geometry)) { flashArea(L, flashes, l.feature.geometry, 'v2-line'); break; } }
      tellBounds();
      void sync();
    }, 60); // 140 → 60: 확대가 멈춘 뒤 이름표가 늦게 바뀌던 것(2026-12-01)
  });

  const tellBounds = () => { if (!kokOn()) return; const b = map.getBounds(); document.dispatchEvent(new CustomEvent('kok:bounds', { detail: { s: b.getSouth(), w: b.getWest(), n: b.getNorth(), e: b.getEast(), z: map.getZoom() } })); };
  // ---- 다시 그리기 ----
  // 화면에 깔린 모든 시·군·구의 동 칸을 다시 칠한다(지금 페이지 시·군·구만 칠하면 이웃 동 색이 옛 값으로 남았다, 2026-11-30)
  const restyle = () => { sggLayer.setStyle((f) => sggStyle((f as Feat<SggP>).properties)); for (const l of dongLayers.values()) l.setStyle((f) => dongStyle((f as Feat<DongP>).properties)); drawLabels(); };
  const apply = async (animate: boolean) => {
    if (budget && level() === 'home' && !counts) await loadCounts();
    await fit(animate && !reduced());
    lastVl = vl(); document.documentElement.dataset.vl = lastVl;
    await drawDongs();
    sggLayer.setStyle((f) => sggStyle((f as Feat<SggP>).properties));
    drawSel(); drawLabels();
    void drawBld();
  };
  const keep = () => map.getContainer().classList.toggle('kk-keep', mode().t === 'h' || kokd() || kokOn()); // 동네 찾기 동 화면: 건물 단계 거리여도 동 카드를 보인다
  keep();
  let modeT = mode().t;
  // 폰: 건물 카드를 연 채 아파트→빌라로 바꾸면 핀은 사라지는데 카드만 남았다(2026-12-03 버그 찾기 40번). 종류가 바뀌면 건물 카드를 닫는다(전세↔월세는 그대로)
  // '재계약' 보기일 때 지도 숫자가 무엇인지 한 줄(2026-12-04, 숫자마다 기준 보이기)
  const rnLegend = () => {
    // 2026-12-04 전체 설계도: 지도 위 따로 뜬 설명 상자 대신 칩 줄 '보기' 판 안 작은 기준 글자로
    let lg = document.querySelector<HTMLElement>('.rn-legend');
    if (!rnOn() && !slOn()) { lg?.remove(); return; }
    const at = document.querySelector(`#main .v-rentmode [data-l="${slOn() ? '조건' : '보기'}"]`);
    if (lg && at && lg.parentElement !== at) at.append(lg);
    if (!lg && at) { lg = document.createElement('span'); lg.className = 'kd-mlegend rn-legend'; at.append(lg); }
    if (lg) lg.innerHTML = slOn() ? '최근 1년' : '같은 집 앞뒤 · 12개월' /* 종류·전세/월세는 바로 옆 칩에 보여 뺌(2026-12-07 결정 6번: 칩 줄 한 줄) */;
  };
  rnLegend();
  document.addEventListener('rent:mode', rnLegend, sig);
  // 폰 집값: 지도에 숫자만 있고 무엇의 값인지 없었다(2026-12-08 처음 온 손님 5초 검사에서 유일하게 막힘) → 칩 줄 밑 작은 기준 글자 한 줄
  const pKey = () => {
    let k = document.querySelector<HTMLElement>('.rp-key');
    const show = !kokOn() && !kokd() && !rnOn() && !slOn() && !chgOn() && !matchMedia('(min-width: 1024px)').matches;
    if (!show) { k?.remove(); return; }
    if (!k) { k = document.createElement('p'); k.className = 'rp-key'; document.getElementById('map-pane')?.append(k); }
    k.textContent = mode().k === 'j' ? '전세 보증금 · 최근 1년 가운데 값' : '보증금/월세 · 최근 1년 가운데 값';
  };
  pKey();
  document.addEventListener('rent:mode', pKey, sig);
  ac.signal.addEventListener('abort', () => document.querySelector('.rp-key')?.remove());
  document.addEventListener('rent:mode', () => { keep(); lastVl = vl(); document.documentElement.dataset.vl = lastVl; restyle(); activeBld = null; if (mode().t !== modeT) { modeT = mode().t; ctx.unpick?.('bld:'); } void drawBld(); }, sig);
  document.addEventListener('rent:cmp', () => {
    // 건물 단계에선 동 칸이 안 보인다 → 비교를 시작하면 동 단계로 한 칸 물러나 옆 동네 가격이 보이게
    if (cmpOn() && vl() === 'bld') map.setZoom(Z_DONG + 1, { animate: !reduced() });
    restyle(); for (const lyr of dongLayers.values()) lyr.setStyle((f) => dongStyle((f as Feat<DongP>).properties)); }, sig);
  document.addEventListener('kok:counts', (e) => { kokHit = (e as CustomEvent<Record<string, number> | null>).detail; keep(); restyle(); }, sig);
  document.addEventListener('kok:redraw', () => restyle(), sig);
  let destM: Leaflet.Marker | null = null;
  const candL = L.layerGroup().addTo(map);
  let linkSeq = 0;
  document.addEventListener('kok:info', (e) => {
    kokInfo = (e as CustomEvent<KokInfo | null>).detail;
    if (destM) { destM.remove(); destM = null; }
    const d = kokInfo?.dest;
    candL.clearLayers();
    if (kokInfo?.only) Object.entries(kokInfo.only).forEach(([c, [la, ln, n]]) => {
      const i = kokInfo!.top.indexOf(c), v = kokInfo!.lab?.[c] ?? '';
      L.marker([la, ln], { interactive: false, keyboard: false, zIndexOffset: 1500, icon: L.divIcon({ className: 'mv-lbl-wrap', iconSize: [0, 0], html: `<span class="kk-area is-sel kk-tl"><s>${esc(n)}</s><b>${unit(v)}</b></span>` }) }).addTo(candL);
    });
    // 담은 동네 나란히(2026-12-03 A2안): 고른 줄의 갈 곳(역·밤 소아과·천·공원·출퇴근 곳)까지 점선 + 끝 점 + 이름표
    // 점선은 동네에서 갈 곳까지 그려지듯 이어지고(0.4초), 다 이어지면 끝 점·이름표가 톡(2026-12-03 핀 움직임)
    const lk = ++linkSeq;
    for (const x of kokInfo?.links ?? []) {
      const line = L.polyline([x.from, x.from], { interactive: false, color: '#3B7366', weight: 2.5, opacity: 0.9, dashArray: '5 7', lineCap: 'round' }).addTo(candL);
      L.circleMarker(x.from, { interactive: false, radius: 4, color: '#3B7366', weight: 0, fillColor: '#3B7366', fillOpacity: 1 }).addTo(candL);
      growLine(line, x.from, x.to, L, () => {
        if (lk !== linkSeq || !x.n) return; // 다른 줄을 골랐거나, 출퇴근 곳(목적지 핀 하나로)
        arm(map);
        L.circleMarker(x.to, { interactive: false, radius: 6, color: '#3B7366', weight: 2.5, fillColor: '#fff', fillOpacity: 1 }).addTo(candL);
        L.marker(x.to, { interactive: false, keyboard: false, zIndexOffset: 1400, icon: L.divIcon({ className: 'mv-lbl-wrap ex-wrap', iconSize: [0, 0], html: `<span class="ex-lbl"><b>${esc(x.n)}</b>${x.t ? `<s>${esc(x.t)}</s>` : ''}</span>` }) /* 표준 잎 핀 */ }).addTo(candL);
      });
    }
    // 둘이 살아요: 함께 사는 사람이 자주 오가는 곳(2026-12-03 버그 5)
    if (kokInfo?.dest2) L.marker(kokInfo.dest2.ll, { interactive: false, keyboard: false, zIndexOffset: -1010, icon: L.divIcon({ className: 'rp-wrap', iconSize: [0, 0], html: repPin('with', kokInfo.dest2.n) }) }).addTo(candL);
    if (d) destM = L.marker(d.ll, { interactive: false, keyboard: false, zIndexOffset: -1000, /* 동 이름표(1등 등)를 가리지 않게 아래로(2026-12-03 버그 68) */ icon: L.divIcon({ className: 'rp-wrap', iconSize: [0, 0], html: repPin('work', d.n) }) }).addTo(map);
    if ((map as unknown as { _loaded?: boolean })._loaded) drawLabels(); // 첫 자리를 잡기 전이면 처음 그릴 때 같이 그린다
  }, sig);
  // 목록에서 동을 고르면 그 동으로(확대가 낮으면 동 단계까지)
  document.addEventListener('kok:go', (e) => { const d = (e as CustomEvent<[number, number] | { ll: [number, number]; z: number }>).detail; const ll = Array.isArray(d) ? d : d.ll; touched = true; flashAt = ll; map.flyTo(ll, Array.isArray(d) ? Math.max(map.getZoom(), Z_DONG + 1) : d.z ?? Z_DONG, { animate: !reduced(), duration: 0.9, easeLinearity: 0.2 }); }, sig); // 동네 찾기로 찾은 동: 부드럽게 날아가 한 번 번쩍(2026-12-01 사용자)
  document.addEventListener('kok:ask', tellBounds, sig);
  // 담은 동네 나란히: 담은 동네·출퇴근 곳이 한 화면에 다 보이게
  // 담은 동네 나란히(주소로 바로 열 때)는 kok:fit이 지도보다 먼저 나가 수도권 전체에 멈춰 있었다(2026-12-03 버그 찾기 39번) → 남겨 둔 점(html[data-kok-fit])을 지도가 뜰 때 읽는다
  const fitPts = (pts: [number, number][]) => { delete document.documentElement.dataset.kokFit; if (!pts.length) return; touched = true; const cm = !!document.documentElement.dataset.kokCmap; /* 폰 나란히 지도 카드가 아래를 가린다 */ map.flyToBounds(L.latLngBounds(pts.map((p) => L.latLng(p[0], p[1]))), { paddingTopLeft: cm ? [24, 110] : [40, 90], paddingBottomRight: cm ? [130, (document.getElementById('kok-cmap')?.offsetHeight ?? 220) + 20] : [150, 40], maxZoom: Z_DONG + 1, animate: !reduced(), duration: 0.8 }); };
  document.addEventListener('kok:fit', (e) => fitPts((e as CustomEvent<[number, number][]>).detail), sig);
  { try { const p = JSON.parse(document.documentElement.dataset.kokFit ?? 'null') as [number, number][] | null; if (kokOn() && p?.length) requestAnimationFrame(() => fitPts(p)); } catch { /* 없음 */ } }
  document.addEventListener('rent:budget', (e) => {
    budget = (e as CustomEvent<Budget | null>).detail;
    void loadCounts().then(() => { restyle(); if (budget) announce('지도 카드를 예산 안 동네 수로 바꿨어요.'); });
  }, sig);
  map.on('click', () => { /* 빈 곳: 아무것도 안 함 */ });
  let meMarker: Leaflet.Marker | null = null;
  let touched = false;
  // 공유 링크로 결과를 바로 열면 kok:go가 지도보다 먼저 나간다 → 지도가 뜨면 남겨 둔 자리로(2026-12-01 다듬기: 수도권 전체에 멈춰 있었다)
  {
    const last = (window as unknown as { __kok?: { hit: Record<string, number> | null; info: KokInfo | null } }).__kok; if (kokOn() && last) { kokHit = last.hit; document.dispatchEvent(new CustomEvent('kok:info', { detail: last.info })); if ((map as unknown as { _loaded?: boolean })._loaded) restyle(); } }
  watchTouch(map, () => { touched = true; }, ac.signal);
  // 찾기·#bld=로 연 건물이 있으면 그 건물로(2026-12-01 사용자 '위치는 건물 포커스 시켜 줘'). 동 맞춤이 끝난 뒤에 덮어쓴다
  const goBld = () => {
    const p = (window as unknown as { kkBldAt?: { id: string; lat: number; lng: number; night?: NightT | null } | null }).kkBldAt;
    if (!p) return false;
    activeBld = p.id; touched = true;
    drawNight(p);
    map.setView([p.lat, p.lng], Math.max(map.getZoom(), 17), { animate: false });
    layoutBld();
    return true;
  };
  await apply(false);
  goBld();
  // 처음 맞춤(fit)이 끝난 뒤에 남겨 둔 출퇴근 곳 자리로(맞춤이 날아가던 자리를 덮어썼다)
  { const h = document.documentElement.dataset; const at = h.kokAt?.split(',').map(Number); delete h.kokAt; if (kokOn() && at?.length === 3 && at.every(Number.isFinite)) { touched = true; map.setView([at[0], at[1]], at[2], { animate: false }); } }
  tellBounds();
  document.addEventListener('map:myrent', () => drawLabels(), { signal: ac.signal });
  mountTour(L, map, ac.signal); // 둘러보기·축제 핀(켜져 있을 때만 그린다, 처음 맞춤 뒤에)

  return {
    focus(f, quiet) {
      focus = f; showGhost(null);
      // 지도를 움직여 바뀐 페이지: 위치는 그대로, 테두리·이름표만 새 초점으로
      if (quiet || syncing) { void drawDongs().then(() => { sggLayer.setStyle((x) => sggStyle((x as Feat<SggP>).properties)); drawSel(); drawLabels(); }); return; }
      touched = false; wantFlash = true; void apply(true).then(goBld);
    },
    hover(key) {
      if (!key) { showGhost(null); return; }
      const d = dongByK.get(key) ?? (focus.sido ? sggByF.get(`${focus.sido}__${key}`) : undefined) ?? sggByF.get(key);
      showGhost(d ? d.feature.geometry : null);
    },
    me(pt) {
      meMarker?.remove();
      meMarker = L.marker([pt.lat, pt.lng], { icon: meIcon(L), interactive: false, keyboard: false, zIndexOffset: 2000 }).addTo(map);
    },
    // 모바일은 지도 화면이 열리면서 크기가 바뀐다: 아직 손대지 않았으면 새 크기로 다시 맞춘다(첫 화면이 확대돼 잘려 보이던 문제)
    resize() { map.invalidateSize(); return touched ? undefined : fit(false).then(goBld); },
    reveal(tries = 0) {
      // 고른 건물 > 고른 동 순으로, 지금 보이는 칸(가장자리 12% 안쪽) 밖이면 그쪽으로 옮긴다
      const m = activeBld ? bldMarkers.get(activeBld) : null; // 묶음이어도 그 알약 자리
      const d = focus.dong ? dongByK.get(focus.dong) : null;
      const at = m ? m.getLatLng() : d ? (d as unknown as Leaflet.Polygon).getBounds().getCenter() : null;
      if (!at) return;
      // 고른 동은 경계 가운데가 아니라 화면에 보이는 그 동 이름표(모서리 콕 카드 몸통) 자리로 잰다
      const selEl = !m ? labelItems.map((it) => it.m.getElement()?.querySelector<HTMLElement>('.kk-area.is-sel')).find((e) => e?.offsetWidth) : null;
      // 맞춘 뒤 이름표를 다시 그리는 중이면 조금 기다렸다 잰다(경계 가운데로 옮기면 건물 자리로 맞춘 화면이 어긋났다)
      if (!m && !selEl && tries < 6) { setTimeout(() => this.reveal!(tries + 1), 250); return; }
      // 폰: 지도 위를 덮는 머리줄·칩·안내(위)와 '목록으로 보기'(아래)를 뺀 칸 가운데로(이름표가 칩 밑에 깔리던 문제)
      const box = map.getContainer().getBoundingClientRect();
      let top = 0, bot = box.height;
      for (const e of document.querySelectorAll<HTMLElement>('.v-hd, .leaflet-top .leaflet-control')) { const r = e.getBoundingClientRect(); if (r.height && r.top < box.top + box.height / 2) top = Math.max(top, r.bottom - box.top); }
      const tg = document.getElementById('sh-toggle')?.getBoundingClientRect(); if (tg?.height) bot = Math.min(bot, tg.top - box.top);
      const sr = selEl?.getBoundingClientRect();
      const pt = sr ? L.point(sr.left + sr.width / 2 - box.left, sr.top + sr.height / 2 - box.top) : map.latLngToContainerPoint(at);
      const okY = pt.y > top + 40 && pt.y < bot - 40, okX = pt.x > box.width * 0.12 && pt.x < box.width * 0.88;
      if (touched && okX && okY) return;
      if (!touched && okX && Math.abs(pt.y - (top + bot) / 2) < (bot - top) * 0.2) return;
      const shift = L.point(box.width / 2 - pt.x, (top + bot) / 2 - pt.y);
      map.panBy(shift.multiplyBy(-1), { animate: !reduced() });
    },
    destroy() { closeStack(); ac.abort(); clearTimeout(tmr); pubOv?.destroy(); releaseMap(map); },
  };
}
