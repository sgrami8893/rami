// 지도 핀 움직임(2026-12-03 사용자 '지도 레이어·핀에 애니메이션'): 모든 지도(전월세·생활 지도·둘러보기)가 같이 쓴다.
//  · 처음 나타날 때만: 핀이 자기 자리(꼭짓점)에서 톡 커지며 나타난다. 화면 가운데에서 가까운 것부터 차례로(최대 0.24초 늦게).
//    '처음'은 지도를 열 때·확대 단계(시·군·구 → 동 → 건물)가 바뀔 때·레이어를 켜고 끌 때(arm)뿐. 끌거나 같은 단계에서 줌할 때는 움직이지 않는다.
//  · 누를 때: 누른 핀만 살짝 통 튄다.
//  · 핀의 꼭짓점(= 자리)은 움직이지 않는다(2026-12-01 사용자 '뒤늦게 제자리로 움직이는 게 보임' → 자리를 고정하고 크기만).
//  · '움직임 줄이기'를 켠 사람, 화면 밖 핀, 한 번에 많을 때(MAX 넘는 것)는 움직이지 않는다. transform·opacity만 써서 버벅이지 않게.
import type * as Leaflet from 'leaflet';
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

const ARM_MS = 700; // arm 뒤 이만큼 안에 붙는 핀만 톡
const STAGGER = 180; // 가장 먼 핀이 늦게 나오는 시간(ms)
const MAX = 160; // 한 번에 움직일 핀 수(넘는 것은 그냥 나타남)

type St = { until: number; q: HTMLElement[]; raf: number; n: number; tapAt: number };
const stOf = (map: Leaflet.Map) => ((map as unknown as { __kkMo?: St }).__kkMo ??= { until: 0, q: [], raf: 0, n: 0, tapAt: -1e9 });

/** 지금부터 잠깐 새로 붙는 핀을 '처음 나타남'으로 움직인다 */
export function arm(map: Leaflet.Map) {
  if (reduced()) return;
  const s = stOf(map); s.until = performance.now() + ARM_MS; s.n = 0;
}

// 보이는 핀 요소(마커 칸의 첫 자식)의 지금 transform을 그대로 두고 그 위에 크기만 얹는다. 크기 기준점 = 마커 자리(칸의 0,0)
const prep = (el: HTMLElement, tap = false) => {
  const pin = el.firstElementChild as HTMLElement | null;
  if (!pin || (!tap && pin.style.translate)) return null; // 다른 핀 자리에서 미끄러져 오는 중(rent.ts slide)이면 그 움직임만
  const t = getComputedStyle(pin).transform;
  const m = /^matrix\(([^)]+)\)$/.exec(t);
  const [e, f] = m ? m[1].split(',').slice(4).map(Number) : [0, 0];
  return { pin, t: t === 'none' ? 'translate(0,0)' : t, o: `${-e}px ${-f}px` };
};
const play = (pin: HTMLElement, cls: string, t: string, o: string, delay = 0) => {
  pin.style.setProperty('--kk-t', t); pin.style.setProperty('--kk-o', o); pin.style.setProperty('--kk-d', `${delay}ms`);
  pin.classList.remove('kk-pop', 'kk-tap'); void pin.offsetWidth; pin.classList.add(cls, 'kk-shown'); // kk-shown: 톡이 끝난 뒤 옅게 나타나기(kk-new·vl-anim)가 처음부터 다시 돌아 한 번 깜빡이지 않게(2026-12-08 사용자 '건물 처음 나타날 때 한 번 깜박')
  const done = () => { pin.classList.remove(cls); pin.style.removeProperty('--kk-t'); pin.style.removeProperty('--kk-o'); pin.style.removeProperty('--kk-d'); };
  pin.addEventListener('animationend', done, { once: true });
  setTimeout(done, delay + 600); // 탭이 숨겨져 animationend가 안 올 때
};

const flush = (map: Leaflet.Map) => {
  const s = stOf(map); s.raf = 0;
  const els = s.q.splice(0).filter((el) => el.isConnected);
  if (!els.length) return;
  const sz = map.getSize(), c = sz.divideBy(2), far = Math.hypot(c.x, c.y) || 1;
  const box = map.getContainer().getBoundingClientRect();
  // 읽기(위치·transform) 먼저 모두, 쓰기는 그다음(레이아웃 한 번만)
  const jobs = els.map((el) => {
    const r = el.getBoundingClientRect(), x = r.left - box.left, y = r.top - box.top;
    if (x < -40 || y < -20 || x > sz.x + 40 || y > sz.y + 80) return null; // 화면 밖
    const p = prep(el); return p && { ...p, d: Math.hypot(x - c.x, y - c.y) };
  });
  for (const j of jobs) { if (!j || s.n >= MAX) continue; s.n++; play(j.pin, 'kk-pop', j.t, j.o, Math.round((Math.min(j.d, far) / far) * STAGGER)); }
};

/** 지금 붙어 있는 이 핀들을 바로 '처음 나타남'으로 움직인다(핀 붙들기가 옛 핀 그림과 맞바꿀 때: 달라진 핀만 넘겨준다) */
export function popNow(map: Leaflet.Map, els: HTMLElement[]) {
  if (reduced() || !els.length) return;
  const s = stOf(map); s.until = 0; s.n = 0; s.q.push(...els); cancelAnimationFrame(s.raf); s.raf = 0; flush(map);
}
/** 돌고 있는 '톡'을 멈추고 원래 모양으로(가려진 채 돌던 움직임을 맞바꾸기 직전에 치운다) */
export function stopPop(el: HTMLElement) {
  const pin = el.firstElementChild as HTMLElement | null; if (!pin) return;
  pin.classList.remove('kk-pop', 'kk-tap'); pin.style.removeProperty('--kk-t'); pin.style.removeProperty('--kk-o'); pin.style.removeProperty('--kk-d');
}

/** 지도에 붙인다: 새 핀 → (arm 중이면) 톡, 핀 누름 → 통 */
export function mountMotion(L: typeof Leaflet, map: Leaflet.Map) {
  const c = map.getContainer() as HTMLElement & { __kkMoOn?: boolean };
  if (c.__kkMoOn) return; // 같은 지도 칸을 다시 쓸 때(releaseMap) 한 번만
  c.__kkMoOn = true;
  const s = stOf(map);
  // createMap 안에서(지도 종류별 이벤트 기록 전에) 달아 releaseMap이 떼지 않는다
  map.on('layeradd', (e: Leaflet.LayerEvent) => {
    if (!(e.layer instanceof L.Marker)) return;
    const el = e.layer.getElement(); if (!el) return;
    // 누르면 '고른 모양'의 새 핀으로 바뀌는 곳(전월세 건물 잎 핀): 막 누른 뒤 붙은 고른 핀에 통
    if (performance.now() - s.tapAt < 600 && el.querySelector('.is-on')) { s.tapAt = -1e9; requestAnimationFrame(() => { const p = prep(el, true); if (p) play(p.pin, 'kk-tap', p.t, p.o); }); return; }
    if (performance.now() > s.until) return;
    s.q.push(el); if (!s.raf) s.raf = requestAnimationFrame(() => flush(map));
  });
  c.addEventListener('click', (ev) => {
    if (reduced()) return;
    const el = (ev.target as Element).closest<HTMLElement>('.leaflet-marker-icon');
    if (!el || !c.contains(el)) return;
    s.tapAt = performance.now();
    // 누른 뒤 모양이 바뀌는 핀(잎 핀이 이름 칸으로 커짐)도 있어 한 장면 뒤에 잰다
    requestAnimationFrame(() => { if (!el.isConnected) return; const p = prep(el, true); if (p) play(p.pin, 'kk-tap', p.t, p.o); });
  }, true);
  arm(map); // 지도를 처음 열 때
}

/** 두 점 사이 선을 그리듯 잇는다(비교 화면 점선). 끝나면 done */
export function growLine(line: Leaflet.Polyline, from: Leaflet.LatLngExpression, to: Leaflet.LatLngExpression, L: typeof Leaflet, done?: () => void) {
  const a = L.latLng(from), b = L.latLng(to);
  if (reduced()) { line.setLatLngs([a, b]); done?.(); return; }
  const t0 = performance.now(), dur = 420;
  line.setLatLngs([a, a]);
  const step = (now: number) => {
    const k = Math.min(1, (now - t0) / dur), e = 1 - (1 - k) ** 3;
    line.setLatLngs([a, L.latLng(a.lat + (b.lat - a.lat) * e, a.lng + (b.lng - a.lng) * e)]);
    if (k < 1) requestAnimationFrame(step); else done?.();
  };
  requestAnimationFrame(step);
}
