// 장소 핀 지도 v2(주차장 등). 핀 = 핵심 사실 한 가지를 적은 작은 알약(무료·1시간 600원·24시간), 가까운 핀은 개수 묶음.
// 지도에서 핀을 누르는 것 = 목록 줄을 누르는 것(PC는 상세로 이동, 모바일은 카드). 목록 필터(list:filtered)와 같은 핀만 보인다.
// 상세 화면(data-focus-id)은 그 핀을 크게 표시하고 그 자리로 맞춘다.
import { dv } from '../dv.ts';
import { netFail } from '../ui/toast.ts';
import { areaAt, toolAreaHref } from './area-href.ts';
import 'leaflet.markercluster/dist/MarkerCluster.css';
import type * as Leaflet from 'leaflet';
import { kk } from './log.ts';
import { ICONS } from '../../lib/icons.ts';
import { arm } from './motion.ts';
import { meHeld } from '../geo-hold.ts';
import * as pin from './pin-card.ts';
import { createMap, releaseMap, esc, LG, meIcon, placeLabels, reduced, inPoly, watchTouch, SYNC_Z, flashArea, flyNext } from './base.ts';
import type { Ctx, Layer } from './shell.ts';
import { initParkingChips, onFilters } from '../parking-chips.ts';
import { isOpenAt, kstNow, type Hours } from '../../../scripts/lib/hours.ts';
import holidaysJson from '../../data/holidays.json';
const holidays = new Set<string>(Object.entries(holidaysJson).filter(([k]) => /^\d{4}$/.test(k)).flatMap(([, v]) => v as string[]));
const STAY_MIN = [30, 60, 120, 180, 600];
/** 같은 장소 지도(전체 핀·지역 따라가기)를 쓰는 도구 */
export const PLACE_TOOLS = ['parking', 'muin', 'pharmacy', 'clinic', 'sports', 'toilet', 'childcare']; // parking-list.ts 머물 시간과 같은 값
type Meta = { tone?: string; hours: Hours; f24: boolean; flags: string };
// '평일|토요일|공휴일|일요일'(일요일 칸이 없으면 공휴일 값과 같다고 본다: 주차장 자료)
const decodeHours = (s: string): Hours => {
  const [wd, sat, hol, sun] = (s || '').split('|').map((x) => (x ? (x.split('-').map((t) => `${t.slice(0, 2)}:${t.slice(2)}`) as [string, string]) : undefined));
  const four = (s || '').split('|').length >= 4;
  return { weekday: wd, sat, sun: four ? sun : hol, holiday: hol };
};
const closeMin = (r?: readonly string[] | null) => { if (!r || r.length < 2) return -1; const [a, b] = r.map((t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3))); return b <= a ? b + 1440 : b; };

// 핀을 눌러 다른 주차장 상세로 넘어갈 때 지도 확대·위치를 이어 간다(2026-11-27 사용자 '누를 때마다 줌인이 반복'):
// 페이지마다 지도를 새로 그리면서 16단계로 돌아가 묶음이 다시 생기고, 또 확대되던 문제.
let lastView: { lat: number; lng: number; z: number; t: number } | null = null;

type Pt = { id: string; name: string; lat: number; lng: number; href: string; meta?: string; badge?: string; addr?: string; tag?: string; tone?: string; fees?: (number | null)[] | 0 };

export async function mount(ctx: Ctx): Promise<Layer> {
  const { canvas } = ctx;
  let points = JSON.parse(canvas.dataset.points || '[]') as Pt[];
  // 묶음 코드는 지도 만들기와 같이 받는다(전엔 지도를 다 만든 뒤에야 받기 시작, 2026-12-03 첫 진입 점검)
  const mc = import('leaflet').then(({ default: L0 }) => { (window as unknown as { L: typeof L0 }).L = L0; return import('leaflet.markercluster'); }); // 1.x는 전역 L에 붙는다
  const { L, map } = await createMap(canvas);
  await mc;
  if (ctx.signal?.aborted) return { focus: () => {}, hover: () => {}, resize: () => {}, destroy: () => {} }; // 지도를 받는 사이 이미 떠났으면 그리지 않는다(shell.ts ctx.signal)
  // 핀 v3: 요금 구분 색(무료 초록 · 유료 잉크 · 혼합 청록 · 확인 필요 회색) + 핵심 글자. 고른 핀은 이름이 위에 붙는다
  // 콕콕 마커 v5(2026-11-30): 요금 구분 색 면 + 흰 'P' 배지 + 줄기 끝 살구 점이 자리를 콕. 고른 곳은 이름(작게)·요금(크게) 두 줄
  initParkingChips();
  // 폰(2026-12-03 T1안): 약국·주차장·화장실 칩(.v-lchips)을 조건 칩 줄(.v-mapf) 맨 앞으로 옮겨 지도 위 한 줄로. PC는 왼쪽 판 그대로
  // 같은 핀 지도끼리 옮겨 가면(약국→파주시 등) 본문만 바뀌고 이 함수는 다시 돌지 않아 새 칩 줄이 제자리에 남아 조건 칩과 겹쳤다(2026-12-03 사용자 캡처) → 바뀔 때마다 다시 앉힌다
  { const mq = matchMedia('(max-width: 1023px)');
    const seat = () => { const lch = document.querySelector<HTMLElement>('#main .v-lchips'), mf = document.querySelector<HTMLElement>('#main .v-filters > .v-mapf'); if (!lch || !mf) return;
      const st = lch as HTMLElement & { __home?: [Node | null, Node | null] }; st.__home ??= [lch.parentElement, lch.nextSibling];
      // 2026-12-04 전체 설계도(칩 줄 한 모양): PC도 지도 위 한 줄 [종류 | 조건]으로. 지도 없는 넓이(목록만)일 때만 판 제자리
      if (mq.matches || document.documentElement.classList.contains('app-split')) { if (lch.parentElement !== mf) mf.prepend(lch); } else { const [home, next] = st.__home; if (home && lch.parentElement !== home) home.insertBefore(lch, next && next.parentNode === home ? next : null); } };
    seat(); mq.addEventListener('change', seat); document.addEventListener('dnkk:swap', seat);
    document.addEventListener('dnkk:unmount', () => { mq.removeEventListener('change', seat); document.removeEventListener('dnkk:swap', seat); }, { once: true }); }
  // 핀 안 아이콘 = 메뉴 칩과 같은 '콕 라인'(2026-12-01 사용자 A안 '흰 판 + 콕 라인 아이콘'). src/lib/icons.ts 한 곳에서 가져온다
  const SVG = (n: keyof typeof ICONS) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${ICONS[n]}</svg>`;
  const BADGE: Record<string, string> = { parking: SVG('square-parking'), muin: SVG('file-text'), pharmacy: SVG('pill'), clinic: SVG('clinic'), sports: SVG('sports'), toilet: SVG('toilet'), childcare: SVG('baby-carriage') };
  // 장소 잎 핀(2026-12-03 사용자 '모든 지도 핀 잎으로 맞춰'): 건물 잎 핀과 같은 잎 모양(왼쪽 아래 끝 = 자리), 연초록 속 + 초록 동그라미 아이콘.
  // 무료 주차장만 꽉 찬 유칼립투스(무료를 찾는 사람이 멀리서도 보게). 옛 .kk-pin/.kk-p 규칙과 섞이지 않게 새 이름 .kk-pl
  // 주차장 핀 글자는 고른 머물 시간 요금(2026-12-07 사용자 시안 C: 머물 시간 알약이 지도 칩 줄로 → 핀도 같은 시간). 머물 시간 칸이 없는 화면은 1시간
  const STAY_LABEL = ['30분', '1시간', '2시간', '3시간', '종일'];
  const staySel = () => { const b = document.querySelector<HTMLElement>('#main [data-stay][aria-pressed="true"]'); return b ? Number(b.dataset.stay) : 1; };
  let stay = staySel();
  const tagOf = (p: Pt) => { const v = p.fees ? p.fees[stay] : undefined; return v === null || v === undefined ? (p.fees && /^1시간 /.test(p.tag ?? '') ? '요금 확인' : p.tag) : `${STAY_LABEL[stay]} ${v.toLocaleString('ko-KR')}원`; };
  const pinOf = (q: Pt) => { const p = { ...q, tag: tagOf(q) }; const t = p.tone ?? 'info'; const mu = HOURS_TOOL;
    const ic = mu ? BADGE[T] : t !== 'info' ? BADGE.parking : '';
    return L.divIcon({ className: 'map-hit map-hit-tag', iconSize: [0, 0], iconAnchor: [0, 0],
      html: `<span class="kk-pl kk-${esc(t)}${mu ? ` kk-t-${T}${p.tag === '24시간' ? ' is-24' : ''}` : ''}">${ic ? `<i class="kk-pi" aria-hidden="true">${ic}</i>` : ''}<s class="nm">${esc(p.name)}</s><b>${esc(p.tag ?? '●').replace(/^([\d,]+)(원.*)$/, '$1<small>$2</small>')}</b></span>` }); };
  // 묶음·멀리서 본 시·군·구 카드가 같이 쓰는 대표 값(2026-12-01: 시·군·구 카드의 'N곳' 개수 → 이 값. 사용자 '몇 곳 몇 곳, 이게 궁금하냐')
  const repOf = (kids: { tone?: string; tag?: string }[]) => {
    const n = kids.length;
    const free = kids.filter((o) => o.tone === 'free').length;
    // 묶음도 가격이 기본(2026-11-30 사용자 'N곳 없애고 기본은 가격'): 안에서 가장 싼 곳의 요금 + '+N'(나머지 개수). 무료가 있으면 '무료'
    const fees = kids.flatMap((o) => { const m = /^(?:30분|1시간|2시간|3시간|종일) ([\d,]+)원/.exec(o.tag ?? ''); return m ? [{ t: o.tag!, v: Number(m[1].replace(/,/g, '')) }] : []; }).sort((x, y) => x.v - y.v);
    // 멀리서 묶음이 전부 '무료'로 보이던 문제(2026-11-30 점검): 무료가 절반 이상일 때만 '무료', 아니면 유료 요금의 가운데 값(낱개 핀과 같은 '1시간 N원', 버그 79).
    // 요금 숫자가 없는 곳뿐이면 요금 구분 글자(유료·혼합·요금 확인)
    const mid = fees[Math.floor((fees.length - 1) / 2)];
    const tn = new Set(kids.map((o) => o.tone));
    // 무인발급기 묶음: 요금이 없어 '24시간'(안의 절반 이상이 24시간이면) 또는 '발급기' + '+N'
    // 발급기 묶음: 절반 이상 24시간이면 '24시간', 아니면 안에서 가장 늦게까지 여는 시각(예: ~22시) — '발급기'만으론 정보가 없었다(2026-12-01)
    const lateEnd = Math.max(0, ...kids.map((o) => { const t = o.tag ?? ''; if (t.endsWith('자정')) return 24; const d = /새벽 (\d+)시/.exec(t); if (d) return 24 + Number(d[1]); const m = /~(\d+)(?::(\d+))?시?$/.exec(t); return m ? Number(m[1]) + Number(m[2] ?? 0) / 60 : 0; }));
    const late = lateEnd > 24 ? `~새벽 ${Math.floor(lateEnd - 24)}시` : lateEnd === 24 ? '~자정' : lateEnd ? `~${Math.floor(lateEnd)}시` : ({ pharmacy: '약국', clinic: '병원', sports: '체육관', toilet: '화장실', childcare: '어린이집' } as Record<string, string>)[T] ?? '발급기';
    // 어린이집 묶음 핀: 국공립이 몇 곳인지(사실 숫자), 없으면 '어린이집'
    const rep = T === 'childcare' ? (kids.some((o) => o.tag === '국공립') ? `국공립 ${kids.filter((o) => o.tag === '국공립').length}` : '어린이집') : T === 'sports' ? (kids.filter((o) => o.tag === '수영장').length * 2 > n ? '수영장' : '체육관') : HOURS_TOOL ? (kids.filter((o) => o.tag === '24시간').length * 2 >= n ? '24시간' : late) : free * 2 >= n ? '무료' : mid ? mid.t : free ? '무료' : tn.has('paid') ? '유료' : tn.has('mixed') ? '혼합' : '요금 확인';
    return { rep, free };
  };
  const cluster = (L as unknown as { markerClusterGroup: (o: object) => Leaflet.FeatureGroup & { addLayers(l: Leaflet.Layer[]): void; clearLayers(): void; getVisibleParent(m: Leaflet.Marker): Leaflet.Marker | null; zoomToShowLayer(m: Leaflet.Marker, cb: () => void): void } }).markerClusterGroup({
    showCoverageOnHover: false, animate: false, maxClusterRadius: 150, // 90이면 폭 137px인 묶음 핀끼리 글자가 가렸다(2026-12-07 B-12 crowd.mjs: 1024 마포구 14쌍·강남구 18쌍). // 묶음이 확대 뒤에 따로 움직이며 제자리로 가던 것 없앰(2026-12-01 사용자 '뒤늦게 제자리로 움직임')
    spiderfyDistanceMultiplier: 1.6, chunkedLoading: true,
    // 묶음 v3(2026-11-26 '지도 더 편하게'): 'N곳' + 그 안 무료 개수(초록 점). 무료를 찾는 사람이 확대 전에 어디로 갈지 알 수 있게
    iconCreateFunction: (c: { getChildCount(): number; getAllChildMarkers(): Leaflet.Marker[] }) => {
      const n = c.getChildCount(); const sz = n < 10 ? 's' : n < 100 ? 'm' : 'l'; const hit = sz === 'l' ? 52 : 44;
      const kids = c.getAllChildMarkers().map((m) => m.options as { tone?: string; tag?: string });
      const { rep, free } = repOf(kids);
      const repH = esc(rep).replace(/^([\d,]+)(원.*)$/, '$1<small>$2</small>');
      return L.divIcon({ className: 'map-hit', html: `<span class="kk-pl kk-plg${HOURS_TOOL ? ` kk-t-${T}` : ''}${rep === '무료' ? ' kk-free' : ''}" aria-hidden="true"><s class="nm">${n}곳</s><i class="kk-pi">${BADGE[T] ?? BADGE.parking}</i><b>${repH}</b><em>+${n - 1}</em></span><span class="sr-only">${NOUN} ${n}곳${rep && !HOURS_TOOL ? `, 대표 요금 ${rep}` : ''}${HOURS_TOOL && rep.startsWith('~') ? `, 가장 늦게 ${rep.slice(1)}까지 운영` : HOURS_TOOL && rep === '24시간' ? ', 대부분 24시간' : ''}${free ? `, 무료 ${free}곳` : ''}, 눌러서 확대</span>`, iconSize: [hit, hit] }); },
  });
  cluster.on('clusterclick', (e) => kk('주차장 묶음 누름 → 확대', { 개수: (e as unknown as { layer: { getChildCount(): number } }).layer.getChildCount() }));
  // 확대 따라 접히고 펼쳐지는 지도(2026-11-30 사용자 '주차장도 똑같이', '다른 지역도 보이게'):
  // 주차장 화면이면 이 화면 핀 + 수도권 공영주차장 전체를 한 묶음 층에 올린다. 멀리서는 묶음(가장 싼 요금 +N), 확대하면 하나씩.
  // 같은 주차장은 주소(href) 하나에 핀 하나. 화면이 바뀌어도 핀을 지우고 다시 만들지 않는다(깜빡임 없음).
  // 도구(2026-12-01 무인발급기도 주차장과 같은 지도): 확대 따라 접히는 전체 핀·지역 이름·지도 따라 화면 이동은 이 두 도구에서 같게
  const T = canvas.dataset.tool ?? '';
  // 체육관·수영장(2026-12-03)은 시간 자료가 없지만 잎 핀 모양(아이콘 배지)은 같게 → 같은 무리로 둔다. 핀 글자는 종류(체육관·수영장)
  const HOURS_TOOL = ['muin', 'pharmacy', 'clinic', 'sports', 'toilet', 'childcare'].includes(T);
  const NOUN = ({ muin: '무인발급기', pharmacy: '약국', clinic: '병원', sports: '체육관·수영장', toilet: '공중화장실', childcare: '어린이집' } as Record<string, string>)[T] ?? '주차장';
  const isParking = () => PLACE_TOOLS.includes(T) && location.pathname.startsWith(`/${T}/`);
  const isLot = () => T === 'parking';
  const freeOnly = () => isLot() && /\/free\/$/.test(location.pathname);
  let byId = new Map(points.map((p) => [p.id, p]));
  const ptBy = new Map<string, Pt>(); // href → 최신 정보(이 화면 핀이 전체 목록 줄보다 우선)
  const markers = new Map<string, Leaflet.Marker>(); // href → 핀
  let others: Pt[] = [];
  let othersReady = false; // 개수 자료가 오기 전엔 시·군·구 이름표를 그리지 않는다(받는 동안 흰 이름 칩만 잠깐 보이던 것, 2026-12-01)
  let filterIds: Set<string> | null = null;
  let inLayer = new Set<string>();
  const hrefOf = (id: string | null) => (id ? byId.get(id)?.href ?? null : null);
  let active: string | null = hrefOf(canvas.dataset.focusId ?? null);
  let hoverEl: HTMLElement | null = null;
  const paint = (h: string) => { const m = markers.get(h); m?.getElement()?.classList.toggle('is-active', h === active); m?.setZIndexOffset(h === active ? 5000 : 0); }; // 고른 핀(이름 붙은 큰 알약)은 이웃 핀 위로

  const ensure = (p: Pt) => {
    ptBy.set(p.href, p);
    if (markers.has(p.href)) return;
    const m = L.marker([p.lat, p.lng], { icon: pinOf(p), keyboard: true, alt: p.name, tone: p.tone, tag: tagOf(p) } as Leaflet.MarkerOptions);
    m.on('add', () => { m.getElement()?.setAttribute('aria-label', p.name); paint(p.href); });
    m.on('mouseover', () => { const q = ptBy.get(p.href)!; if (LG.matches && byId.get(q.id) === q) ctx.hovered(q.id); });
    m.on('mouseout', () => ctx.hovered(null));
    m.on('click', (e) => {
      L.DomEvent.stopPropagation(e);
      const q = ptBy.get(p.href)!;
      kk('주차장 핀 누름', { 이름: q.name, 주소: q.href });
      const prev = active; active = q.href; if (prev) paint(prev); paint(q.href);
      const c = map.getCenter(); lastView = { lat: c.lat, lng: c.lng, z: map.getZoom(), t: Date.now() };
      const kb = (e as Leaflet.LeafletMouseEvent).originalEvent instanceof KeyboardEvent;
      // 약국·화장실: 넘어가지 않고 카드 한 장에 자세히(2026-12-01 사용자 '상세보기할 게 없어?')
      if (T === 'pharmacy' || T === 'clinic' || T === 'sports' || T === 'toilet' || T === 'childcare') ctx.pick({ key: q.id, title: q.name, href: q.href, detail: (body) => {
        body.innerHTML = '<p class="pd-load">불러오고 있어요</p>';
        void Promise.all([import('./place-card.ts'), import('../participate.ts')]).then(async ([pc, pa]) => {
          const r = await pc.placeCardHtml(T, q);
          if (!body.isConnected || body.closest('.mv-card')?.hasAttribute('hidden')) return;
          body.innerHTML = r.html;
          const host = body.querySelector<HTMLElement>('[data-chk-host]');
          if (host && r.id) pa.openCheckIn(host, r.id);
        });
      } }, kb);
      // 주차장·무인발급기(2026-12-03 사용자 '핀 누를 때 바로 이동은 불친절'): 자세한 화면으로 바로 넘기지 않고 카드 한 장(지금 여는지·요금·주소 + 길찾기·자세히)
      else ctx.pick({ key: q.id, title: q.name, detail: (body) => {
        const mt = meta.get(q.href), open = mt ? isOpenAt(mt.hours, kstNow(), holidays) : null;
        const st = mt?.f24 ? pin.status('24시간 열려 있어요', true) : open === true ? pin.status('지금 열려 있어요', true) : open === false ? pin.status('지금은 닫혀 있어요', false) : '';
        const val = q.meta ?? q.tag;
        body.innerHTML = `${st}${val ? `<p class="pc-v"><b>${pin.esc(val)}</b>${q.badge ? `<small>${pin.esc(q.badge)}</small>` : ''}</p>` : ''}${q.addr ? `<p class="pc-s">${pin.esc(q.addr)}</p>` : ''}`
          + pin.acts([pin.wayAct(q.name, q.lat, q.lng), { label: '자세히 보기', icon: 'chevron-right', href: q.href }]);
      } }, kb);
      // 모바일: 아래 요약 카드에 가리거나 화면 끝에 잘리지 않게 고른 핀을 보이는 곳으로 살짝 옮긴다
      if (!LG.matches) requestAnimationFrame(() => {
        const cd = document.querySelector<HTMLElement>('.mv-card:not([hidden])');
        map.panInside(m.getLatLng(), { paddingTopLeft: [70, 110], paddingBottomRight: [70, (cd?.offsetHeight ?? 0) + 110] });
      });
    });
    markers.set(p.href, m);
  };
  // 보일 핀(2026-11-30 사용자 '필터 처음부터 보이고 선택한 대로'): 조건 칩을 켜면 이 화면·다른 지역 모두 같은 조건으로 거른다.
  // 다른 지역 핀은 전체 목록(/geo/parking.json)의 요금 구분·운영시간으로 판단, 그 자료가 오기 전엔 목록 필터 결과(filterIds)로.
  let drawNames: (() => Promise<void>) | null = null;
  const meta = new Map<string, Meta>(); // href → 조건 판단 자료
  const matchOf = (on: Set<string>) => {
    const now = kstNow(), t0 = Date.now();
    const si = Number(document.querySelector<HTMLElement>('#main [data-stay][aria-pressed="true"]')?.dataset.stay ?? 2);
    return (m: Meta) => {
      if (on.has('free') && m.tone !== 'free') return false;
      if (on.has('24h') && !m.f24) return false;
      // 생활 지도 조건 칩(2026-12-01 사용자 '몇 곳 몇 곳 이게 궁금하냐' → 개수 대신 누르는 조건)
      if (on.has('sun') && !m.hours.sun) return false;
      if (on.has('hol') && !m.hours.holiday) return false;
      if (on.has('wkend') && !m.hours.sat && !m.hours.sun && !m.f24) return false;
      if (on.has('late') && closeMin(m.hours.weekday) < 21 * 60) return false;
      for (const f of ['d', 'a', 'g', 'p']) if (on.has(`f-${f}`) && !m.flags.includes(f)) return false;
      // 어린이집 유형(u 국공립 · m 민간 · h 가정 · w 직장)은 여러 개 켜면 그중 하나면 보인다
      const kinds = ['u', 'm', 'h', 'w'].filter((f) => on.has(`f-${f}`));
      if (kinds.length && !kinds.some((f) => m.flags.includes(f))) return false;
      if (on.has('open') || on.has('stay')) {
        if (isOpenAt(m.hours, now, holidays) !== true) return false;
        if (on.has('stay')) for (let x = 30; x <= STAY_MIN[si]; x += 30) if (isOpenAt(m.hours, kstNow(new Date(t0 + x * 60000)), holidays) !== true) return false;
      }
      return true;
    };
  };
  const render = () => {
    const want = new Set<string>();
    const on = isParking() ? onFilters() : new Set<string>();
    const ok = on.size ? matchOf(on) : null;
    for (const p of points) { const m = meta.get(p.href); if (ok && m ? ok(m) : !filterIds || filterIds.has(p.id)) want.add(p.href); }
    if (isParking()) for (const p of others) { if (freeOnly() && p.tone !== 'free') continue; const m = meta.get(p.href); if (!ok || (m && ok(m))) want.add(p.href); }
    const add: Leaflet.Marker[] = [], del: Leaflet.Marker[] = [];
    for (const h of want) if (!inLayer.has(h)) { const m = markers.get(h); if (m) add.push(m); }
    for (const h of inLayer) if (!want.has(h)) { const m = markers.get(h); if (m) del.push(m); }
    const cl = cluster as unknown as { removeLayers(l: Leaflet.Layer[]): void };
    if (del.length) cl.removeLayers(del);
    if (add.length) cluster.addLayers(add);
    inLayer = want;
    void drawNames?.();
  };
  points.forEach(ensure);
  render();
  map.addLayer(cluster);
  // 머물 시간이 바뀌면(칩 줄 알약 · 다른 화면으로 옮김) 글자가 바뀐 핀만 그림을 바꾼다. 지우고 다시 그리지 않는다(깜빡임 없음)
  const restay = () => { const s = staySel(); if (s === stay || !isLot()) return; stay = s; let n = 0;
    for (const [h, m] of markers) { const p = ptBy.get(h); if (!p?.fees) continue; const t = tagOf(p); const o = m.options as { tag?: string }; if (o.tag === t) continue; o.tag = t; m.setIcon(pinOf(p)); m.getElement()?.setAttribute('aria-label', p.name); paint(h); n++; }
    if (n) (cluster as unknown as { refreshClusters(): void }).refreshClusters(); };
  document.addEventListener('kk:stay', restay); document.addEventListener('dnkk:swap', restay);
  document.addEventListener('dnkk:unmount', () => { document.removeEventListener('kk:stay', restay); document.removeEventListener('dnkk:swap', restay); }, { once: true });
  if (isParking()) void fetch(dv(`/geo/${T}.json`)).then((r) => (r.ok ? r.json() : [])).then((rows: [number, number, string, string, string, string, string?, number?, string?, ((number | null)[] | 0)?][]) => {
    others = rows.map(([lat, lng, name, href, tag, tone, , , , fees]) => ({ id: `all:${href}`, name, lat, lng, href, tag, tone, fees: fees || undefined }));
    othersReady = true;
    for (const [, , , href, , tone, h, f24, fl] of rows) meta.set(href, { tone, hours: decodeHours(h ?? ''), f24: f24 === 1, flags: fl ?? '' });
    for (const p of others) if (!ptBy.has(p.href)) ensure(p);
    render();
    // 주차장 첫 화면(/parking/)처럼 이 화면 핀이 없고 지역도 없으면 수도권 전체 주차장 범위로
    if (!points.length && !area && !active && !touched && others.length) {
      const b = land(L.latLngBounds(others.map((p) => [p.lat, p.lng] as [number, number])));
      map.setView(b.getCenter(), Math.min(16, map.getBoundsZoom(b, false, L.point(88, 104))));
    }
  }).catch(() => netFail());
  const clearHover = () => { hoverEl?.classList.remove('is-hover'); hoverEl = null; };
  map.on('zoomstart movestart', clearHover);

  // 멀리서는 주차장 대신 행정구역 이름만(2026-11-30 사용자 '먼 단계부터 가격을 보여 줄 필요가 있나'):
  // Z_PIN(12, 시·군·구 하나가 화면에 들어오는 정도)보다 멀면 시·군·구 이름표만, 누르면 그곳으로 확대해 주차장이 보인다.
  // 시·군·구·동 화면은 처음부터 주차장이 보이게 Z_PIN 이상으로 맞춘다.
  const Z_PIN = SYNC_Z.sgg;
  // 동 화면은 동 단계(SYNC_Z.dong) 이상으로 연다: 전월세 동 화면과 같고, 살짝 움직였다고 시·군·구 화면으로 물러나지 않게
  const pinZoom = () => { if (!isParking() || !area?.slug) return; const min = area.dong ? SYNC_Z.dong : Z_PIN; if (map.getZoom() < min) map.setView(map.getCenter(), min, { animate: false }); };
  // 지역 틀(2026-11-27 사용자 '지역 고르면 경계 보이면 낫지 않아?'): 고른 시·도/시·군·구/동 경계를 흰 선 + 자두빛 번짐으로,
  // 바깥은 아주 옅게 어둡게. 핀 아래 칸(overlayPane)에 그려 핀 가독성은 그대로, 누를 수 없는 선(interactive false).
  type Area = { sido: string; slug?: string; dong?: string | null };
  let area = JSON.parse(canvas.dataset.area || 'null') as Area | null;
  const areaLayer = L.layerGroup().addTo(map);
  let flashNext = false;
  const drawArea = async (refit = true) => {
    areaLayer.clearLayers();
    const a = area;
    if (!a) return;
    const want = JSON.stringify(a);
    type FC = { features: { properties: Record<string, string>; geometry: GeoJSON.Geometry }[] };
    const get = (u: string) => fetch(dv(u)).then((r) => (r.ok ? (r.json() as Promise<FC>) : null)).catch(() => { netFail(); return null; });
    let target: GeoJSON.Geometry | null = null;
    if (a.slug) {
      const sgg = await get('/geo/area/sgg.json');
      const sg = sgg?.features.find((f) => f.properties.f === `${a.sido}__${a.slug}`)?.geometry ?? null;
      if (a.dong) {
        const emd = await get(`/geo/area/emd/${a.sido}__${a.slug}.json`);
        target = emd?.features.find((f) => f.properties.k === a.dong)?.geometry ?? null;
        if (!target) target = sg; // 동 경계가 없으면 시·군·구로
      } else target = sg;
    } else {
      const sd = await get('/geo/area/sido.json');
      target = sd?.features.find((f) => f.properties.sido === a.sido)?.geometry ?? null;
    }
    if (!target || want !== JSON.stringify(area)) return;
    // 바깥 옅게: 수도권을 넉넉히 덮는 사각형에 고른 지역을 구멍으로
    const rings = (g: GeoJSON.Geometry) => (g.type === 'Polygon' ? [g.coordinates[0]] : g.type === 'MultiPolygon' ? g.coordinates.map((p) => p[0]) : []);
    const world = [[118, 30], [136, 30], [136, 44], [118, 44], [118, 30]]; // 지도 범위보다 넉넉히(가장자리가 회색 판으로 보이지 않게)
    // 바깥 막 없이 경계선만(2026-11-30 사용자, 주차장에서 정한 것을 2026-12-01 모든 지도로). 선·칠 값은 전월세 지도와 같은 것(base.ts)
    // 바깥 시·군·구 선은 그리지 않는다(2026-12-01 사용자 '경계는 포커스용으로만'): 고른 지역 하나만
    // 고른 지역은 한 번 보여 주고 사라진다(2026-12-01 사용자). 화면 맞춤에 쓸 범위만 남긴다
    const sel = L.geoJSON(target as GeoJSON.GeoJsonObject);
    if (refit || flashNext) flashArea(L, areaLayer, target);
    flashNext = false;
    // 목록 화면은 고른 지역 전체(경계 + 핀)가 보이게 맞춘다. 상세 화면(active)은 그 핀 자리 그대로
    if (!active && refit) {
      const b = sel.getBounds();
      for (const p of points) b.extend([p.lat, p.lng]);
      map.fitBounds(land(b), { paddingTopLeft: [32, 72], paddingBottomRight: [56, 32], maxZoom: 16, animate: false }); // 움직임 없이 바로: 애니메이션 중엔 확대값이 옛값이라 아래 pinZoom이 못 고쳤다(모바일 시·군·구가 11.75로 열려 이름만 보임)
      pinZoom();
    }
  };
  // 첫 화면 범위: 서해 먼 섬(옹진군, 동경 126.35도 서쪽)까지 넣으면 육지가 작게 보여서 잘라 낸다(2026-11-27 사용자)
  const land = (b: Leaflet.LatLngBounds) => (b.getWest() < 126.35 && b.getEast() > 126.6 ? L.latLngBounds([b.getSouth(), 126.35], [b.getNorth(), b.getEast()]) : b);
  let kept = false;
  const fit = () => {
    const f = active ? ptBy.get(active) : null;
    if (f) {
      // 방금 지도에서 핀을 눌러 왔으면 그 확대·위치 그대로(고른 핀이 화면 안일 때)
      const v = lastView && Date.now() - lastView.t < 15000 ? lastView : null;
      lastView = null;
      if (v) { map.setView([v.lat, v.lng], v.z, { animate: false }); if (map.getBounds().contains([f.lat, f.lng])) { kept = true; return; } }
      map.setView([f.lat, f.lng], 17); return;
    }
    if (!points.length) return;
    const b = L.latLngBounds(points.map((p) => [p.lat, p.lng] as [number, number]));
    if (points.length === 1) { map.setView(b.getCenter(), 16); return; }
    // 수도권 전체(지역을 고르지 않은 첫 화면)는 범위 한가운데를 화면 가운데로(전월세 지도와 같은 방식)
    if (!area) { map.setView(land(b).getCenter(), Math.min(16, map.getBoundsZoom(land(b), false, L.point(88, 104)))); return; }
    map.fitBounds(land(b), { paddingTopLeft: [32, 72], paddingBottomRight: [56, 32], maxZoom: 16, animate: false }); // 움직임 없이 바로: 애니메이션 중엔 확대값이 옛값이라 아래 pinZoom이 못 고쳤다(모바일 시·군·구가 11.75로 열려 이름만 보임)
    pinZoom();
  };
  fit();
  // 동 화면 '지금 여는 약국 보기 ›'(시·군·구 화면#동이름, 2026-12-07 전체 점검 B-06): 시·군·구 전체 대신 그 동으로 맞춘다. 동 이름이 이 시·군·구 경계 자료에 없으면 그대로
  const hashDong = async () => {
    let nm = ''; try { nm = decodeURIComponent(location.hash.slice(1)); } catch { return; }
    const a = area;
    if (!nm || /[=,]/.test(nm) || active || !a?.slug || a.dong) return;
    const emd = await fetch(dv(`/geo/area/emd/${a.sido}__${a.slug}.json`)).then((r) => (r.ok ? (r.json() as Promise<{ features: { properties: Record<string, string>; geometry: GeoJSON.Geometry }[] }>) : null)).catch(() => null);
    const g = emd?.features.find((f) => f.properties.k === nm)?.geometry;
    if (!g || area !== a || touched) return;
    map.fitBounds(L.geoJSON(g as GeoJSON.GeoJsonObject).getBounds(), { paddingTopLeft: [32, 72], paddingBottomRight: [56, 32], maxZoom: 16, animate: false });
    flashArea(L, areaLayer, g);
  };
  void drawArea().then(hashDong);
  if (active) { const m = markers.get(active); if (m) { if (kept && cluster.getVisibleParent(m) === m) paint(active); else cluster.zoomToShowLayer(m, () => paint(active!)); } }

  // 지도를 움직이면 가운데 지역 화면으로 주소·시트가 따라간다(전월세와 같은 방식, 뒤로 가기 기록은 안 쌓음).
  // 사용자가 지도를 직접 움직였을 때만, 주차장 목록 화면에서만(상세·무료 모음은 그대로)
  let touched = false, syncing = false, tmr = 0;
  watchTouch(map, () => { touched = true; });
  type FC2 = { features: { properties: Record<string, string>; geometry: GeoJSON.Geometry }[] };
  const getFc = (u: string) => fetch(dv(u)).then((r) => (r.ok ? (r.json() as Promise<FC2>) : null)).catch(() => { netFail(); return null; });
  const emdFc = new Map<string, Promise<FC2 | null>>();
  // 이 시·군·구에 따로 화면이 있는 동(주차장이 여럿인 동만 있다): 위쪽 고르기 줄의 동 목록에서 읽는다
  const dongPage = (name: string) => document.querySelector<HTMLAnchorElement>(`#main [data-place] .v-pick[data-level="2"] [data-pop-grid] a[data-nm="${CSS.escape(name)}"]`);
  const sync = async (again = true) => {
    if (!touched || active || !isParking() || freeOnly() || meHeld()) return; // 내 위치로 옮긴 자리면 따라가지 않는다(geo-hold.ts)
    const c = map.getCenter(), pt: [number, number] = [c.lng, c.lat];
    const { f, lv } = await areaAt(map); // 전월세와 같은 단계 값(base.ts SYNC_Z). 첫 화면 장소 층 링크와 같은 셈(area-href.ts)
    let href = await toolAreaHref(map, T);
    // 동 단계: 같은 시·군·구 화면에 있으면 가운데 동 화면으로(따로 화면이 없는 동이면 시·군·구에 머문다)
    let wantDong = false;
    if (f && lv === 'dong' && location.pathname.startsWith(href)) {
      if (!emdFc.has(f)) emdFc.set(f, getFc(`/geo/area/emd/${f}.json`));
      const k = (await emdFc.get(f))?.features.find((x) => inPoly(pt, x.geometry))?.properties.k;
      const a = k ? dongPage(k) : null;
      if (a) href = new URL(a.href).pathname;
    } else if (f && lv === 'dong') wantDong = true;
    if (href === location.pathname) return;
    syncing = true;
    try { const { navigate } = await import('../soft-nav.ts'); await navigate(new URL(href + location.search, location.href), false, true); } finally { syncing = false; }
    // 다른 시·군·구로 넘어가며 동 단계였으면, 그 시·군·구 화면(동 목록)을 받은 뒤 한 번 더
    if (wantDong && again) await sync(false);
  };
  map.on('moveend', () => { clearTimeout(tmr); tmr = window.setTimeout(() => void sync(), 160); });
  // 메뉴로 넘어오며 보던 지도 자리를 이어 붙였으면(shell.ts) 위 칸·주소도 그 지역으로(2026-12-03 버그 찾기 14번: 신림동에서 생활 지도로 가면 지도는 신림동인데 '수도권 전체')
  const onCarried = () => { touched = true; void sync(); };
  document.addEventListener('map:carried', onCarried);
  document.addEventListener('dnkk:unmount', () => document.removeEventListener('map:carried', onCarried), { once: true });
  const nameLayer = L.layerGroup();
  type Nm = { l: [number, number]; nm: string; n: number; f: string; g: GeoJSON.Geometry };
  let names: Nm[] | null = null;
  let namesP: Promise<Nm[]> | null = null;
  drawNames = async () => {
    if (!isParking()) return;
    const far = map.getZoom() < Z_PIN && !active && !(isParking() && onFilters().size); // 조건을 켜면 멀리서도 맞는 곳이 바로 보이게(묶음)
    map.getContainer().classList.toggle('pk-far', far); // 묶음 층을 떼었다 붙이면 불러오는 중 오류가 나서 숨김으로
    nameLayer.clearLayers();
    if (!far) { nameLayer.remove(); return; }
    // 처음 그릴 때 이동·확대 이벤트가 겹쳐 두 번 불려도 한 번만 받는다(약속을 먼저 잡아 둔다)
    namesP ??= fetch(dv('/geo/rent/sgg.json')).then((r) => (r.ok ? r.json() : { features: [] }))
      .then((d: { features: { properties: { l: [number, number]; nm: string; n: number; f: string }; geometry: GeoJSON.Geometry }[] }) => d.features.map((f) => ({ l: f.properties.l, nm: f.properties.nm, n: f.properties.n, f: f.properties.f, g: f.geometry })))
      .catch(() => { netFail(); return []; });
    names ??= await namesP;
    if (map.getZoom() >= Z_PIN || !othersReady) return;
    nameLayer.addTo(map);
    const v = map.getBounds().pad(0.1);
    const items: { el: HTMLElement; x: number; y: number; w: number; h: number }[] = [];
    // 시·군·구마다 이 도구 개수(주소 /도구/시도/시군구/…로 센다). 카드 모양은 전월세 지도 가격 카드와 같은 것(2026-12-01 '지도 공통 통일')
    const by = new Map<string, { tone?: string; tag?: string }[]>();
    for (const p of others) { const [, , sd, sg] = p.href.split('/'); if (sd && sg) { const k = `${sd}__${sg}`; by.set(k, [...(by.get(k) ?? []), p]); } }
    for (const n of [...names].sort((a, b) => (by.get(b.f)?.length ?? 0) - (by.get(a.f)?.length ?? 0) || b.n - a.n)) {
      if (!v.contains(n.l)) continue;
      const kids = by.get(n.f) ?? [];
      const c = kids.length;
      const r0 = c ? repOf(kids).rep : '';
      const rep = ['약국', '화장실', '발급기', '요금 확인'].includes(r0) ? '' : r0; // 알려 줄 값이 없으면 이름만
      const m = L.marker(n.l, { keyboard: true, title: '', icon: L.divIcon({ className: 'mv-lbl-wrap', iconSize: [0, 0], html: `<span class="kk-area kk-tl${c ? '' : ' is-zero'}"><s>${esc(n.nm)}</s>${rep ? `<b>${esc(rep).replace(/^([\d,]+)(원.*)$/, '$1<small>$2</small>')}</b>` : ''}</span>` }) }); // 0곳도 같은 카드(흰 바탕), 2026-12-01 사용자 '크기·라벨 통일감' 시안 B
      m.on('click', () => { touched = true; kk('시·군·구 카드 누름 → 확대', { 이름: n.nm }); flashArea(L, areaLayer, n.g as GeoJSON.Geometry); flyNext(map, L, L.geoJSON(n.g as GeoJSON.GeoJsonObject).getBounds(), Z_PIN, n.l); });
      m.addTo(nameLayer);
      const el = m.getElement(); el?.setAttribute('role', 'button'); el?.setAttribute('aria-label', `${n.nm} ${NOUN}${rep ? ` ${rep}` : ' 없음'}, 눌러서 확대`);
      const sp = el?.querySelector<HTMLElement>('.kk-area');
      if (sp) { const pt = map.latLngToContainerPoint(n.l); items.push({ el: sp, x: pt.x, y: pt.y, w: sp.offsetWidth, h: sp.offsetHeight }); }
    }
    placeLabels(items);
  };
  map.on('moveend', () => void drawNames?.()); // 확대 끝엔 zoomend·moveend 둘 다 와서 두 번 그렸다(2026-12-03) → moveend만
  void drawNames?.();

  let meMarker: Leaflet.Marker | null = null;
  return {
    focus() { /* 핀 화면은 repin으로 */ },
    // 주차장 화면끼리 이동(2026-11-27 사용자 '주차장 고를 때 꼭 화면이 깜빡여야 해?'): 지도를 새로 만들지 않고
    // 핀·지역 틀·고른 핀만 바꾼다. 확대·위치는 그대로, 고른 핀이 화면 밖이거나 묶음 속이면 그 핀만 보이게.
    repin(quiet = false) {
      const nextPts = JSON.parse(canvas.dataset.points || '[]') as Pt[];
      const nextArea = JSON.parse(canvas.dataset.area || 'null') as Area | null;
      const prev = active;
      const samePts = nextPts.length === points.length && nextPts.every((p) => byId.has(p.id));
      if (!samePts) {
        points = nextPts; byId = new Map(points.map((p) => [p.id, p]));
        // 다른 지역 줄로 만든 핀은 이 화면 정보(주소·요금 설명)로 바꿔 둔다
        for (const o of others) ptBy.set(o.href, o);
        points.forEach(ensure);
        filterIds = null; render();
      }
      active = hrefOf(canvas.dataset.focusId ?? null);
      if (prev) paint(prev);
      if (!quiet) touched = false;
      const areaChanged = JSON.stringify(nextArea) !== JSON.stringify(area);
      area = nextArea;
      if (areaChanged) { flashNext = !(quiet || syncing); void drawArea(false); }
      if (quiet || syncing) return; // 지도를 움직여 바뀐 화면: 확대·위치는 그대로
      if (active) {
        const m = markers.get(active), f = ptBy.get(active);
        if (m && f) {
          if (!map.getBounds().contains([f.lat, f.lng])) map.setView([f.lat, f.lng], Math.max(map.getZoom(), 16), { animate: false });
          if (cluster.getVisibleParent(m) === m) paint(active); else cluster.zoomToShowLayer(m, () => paint(active!));
        }
      } else if (!samePts || areaChanged) fit();
    },
    hover(id) {
      clearHover();
      const h = hrefOf(id);
      const m = h ? markers.get(h) : null;
      if (!m || !inLayer.has(h!)) return;
      const vis = cluster.getVisibleParent(m);
      hoverEl = (vis?.getElement() as HTMLElement | undefined) ?? null;
      hoverEl?.classList.add('is-hover');
    },
    // 목록 줄 누름(shell.ts): 그 핀이 묶음 속이면 풀릴 만큼 확대해서, 핀을 누른 것과 같게(고름 표시 + 카드)
    select(id) {
      const h = hrefOf(id), m = h ? markers.get(h) : null;
      if (!h || !m) return;
      if (!inLayer.has(h)) return; // 조건 칩에 걸러져 지도에 없는 곳
      const ll = m.getLatLng();
      if (map.getZoom() < 16 || !map.getBounds().pad(-0.1).contains(ll)) map.setView(ll, Math.max(map.getZoom(), 16), { animate: false });
      const fire = () => { m.fire('click', { originalEvent: new MouseEvent('click') }); };
      if (cluster.getVisibleParent(m) === m) fire(); else cluster.zoomToShowLayer(m, fire);
    },
    filter(ids) {
      clearHover();
      // 목록 전체(필터 없음)와 같으면 다른 지역 핀도 함께
      filterIds = ids && ids.size < points.length ? ids : null;
      arm(map); // 조건을 바꾸면 새로 보이는 핀만 톡(motion.ts)
      render();
    },
    me(pt, near) {
      meMarker?.remove();
      // 이 화면 지역 밖의 가까운 주차장도 핀으로 더한다(내 주변은 지역 경계를 모름)
      const add: Leaflet.Marker[] = [];
      for (const l of near ?? []) {
        if (markers.has(l.href) && inLayer.has(l.href)) continue;
        ensure({ id: `near:${l.href}`, name: l.name, lat: l.lat, lng: l.lng, href: l.href, tag: l.tag, tone: l.tone });
        if (!inLayer.has(l.href)) { inLayer.add(l.href); add.push(markers.get(l.href)!); }
      }
      if (add.length) { cluster.addLayers(add); canvas.parentElement?.querySelector('.mv-nopins')?.remove(); }
      meMarker = L.marker([pt.lat, pt.lng], { icon: meIcon(L), interactive: false, keyboard: false, zIndexOffset: 2000 }).addTo(map);
      const pts: [number, number][] = [[pt.lat, pt.lng], ...(near ?? []).slice(0, 5).map((l) => [l.lat, l.lng] as [number, number])];
      if (pts.length > 1) map.fitBounds(L.latLngBounds(pts), { padding: [48, 48], maxZoom: 16 }); else map.setView([pt.lat, pt.lng], 15);
    },
        resize() { map.invalidateSize(); },
    reveal() {
      const p = active ? ptBy.get(active) : null;
      if (p && !map.getBounds().pad(-0.12).contains([p.lat, p.lng])) map.panTo([p.lat, p.lng]);
    },
    destroy() { releaseMap(map); },
  };
}
