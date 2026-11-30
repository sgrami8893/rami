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
import type * as Leaflet from 'leaflet';
import { kk } from './log.ts';
import { createMap, placeLabels, esc, LG, meIcon, reduced } from './base.ts';
import type { Ctx, Focus, Layer, Pick } from './shell.ts';
import { rentMode } from '../v2-rent-mode.ts';
import { announce } from '../copy.ts';
import { current as currentBudget, judge, loadIndex, countStep, ROOM_COLORS, OVER, type Budget } from '../rent-budget-core.ts';

type M = (number | null)[];
// '1년 변화' 보기(2026-11-30, html[data-rc="1"]): ch = [빌라 전세, 빌라 월세, 오피스텔 …, 아파트 …] 최근 12개월 중위 vs 그 전 12개월(%).
// 색은 판정 없는 두 색(내림 = 모래색, 오름 = 자두색) + 가운데 회색(±2% 안쪽). 빨강·초록·파랑 쓰지 않음.
const CHG_COLORS = ['#A88A3E', '#E2D3A4', '#CDD2D8', '#E3C3D6', '#A8558A', '#6B1F57'];
const chgOn = () => document.documentElement.dataset.rc === '1';
const pct = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : '±'}${Math.abs(v).toLocaleString('ko-KR')}%`;
type SggP = { f: string; nm: string; sd: string; l: [number, number]; n: number; h: string | null; m: M; ch?: M };
type DongP = { k: string; c: string; l: [number, number]; n: number; h: string | null; m: M; ch?: M };
type Feat<P> = { type: 'Feature'; properties: P; geometry: GeoJSON.Geometry };
type SggFC = { features: Feat<SggP>[]; low: number; breaks: Record<string, number[]> };

const COLORS = ['#FDF0C4', '#FBCB7A', '#F59A4E', '#E4634A', '#B23A5B', '#6B1F57'];
const LOWC = '#E3E6EA';
/** 첫 화면 범위에서 뺄 먼 섬 지역 */
const FAR = new Set(['incheon__ongjin-gun']);
// 경계선(2026-11-27 사용자 '흰 선 안 보임' → '검정 외곽 구려'): 칸 채움색과 같은 계열을 한 톤 진하게(자두 쪽으로 섞음) 가는 선.
// 검정·흰 선 없이도 칸 사이가 또렷하고, 색 단계와 어울린다. 고른 곳은 자두색
const LINE = { opacity: 0.9, weight: 1 };
const deep = (hex: string) => { const n = parseInt(hex.slice(1), 16); const m = (c: number, t: number) => Math.round(c * 0.62 + t * 0.38); return `#${((m(n >> 16, 0x6B) << 16) | (m((n >> 8) & 255, 0x1F) << 8) | m(n & 255, 0x57)).toString(16).padStart(6, '0')}`; };
// 모바일은 경계선을 가늘고 옅게(작은 화면에 동 경계가 거미줄처럼 보이지 않게, 2026-11-30)
const line = (fill: string): Leaflet.PathOptions => (LG.matches ? { ...LINE, color: deep(fill) } : { ...LINE, color: deep(fill), weight: 0.8, opacity: 0.45 });
const short = (v: number) => (v >= 10000 ? `${(Math.round(v / 1000) / 10).toString()}억` : `${v.toLocaleString('ko-KR')}만`);
const fmt = (v: number, k: 'j' | 'w') => (chgOn() ? pct(v) : k === 'j' ? short(v) : `월 ${v}만`);

export async function mount(ctx: Ctx): Promise<Layer> {
  const { canvas, pane } = ctx;
  const src = canvas.dataset.src || '/geo/rent/';
  const bsrc = canvas.dataset.bsrc || '';
  let focus = JSON.parse(canvas.dataset.focus || '{}') as Focus;
  const [{ L, map }, sgg] = await Promise.all([createMap(canvas), fetch(`${src}sgg.json`).then((r) => r.json() as Promise<SggFC | null>)]);
  if (!sgg) throw new Error('rent geo missing');
  const emd = new Map<string, Promise<{ features: Feat<DongP>[] } | null>>();
  const loadEmd = (file: string) => {
    if (!emd.has(file)) emd.set(file, fetch(`${src}${encodeURIComponent(file)}.json`).then((r) => (r.ok ? r.json() : null)).catch(() => { emd.delete(file); return null; }));
    return emd.get(file)!;
  };

  // ---- 값·색 ----
  const mode = () => rentMode();
  const idx = () => { const m = mode(); return (m.t === 'v' ? 0 : m.t === 'o' ? 3 : 6) + (m.k === 'j' ? 0 : 1); };
  const metric = () => { const m = mode(); return `${m.t}${m.k}`; };
  // 거래 적음 판정은 보는 세계의 거래 수로(아파트는 na, 2026-11-27 제미나이 13:55)
  const chIdx = () => { const m = mode(); return (m.t === 'v' ? 0 : m.t === 'o' ? 2 : 4) + (m.k === 'j' ? 0 : 1); };
  // 1년 변화는 두 해 모두 30건 이상일 때만 값이 있다(rent-trend.ts YOY_MIN)
  const valueOf = (p: { n: number; na?: number; m: M; ch?: M }) => (chgOn() ? p.ch?.[chIdx()] ?? null : (mode().t === 'a' ? p.na ?? 0 : p.n) >= sgg.low ? p.m[idx()] ?? null : null);
  const colorOf = (v: number | null) => {
    if (v === null) return LOWC;
    if (chgOn()) return CHG_COLORS[v < -5 ? 0 : v < -2 ? 1 : v <= 2 ? 2 : v <= 5 ? 3 : v <= 10 ? 4 : 5];
    const b = sgg.breaks[metric()] ?? [];
    let i = 0; while (i < b.length && v >= b[i]) i++;
    return COLORS[Math.min(i, 5)];
  };
  const kindLabel = () => { const m = mode(); return `${m.t === 'v' ? '빌라' : m.t === 'o' ? '오피스텔' : '아파트'} ${m.k === 'j' ? '전세' : '월세'}`; };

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

  const Z_DONG = 12, Z_BLD = 15;
  const vl = () => { const z = map.getZoom(); return z >= Z_BLD ? 'bld' : z >= Z_DONG ? 'dong' : 'sgg'; };
  const dongLayers = new Map<string, Leaflet.GeoJSON>();
  const dongAll = new Map<string, Leaflet.Path & { feature: Feat<DongP> }>(); // `${file}|${동}`
  // 모바일은 칸 색을 절반으로 옅게, 건물 단계에선 색 없이(2026-11-30 '모바일 깔끔하게': 작은 화면에선 가격 글자가 답, 색은 거들기만)
  const mf = () => (LG.matches ? 1 : 0.5);
  const sggStyle = (p: SggP): Leaflet.PathOptions => {
    // 동이 깔린 시·군·구는 채우지 않고 테두리만(동 칸이 위에 깔림)
    if (vl() !== 'sgg' && dongLayers.has(p.f)) return { fillOpacity: 0, color: '#6B1F57', weight: (p.f === fileOf() ? 2 : 1.2) * (LG.matches ? 1 : 0.7), opacity: p.f === fileOf() ? 0.75 : 0.45, className: 'rm-edge' };
    if (budget && level() === 'home' && vl() === 'sgg') {
      const c = counts?.get(p.f) ?? 0;
      { const fc = c ? ROOM_COLORS[countStep(c)] : OVER; return { fillColor: fc, fillOpacity: (c ? 0.24 : 0.16) * mf(), ...line(fc) }; }
    }
    const v = valueOf(p);
    return { fillColor: colorOf(v), fillOpacity: (v === null ? 0.16 : 0.24) * mf(), ...line(colorOf(v)) };
  };
  const dongStyle = (p: DongP): Leaflet.PathOptions => {
    const v = valueOf(p);
    const sel = focus.dong === p.k;
    // 동 단계(건물 알약이 주인공)는 칸을 옅게: 알약·배경지도가 묻히지 않게
    if (vl() === 'bld') return { fillColor: colorOf(v), fillOpacity: LG.matches ? (sel ? 0.1 : 0.14) : 0, ...line(colorOf(v)) };
    return { fillColor: colorOf(v), fillOpacity: (v === null ? 0.16 : sel ? 0.42 : 0.24) * mf(), ...line(colorOf(v)) };
  };

  // 강조선(마우스·고른 동): 맨 위 칸에 흰 3px + 그림자. 누를 수 없음
  const lines = L.layerGroup().addTo(map);
  let ghost: Leaflet.Layer | null = null;
  let selLine: Leaflet.Layer | null = null;
  const outline = (g: GeoJSON.Geometry, sel: boolean) => L.geoJSON(g as GeoJSON.GeoJsonObject, { pane: 'v2-line', interactive: false,
    style: { color: '#6B1F57', weight: sel ? 2.5 : 2, opacity: sel ? 1 : 0.55, fill: false, className: sel ? 'rm-sel' : 'rm-hov' } });
  // 고른 동·마우스 칸: 검정선 대신 흰 선 + 은은한 그림자(고른 동은 자두색 번짐)로 '떠오른' 느낌(2026-11-26 사용자 '검정 외곽선 구려')

  // 콕콕 마커 v5: 숫자는 크게, 단위(억·만·곳·건)는 작게
  const unit = (t: string) => esc(t).replace(/(억|만|곳|건)/g, '<small>$1</small>');
  // ---- 라벨 ----
  const labels = L.layerGroup().addTo(map);
  let labelItems: { m: Leaflet.Marker; pri: number; w: number; h: number }[] = [];
  // 라벨 v3(2026-11-26 '지도 더 편하게·예쁘게'): 이름(작은 회색) + 값 배지(그 칸의 단계 색, 진한 두 단계는 흰 글자). 칸 채움은 옅게 → 숫자가 주인공
  const DARK = new Set(['#B23A5B', '#6B1F57']);
  const addLabel = (ll: [number, number], name: string, val: string | null, pri: number, muted = false, color?: string, sel = false, bg = false) => {
    const w = Math.max(name.length, (val ?? '').length) * 13 + 20;
    const m = L.marker([ll[0], ll[1]], { interactive: false, keyboard: false, icon: L.divIcon({ className: 'mv-lbl-wrap', iconSize: [0, 0],
      html: `<span class="kk-area${muted || !val ? ' is-muted' : ''}${sel ? ' is-sel' : ''}${bg ? ' is-bg' : ''}" style="--c:${color ?? '#fff'};--t:${color && DARK.has(color) ? '#fff' : '#191F28'}"><s>${esc(name)}</s>${val ? `<b>${unit(val)}</b>` : ''}</span>` }) });
    m.addTo(labels);
    labelItems.push({ m, pri, w, h: val && !bg ? 46 : 24 });
  };
  const layoutLabels = () => {
    const sorted = [...labelItems].sort((a, b) => b.pri - a.pri);
    placeLabels(sorted.map((it) => { const pt = map.latLngToContainerPoint(it.m.getLatLng()); return { el: it.m.getElement()!, x: pt.x, y: pt.y, w: it.w, h: it.h }; }).filter((x) => x.el));
  };
  map.on('zoomend moveend', layoutLabels);

  const drawLabels = () => {
    labels.clearLayers(); labelItems = [];
    const k = mode().k;
    const view = map.getBounds().pad(0.1);
    const inView = (ll: [number, number]) => view.contains([ll[0], ll[1]]);
    if (vl() === 'sgg') {
      for (const f of sgg.features) {
        const p = f.properties;
        if (!inView(p.l)) continue;
        if (budget && level() === 'home') { const c = counts?.get(p.f) ?? 0; addLabel(p.l, p.nm, c ? `${c}곳` : null, c * 1000 + p.n, !c, c ? ROOM_COLORS[countStep(c)] : undefined); continue; }
        const v = valueOf(p);
        if (v === null) continue; // 거래가 적어 숫자가 없는 곳은 이름표도 띄우지 않는다(2026-11-30 사용자)
        addLabel(p.l, p.nm, fmt(v, k), p.n, false, colorOf(v));
      }
    } else {
      const bld = vl() === 'bld';
      for (const [key, lyr] of dongAll) {
        const p = lyr.feature.properties;
        if (!inView(p.l)) continue;
        const mine = key === `${fileOf()}|${focus.dong}`;
        const v = valueOf(p);
        if (v === null && !mine) continue; // 숫자 없는 동은 이름표 없이(고른 동은 어디인지 보이게 남김)
        // 건물 단계: 동 이름표는 작은 흰 한 줄(건물 알약이 주인공)
        addLabel(p.l, p.k, v === null ? null : fmt(v, k), (mine ? 1e9 : 0) + p.n, v === null, colorOf(v), mine && !bld, bld);
      }
    }
    requestAnimationFrame(layoutLabels);
  };

  // ---- 고르기·마우스 ----
  const pickOf = (p: SggP | DongP, isDong: boolean): Pick => {
    const name = isDong ? (p as DongP).k : `${(p as SggP).sd} ${(p as SggP).nm}`;
    const key = isDong ? (p as DongP).k : sggKey((p as SggP).f);
    if (!isDong && budget && level() === 'home') {
      const c = counts?.get((p as SggP).f) ?? 0;
      return { key, title: name, value: c ? `예산 안 동네 ${c}곳` : '예산 안 동네 없음', sub: `최근 12개월 거래 ${p.n.toLocaleString('ko-KR')}건`, href: p.h };
    }
    const v = valueOf(p);
    const m = mode();
    const dep = m.k === 'w' ? p.m[idx() + 1] : null;
    // 거래가 적어 동 페이지가 없거나 숫자가 없는 동: 막다른 카드 대신 그 시·군·구 시세로 보낸다
    const up = isDong && (v === null || !p.h) ? sggByF.get(fileOf() ?? '')?.feature.properties : undefined;
    const upHref = up?.h && up.h !== location.pathname ? up.h : null;
    return {
      key, title: name, href: upHref ?? p.h,
      linkLabel: upHref ? `${up!.nm} 전체 시세 보기` : undefined,
      value: v === null ? undefined : chgOn() ? `${kindLabel()} 중위 1년 전보다 ${pct(v)}` : m.k === 'j' ? `${kindLabel()} 중위 ${short(v)}` : `${kindLabel()} 중위 ${dep !== null ? `${short(dep)} / ` : ''}월 ${v}만`,
      sub: chgOn() ? '최근 12개월과 그 전 12개월 중위 비교' : `최근 12개월 거래 ${p.n.toLocaleString('ko-KR')}건`,
      note: v === null && chgOn() ? '두 해 중 거래가 30건 안 되는 해가 있어 변화를 계산하지 않아요.' : v === null ? `${p.n ? '거래가 적어 숫자를 비교하지 않아요.' : '최근 12개월 거래가 없어요.'}${upHref ? ' 시·군·구 전체 시세는 볼 수 있어요.' : ''}` : undefined,
    };
  };
  const tip = (pk: Pick) => {
    const d = document.createElement('div');
    const t = document.createElement('strong'); t.className = 'rm-tip-path'; t.textContent = pk.title;
    const s = document.createElement('span'); s.className = 'rm-tip-val'; s.textContent = pk.value ?? pk.note ?? '';
    d.append(t, s);
    return d;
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
  const bind = (lyr: Leaflet.Path, isDong: boolean) => {
    const f = (lyr as unknown as { feature: Feat<SggP | DongP> }).feature;
    lyr.on('mouseover', () => {
      if (tipOn) { tipOn.closeTooltip(); tipOn = null; }
      const p = f.properties;
      if (!LG.matches) return;
      // 칸 위 가격 카드는 없앰(2026-11-30 사용자 '이 팝업은 안 나와도 될 듯', 알약에 이미 가격) → 테두리 강조만
      if (isDong || vl() === 'sgg' || !dongLayers.has((p as SggP).f)) showGhost(f.geometry);
      ctx.hovered(isDong ? (p as DongP).k : sggKey((p as SggP).f));
    });
    lyr.on('mouseout', () => { map.closeTooltip(areaTip); showGhost(null); ctx.hovered(null); });
    lyr.on('click', (e) => {
      L.DomEvent.stopPropagation(e);
      kk('지역 칸 누름 → 그곳으로 확대', { 이름: isDong ? (f.properties as DongP).k : sggKey((f.properties as SggP).f) });
      // 누르면 그 가운데로, 다음 단계(시·군·구 → 동 → 건물)만큼 확대(2026-11-30 사용자 '누르면 중심으로 이동 + 다음 뎁스')
      const bb = (lyr as unknown as Leaflet.Polygon).getBounds();
      const z = Math.min(map.getMaxZoom(), Math.max(isDong ? Z_BLD : Z_DONG, map.getBoundsZoom(bb, false, L.point(48, 48))));
      touched = true;
      map.flyTo(bb.getCenter(), z, { animate: !reduced(), duration: 0.5 });
    });
  };

  const sggLayer = L.geoJSON(sgg as unknown as GeoJSON.GeoJsonObject, { pane: fill, ...({ renderer: fillR } as object), style: (f) => sggStyle((f as Feat<SggP>).properties),
    onEachFeature: (f, lyr) => { sggByF.set((f as Feat<SggP>).properties.f, lyr as never); bind(lyr as Leaflet.Path, false); } }).addTo(map);

  // ---- 동 칸(시·군·구·동 단계) ----
  /** 화면(조금 넓게) 안에 걸친 시·군·구 파일들 */
  const filesInView = (pad = 0.15) => { const v = map.getBounds().pad(pad); return [...sggByF].filter(([, l]) => v.intersects((l as unknown as Leaflet.Polygon).getBounds())).map(([f]) => f); };
  const drawDongs = async () => {
    const want = new Set(vl() === 'sgg' ? [] : filesInView());
    const cur = fileOf();
    if (cur && (level() === 'sgg' || level() === 'dong')) want.add(cur); // 목록 줄 마우스·고른 동 테두리용
    for (const [f, lyr] of dongLayers) if (!want.has(f) || vl() === 'sgg') { lyr.remove(); dongLayers.delete(f); for (const k of [...dongAll.keys()]) if (k.startsWith(`${f}|`)) dongAll.delete(k); }
    if (vl() === 'sgg') { dongByK.clear(); dongLayer = null; dongFile = null; return; }
    await Promise.all([...want].filter((f) => !dongLayers.has(f)).map(async (file) => {
      const fc = await loadEmd(file);
      if (!fc || dongLayers.has(file) || vl() === 'sgg') return;
      const lyr = L.geoJSON(fc as unknown as GeoJSON.GeoJsonObject, { pane: fill, ...({ renderer: fillR } as object), style: (f) => dongStyle((f as Feat<DongP>).properties),
        onEachFeature: (f, l) => { dongAll.set(`${file}|${(f as Feat<DongP>).properties.k}`, l as never); bind(l as Leaflet.Path, true); } }).addTo(map);
      dongLayers.set(file, lyr);
    }));
    for (const lyr of dongLayers.values()) lyr.setStyle((f) => dongStyle((f as Feat<DongP>).properties));
    // 지금 페이지 시·군·구의 동(목록 줄 key = 동 이름)
    dongByK.clear(); dongFile = cur; dongLayer = cur ? dongLayers.get(cur) ?? null : null;
    if (cur) for (const [k, l] of dongAll) if (k.startsWith(`${cur}|`)) dongByK.set(k.slice(cur.length + 1), l);
  };

  // ---- 범례 ----
  const legend = pane.querySelector<HTMLElement>('.mv-legend');
  const drawLegend = () => {
    if (!legend) return;
    legend.hidden = false;
    const title = legend.querySelector('.mv-legend-t')!, bar = legend.querySelector('.mv-legend-bar')!, lo = legend.querySelector('.mv-legend-lo')!, hi = legend.querySelector('.mv-legend-hi')!;
    const note = legend.querySelector<HTMLElement>('.mv-legend-note')!;
    if (budget && level() === 'home') {
      title.textContent = '예산 안 동네 수';
      bar.innerHTML = ROOM_COLORS.map((c) => `<span style="background:${c}"></span>`).join('');
      lo.textContent = '적음'; hi.textContent = '많음';
      note.textContent = '회색: 예산 안 동네 없음';
      return;
    }
    if (chgOn()) {
      title.textContent = `${kindLabel()} 중위 1년 변화`;
      bar.innerHTML = CHG_COLORS.map((c) => `<span style="background:${c}"></span>`).join('');
      lo.textContent = '−5% 넘게'; hi.textContent = '+10% 넘게';
      note.textContent = '최근 12개월과 그 전 12개월 중위 비교 · 가운데 회색 ±2% 안쪽 · 두 해 모두 거래 30건 넘는 곳만';
      return;
    }
    const b = sgg.breaks[metric()] ?? [];
    const k = mode().k;
    title.textContent = `${kindLabel()} 중위`;
    bar.innerHTML = COLORS.map((c) => `<span style="background:${c}"></span>`).join('');
    lo.textContent = b.length ? `${fmt(b[0], k)} 미만` : '';
    hi.textContent = b.length ? `${fmt(b[b.length - 1], k)} 이상` : '';
    note.textContent = '회색: 거래 적음(30건 미만)';
  };

  // ---- 화면 맞추기 ----
  const fit = async (animate: boolean) => {
    let b: Leaflet.LatLngBounds | null = null;
    if (level() === 'dong') {
      const fc = await loadEmd(fileOf()!);
      const ft = fc?.features.find((x) => x.properties.k === focus.dong);
      const d = ft ? (L.geoJSON(ft as unknown as GeoJSON.GeoJsonObject) as unknown as Leaflet.Polygon) : null;
      if (d) { const bb = (d as unknown as Leaflet.Polygon).getBounds(); map.setView(bb.getCenter(), Math.max(Z_BLD, Math.min(16, map.getBoundsZoom(bb, false, L.point(64, 64)))), { animate }); return; }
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
    map.fitBounds(b, level() === 'sido' ? { ...pad, animate } : { padding: [24, 24], animate });
  };

  const drawSel = () => {
    if (selLine) lines.removeLayer(selLine);
    selLine = null;
    const d = focus.dong ? dongByK.get(focus.dong) : null;
    if (d) selLine = outline(d.feature.geometry, true).addTo(lines);
  };

  // ---- 건물 알약(동 단계에서 항상, 2026-11-27 사용자 '건물별 거래 활용이 어려워' → 제미나이 13:45 합의) ----
  // - 흰 알약 'N건'(최근 3년 계약 건수). 3건 미만 건물은 원래대로 안 찍는다(목록 기준과 같음).
  // - 화면에서 44px 안에 겹치는 건물은 'N곳' 한 알약으로 묶는다. 누르면 그 범위로 확대, 최대로 확대해도 같은 자리면 시트에 그 건물들 목록.
  // - 건물이 많은 동은 화면에 보이는 알약을 거래 많은 순 20개(묶음 포함)까지만. 확대하면 더 보인다.
  type B = import('../rent-bld.ts').Bld;
  const bldGroup = L.layerGroup().addTo(map);
  const bldMarkers = new Map<string, Leaflet.Marker>();
  let bldList: B[] = [];
  let activeBld: string | null = null;
  // 화면 넓이에 비례(PC 1280×760 기준 32개, 폰은 10개 안팎): 작은 화면에 알약이 빽빽하지 않게
  const bldCap = () => { const z = map.getSize(); return Math.max(10, Math.round((32 * z.x * z.y) / (1280 * 760))); };
  let bldSpan = 36;
  type Fns = typeof import('../rent-bld.ts');
  let fns: Fns | null = null;
  // 알약 글자: 고른 종류(전세/월세)의 대표 가격(최근 1년 중위). 그 종류 거래가 없는 건물은 흐린 'N건'
  const pillOf = (b: B) => { const k = mode().k; const r = fns?.repArea(b, k, bldSpan); return r ? { label: r.text, area: `${r.area}㎡`, sub: `${r.yr ? '1년' : '3년'} ${r.n}건`, dim: false, say: `전용 ${r.area}㎡ ${k === 'j' ? '전세' : '월세'} 중위 ${r.text}${r.yr ? '(최근 1년)' : '(3년)'}` } : { label: `${b.n}건`, area: '', sub: '', dim: true, say: `${k === 'j' ? '전세' : '월세'} 거래 없음` }; };
  const estW = (t: string) => Math.max(56, t.length * 10 + 26); // 알약 키움(2026-11-30 '알약 너무 작아')
  // 알약 v4: 숫자는 진하게, 단위(억·만·곳·건)는 작고 옅게
  // 알약은 다시 배치할 때 그대로인 것은 그 자리에 두고(깜빡임 없음), 새로 생긴 것만 살짝 커지며 나타나고 빠지는 것은 흐려지며 사라진다
  // (2026-11-30 사용자 '전월세도 주차장처럼 애니메이션으로 접히고 펼쳐지게')
  let bldByKey = new Map<string, Leaflet.Marker>();
  // 주차장 묶음처럼 펼쳐지고 모이는 움직임(2026-11-30 사용자): 건물마다 '지금 어느 알약에 담겨 보이는지'(ownerLL)를 기억해 두고,
  //  확대해서 새로 생긴 알약은 전에 담겨 있던 알약 자리에서 제자리로 날아가고, 축소해서 사라지는 알약은 자기를 담게 된 알약 자리로 날아가 합쳐진다
  let ownerLL = new Map<string, Leaflet.LatLng>();
  const markerId = new WeakMap<Leaflet.Marker, string>();
  const slide = (m: Leaflet.Marker, from: Leaflet.LatLng, to: Leaflet.LatLng, out: boolean) => {
    const pin = m.getElement()?.querySelector<HTMLElement>('.kk-pin');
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
  const layoutBld = () => {
    const prev = bldByKey; bldByKey = new Map(); bldMarkers.clear();
    const prevOwner = ownerLL; ownerLL = new Map();
    if (!bldList.length || vl() !== 'bld') { fadeOut(prev.values()); return; }
    const view = map.getBounds().pad(0.05);
    // 배치(2026-11-27 제미나이 14:06): 요즘 거래 많은 건물부터 가격 알약을 겹치지 않게 놓는다(최대 bldCap()개).
    // 자리를 못 얻은 건물은 가까운 것끼리 'N곳' 묶음으로, 그 묶음도 알약과 겹치지 않을 때만(최대 8개). 고른 건물은 항상 보인다.
    type G = { pt: Leaflet.Point; w: number; items: B[]; up?: boolean };
    // 한 건물 알약은 점 위로 서고(말풍선), 묶음은 점 가운데에 놓인다 → 겹침 판정은 실제 그려지는 가운데로(2026-11-30 겹침 수정)
    const cy = (g: G) => g.pt.y - (g.up ? 34 : 0);
    const boxes: G[] = [];
    const hit = (pt: Leaflet.Point, w: number, one = true) => { const y = pt.y - (one ? 34 : 0); return boxes.some((x) => Math.abs(x.pt.x - pt.x) < (x.w + w) / 2 + 18 && Math.abs(cy(x) - y) < 50); }; // +N 배지 자리까지
    const rest: { b: B; pt: Leaflet.Point }[] = [];
    // 고른 종류(전세/월세) 거래가 없는 건물은 찍지 않는다: 알약은 늘 '가격' 한 형식(2026-11-30 사용자 '어떤 건 돈, 어떤 건 건수')
    const vis = bldList.filter((b) => view.contains([b.lat!, b.lng!]) && (b.id === activeBld || !pillOf(b).dim));
    const act = activeBld ? vis.find((b) => b.id === activeBld) : undefined;
    for (const b of act ? [act, ...vis.filter((x) => x !== act)] : vis) { // 이미 요즘 거래 많은 순
      const pt = map.latLngToContainerPoint([b.lat!, b.lng!]);
      const w = estW(pillOf(b).label);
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
      else if (boxes.length < bldCap() + 8 && !hit(r.pt, estW(pillOf(r.b).label))) boxes.push({ pt: r.pt, w: estW(pillOf(r.b).label), items: [r.b], up: true });
    }
    const shown = boxes;
    for (const g of shown) { const ll = L.latLng(g.items[0].lat!, g.items[0].lng!); for (const x of [...g.items, ...(extra.get(g) ?? [])]) ownerLL.set(x.id, ll); }
    // 단지 펼침(2026-11-30 사용자 승인): 아파트 단지를 충분히 확대하면(Z_FAN) 단지 알약 대신 면적별 알약이 단지 둘레에 둥글게 펼쳐진다.
    // 어느 동(101동…) 건물인지는 자료에 없어서(국토부 전월세는 동·호 비공개) 특정 동 위가 아니라 단지 가운데를 둘러 놓는다. 가운데엔 단지 이름표
    const Z_FAN = 17;
    const fanned: Leaflet.Point[] = [];
    const fan = (g: G, i: number) => {
      const b = g.items[0];
      if (g.items.length !== 1 || b.t !== 2 || map.getZoom() < Z_FAN || !fns || (extra.get(g)?.length ?? 0) > 0) return false;
      const k = mode().k, as = fns.areasOf(b, k, bldSpan);
      if (as.length < 2) return false;
      const ll = L.latLng(b.lat!, b.lng!), c = map.latLngToContainerPoint(ll);
      const on = b.id === activeBld;
      const R = 58 + as.length * 6;
      // 둘레에 자리가 있을 때만 펼친다(옆 알약·다른 단지 펼침과 겹치면 단지 알약 하나 그대로). 거래 많은 단지가 먼저 자리를 잡는다
      if (boxes.some((x) => x !== g && Math.hypot(x.pt.x - c.x, x.pt.y - c.y) < R + 80)) return false;
      if (fanned.some((f) => Math.hypot(f.x - c.x, f.y - c.y) < 2 * R + 90)) return false;
      fanned.push(c);
      const put = (key: string, at: Leaflet.LatLng, html: string, z: number, label: string, area?: number) => {
        const old = prev.get(key);
        if (old) { prev.delete(key); bldByKey.set(key, old); bldMarkers.set(b.id, old); return; }
        const m = L.marker(at, { keyboard: area !== undefined, interactive: area !== undefined, title: '', zIndexOffset: z, icon: L.divIcon({ className: 'mv-bpin-wrap', iconSize: [0, 0], html }) });
        m.on('add', () => { const el = m.getElement(); el?.classList.add('kk-new'); if (area !== undefined) { el?.setAttribute('role', 'button'); el?.setAttribute('aria-label', label); } else el?.setAttribute('aria-hidden', 'true'); });
        if (area !== undefined) m.on('click', (e) => { L.DomEvent.stopPropagation(e); kk('단지 면적 알약 누름', { 건물: b.name, 면적: area }); sendBld([b], true, area); });
        m.addTo(bldGroup); markerId.set(m, b.id); bldByKey.set(key, m); bldMarkers.set(b.id, m);
        if (!reduced() && !at.equals(ll) && slide(m, ll, at, false)) m.getElement()?.classList.remove('kk-new');
      };
      put(`${b.id}|fan|name|${on ? 1 : 0}`, ll, `<span class="kk-fan-name${on ? ' is-on' : ''}">${esc(b.name || '이름 없는 단지')}</span>`, 900 - i, '');
      as.forEach((a, j) => {
        const ang = (-90 + (360 / as.length) * j) * Math.PI / 180;
        const at = map.containerPointToLatLng(L.point(c.x + Math.cos(ang) * R, c.y + Math.sin(ang) * R));
        put(`${b.id}|fan|${a.area}|${a.text}`, at, `<span class="kk-pin kk-b2 kk-fan"><s>${a.area}㎡</s><b>${unit(a.text)}</b><i class="kk-d"></i></span>`, 1000 - i,
          `${b.name || '이름 없는 단지'} 전용 ${a.area}㎡ ${k === 'j' ? '전세' : '월세'} 중위 ${a.text}, ${a.n}건`, a.area);
      });
      kk('단지 펼침', { 건물: b.name, 면적수: as.length });
      return true;
    };
    shown.forEach((g, i) => {
      if (fan(g, i)) return;
      const one = g.items.length === 1, b = g.items[0];
      const more = extra.get(g) ?? [];
      const on = g.items.some((x) => x.id === activeBld);
      const pl = pillOf(b);
      const rng = one ? null : fns?.groupRange(g.items, mode().k, bldSpan) ?? null;
      const label = one ? pl.label : rng ?? pl.label;
      const name = one ? `${b.name || '이름 없는 건물'}, ${pl.say}, 최근 3년 ${b.n}건` : `같은 자리 건물 ${g.items.length}곳, ${rng ?? pl.label}`;
      const ll = L.latLng(b.lat!, b.lng!);
      const key = `${b.id}|${label}|${more.length}|${on ? 1 : 0}|${g.items.length}`;
      const old = prev.get(key);
      if (old) { prev.delete(key); old.setZIndexOffset(on ? 3000 : 1000 - i); bldByKey.set(key, old); for (const x of g.items) bldMarkers.set(x.id, old); return; }
      const m = L.marker(ll, { keyboard: true, title: '', zIndexOffset: on ? 3000 : 1000 - i,
        icon: L.divIcon({ className: 'mv-bpin-wrap', iconSize: [0, 0], html: `<span class="kk-pin kk-b2${on ? ' is-on' : ''}"><span class="kk-x" aria-hidden="true"><b>${esc(one ? b.name || '이름 없는 건물' : `같은 자리 건물 ${g.items.length}곳`)}</b>${one ? `<small>${esc(b.dong)} ${esc(b.jibun)} · 3년 ${b.n}건</small>` : ''}</span>${one && pl.area ? `<s>${pl.area}</s>` : ''}<b>${unit(label)}</b>${more.length ? `<em class="kk-more" aria-hidden="true">+${more.length}</em>` : ''}<i class="kk-d"></i></span>` }) });
      m.on('mouseover', () => { map.closeTooltip(areaTip); if (tipOn && tipOn !== m) tipOn.closeTooltip(); tipOn = m; });
      m.on('add', () => { const el = m.getElement(); el?.classList.add('kk-new'); el?.setAttribute('role', 'button'); el?.setAttribute('aria-label', `${name}${more.length ? `, 근처 ${more.length}곳 더` : ''}`); });
      m.on('click', (e) => {
        L.DomEvent.stopPropagation(e);
        // '+N' 배지를 누르면 근처 건물이 보이게 확대(최대로 확대했으면 목록). 알약을 누르면 그 건물(같은 자리 여러 곳이면 목록)
        const oe = (e as Leaflet.LeafletMouseEvent).originalEvent;
        if (more.length && oe?.target instanceof Element && oe.target.closest('.kk-more')) {
          const all = [...g.items, ...more];
          if (map.getZoom() >= map.getMaxZoom() - 0.5) { sendBld(all, false); return; }
          map.fitBounds(L.latLngBounds(all.map((x) => [x.lat!, x.lng!] as [number, number])), { padding: [72, 72], maxZoom: map.getMaxZoom(), animate: !reduced() }); return;
        }
        if (one) { sendBld([b], true); return; }
        sendBld(g.items, false);
      });
      // 마우스를 올리면 알약이 커지며 이름·지번·거래 수가 위에 붙는다(누른 것처럼). 누르면 그 모양으로 고정 + 왼쪽에 전체 이력(2026-11-30 사용자)
      m.addTo(bldGroup);
      markerId.set(m, b.id);
      const from = prevOwner.get(b.id);
      if (from && !reduced() && !from.equals(ll) && slide(m, from, ll, false)) m.getElement()?.classList.remove('kk-new');
      bldByKey.set(key, m);
      for (const x of g.items) bldMarkers.set(x.id, m);
    });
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
  };
  const drawBld = async () => {
    if (vl() !== 'bld' || !bsrc) { bldList = []; layoutBld(); return; }
    fns ??= await import('../rent-bld.ts');
    const fsn = filesInView(0.05);
    const fs = await Promise.all(fsn.map((f) => fns!.loadBld(bsrc, f)));
    if (vl() !== 'bld') return;
    const t = fns.bldType();
    const ok = fs.filter((x): x is NonNullable<typeof x> => !!x);
    if (ok.length) bldSpan = ok[0].span;
    fs.forEach((x, i) => x?.list.forEach((b) => bldFile.set(b.id, fsn[i])));
    bldList = ok.flatMap((x) => x.list).filter((b) => b.t === t && b.lat !== null && b.lng !== null).sort((a, b) => b.recent - a.recent || b.n - a.n);
    layoutBld();
  };
  const ac = new AbortController();
  const sig = { signal: ac.signal };
  document.addEventListener('rent:bld-focus', (e) => {
    const d = (e as CustomEvent<{ id: string; lat: number | null; lng: number | null } | null>).detail;
    activeBld = d?.id ?? null;
    if (d?.lat != null && d.lng != null) map.setView([d.lat, d.lng], Math.max(map.getZoom(), 17), { animate: !reduced() });
    layoutBld();
  }, sig);
  document.addEventListener('rent:bld-hover', (e) => {
    const id = (e as CustomEvent<string>).detail;
    bldMarkers.get(id)?.openTooltip();
  }, sig);

  // ---- 확대·이동하면 다시 그리기 + 가운데 동네로 페이지 따라가기 ----
  let lastVl = '';
  let syncing = false;
  const inPoly = (pt: [number, number], g: GeoJSON.Geometry) => {
    const ring = (r: number[][]) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) c = !c; } return c; };
    const poly = (p: number[][][]) => ring(p[0]) && !p.slice(1).some(ring);
    return g.type === 'Polygon' ? poly(g.coordinates as number[][][]) : g.type === 'MultiPolygon' ? (g.coordinates as number[][][][]).some(poly) : false;
  };
  const sync = async () => {
    if (!touched || budget) return;
    const c = map.getCenter(), pt: [number, number] = [c.lng, c.lat];
    const s = sgg.features.find((f) => inPoly(pt, f.geometry))?.properties;
    let href: string | null = null;
    if (vl() === 'sgg') href = map.getZoom() < 10 || !s?.h ? '/rent/' : s.h.split('/').slice(0, 3).join('/') + '/';
    else if (s) {
      href = s.h;
      if (vl() === 'bld') { for (const [k, l] of dongAll) if (k.startsWith(`${s.f}|`) && inPoly(pt, l.feature.geometry)) { href = l.feature.properties.h ?? s.h; break; } }
    }
    if (!href || href === location.pathname) return;
    syncing = true;
    const { navigate } = await import('../soft-nav.ts');
    await navigate(new URL(href + location.search, location.href), false, true);
    syncing = false;
  };
  let tmr = 0;
  map.on('moveend', () => {
    clearTimeout(tmr);
    tmr = window.setTimeout(async () => {
      const v = vl();
      if (v !== lastVl) { lastVl = v; const h = document.documentElement; h.dataset.vl = v; h.classList.add('vl-anim'); setTimeout(() => h.classList.remove('vl-anim'), 450); }
      await drawDongs();
      sggLayer.setStyle((f) => sggStyle((f as Feat<SggP>).properties));
      drawSel(); drawLabels(); void drawBld();
      void sync();
    }, 140);
  });

  // ---- 다시 그리기 ----
  const restyle = () => { sggLayer.setStyle((f) => sggStyle((f as Feat<SggP>).properties)); dongLayer?.setStyle((f) => dongStyle((f as Feat<DongP>).properties)); drawLabels(); drawLegend(); };
  const apply = async (animate: boolean) => {
    if (budget && level() === 'home' && !counts) await loadCounts();
    await fit(animate && !reduced());
    lastVl = vl(); document.documentElement.dataset.vl = lastVl;
    await drawDongs();
    sggLayer.setStyle((f) => sggStyle((f as Feat<SggP>).properties));
    drawSel(); drawLabels(); drawLegend();
    void drawBld();
  };
  document.addEventListener('rent:mode', () => { restyle(); activeBld = null; void drawBld(); }, sig);
  document.addEventListener('rent:budget', (e) => {
    budget = (e as CustomEvent<Budget | null>).detail;
    void loadCounts().then(() => { restyle(); if (budget) announce('지도를 예산 안 동네 수로 칠했어요.'); });
  }, sig);
  map.on('click', () => { /* 빈 곳: 아무것도 안 함 */ });
  let meMarker: Leaflet.Marker | null = null;
  let touched = false;
  map.on('dragstart', () => { touched = true; });
  for (const ev of ['wheel', 'touchstart', 'keydown']) map.getContainer().addEventListener(ev, () => { touched = true; }, { passive: true, ...sig });
  map.zoomControl?.getContainer()?.addEventListener('click', () => { touched = true; }, sig);
  await apply(false);

  return {
    focus(f, quiet) {
      focus = f; showGhost(null);
      // 지도를 움직여 바뀐 페이지: 위치는 그대로, 테두리·이름표만 새 초점으로
      if (quiet || syncing) { void drawDongs().then(() => { sggLayer.setStyle((x) => sggStyle((x as Feat<SggP>).properties)); drawSel(); drawLabels(); }); return; }
      touched = false; void apply(true);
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
    resize() { map.invalidateSize(); if (!touched) void fit(false); },
    reveal() {
      // 고른 건물 > 고른 동 순으로, 지금 보이는 칸(가장자리 12% 안쪽) 밖이면 그쪽으로 옮긴다
      const m = activeBld ? bldMarkers.get(activeBld) : null; // 묶음이어도 그 알약 자리
      const d = focus.dong ? dongByK.get(focus.dong) : null;
      const at = m ? m.getLatLng() : d ? (d as unknown as Leaflet.Polygon).getBounds().getCenter() : null;
      if (at && !map.getBounds().pad(-0.12).contains(at)) map.panTo(at, { animate: !reduced() });
    },
    destroy() { ac.abort(); map.remove(); },
  };
}
