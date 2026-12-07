// 지도 화면 안에서 페이지 이동(2026-11-26 사용자 '상세 보고 지도로 돌아오기 어렵다', '도구 누르면 바로 지도 전환').
// 지도(#map-pane)가 있는 페이지끼리는 전체를 다시 불러오지 않고 바꾼다.
// - 같은 전월세 지도끼리: 본문(#main)만 바꾸고 지도는 그대로(확대·위치·선택 유지). 'dnkk:swap'으로 지도 초점만 옮긴다.
// - 주차장 핀 지도끼리: 지도는 그대로 두고 핀·지역 틀·고른 핀만 바꾼다(repin). 전월세↔주차장만 지도 칸을 바꾸고 새로 그린다. 도구 전환(data-keep-view)이면 지금 지도 위치를 그대로 쓴다.
//   배경지도 조각은 브라우저가 이미 받아 둔 것을 다시 쓴다(저장·프록시 없음).
// - 주소는 history.pushState로 실제 정적 페이지 주소가 되므로 새로고침·공유·검색엔진은 정적 페이지를 그대로 본다.
// - 새 본문에 처음 보는 스크립트(<script type=module src>)가 있으면 한 번 불러오고, 이미 불러온 스크립트는 onPage()로 등록된 초기화를 다시 돌린다.
// - 받아 온 HTML은 같은 출처의 우리 정적 페이지뿐이다. 인라인 스크립트는 실행하지 않는다.
import { announce } from './copy.ts';
import { toast } from './ui/toast.ts';

export type SwapDetail = { focus: Record<string, string | undefined> | null; url: string; remount: boolean; quiet?: boolean };
const cache = new Map<string, string>();
const keyOf = (u: URL) => u.pathname + u.search;
let current = '';
let depth = 0; // 이 탭에서 바꿔 이동한 횟수(되돌아가기 버튼 표시용)
let started = false;
const loadedSrc = new Set<string>();
/** 도구 전환 때 넘겨줄 지도 위치(map-panel·rent-map이 새 지도를 그릴 때 한 번 쓴다) */
let keepView: { lat: number; lng: number; zoom: number } | null = null;
export const takeView = () => { const v = keepView; keepView = null; return v; };
export const setView = (v: { lat: number; lng: number; zoom: number } | null) => { keepView = v; };

// 도구가 다르면(주차장 ↔ 무인발급기) 같은 핀 지도라도 새로 그린다(다른 지역 핀 목록이 도구마다 다름)
const kindOf = (doc: Document) => { const c = doc.querySelector('#map-pane .map-canvas') as HTMLElement | null; const k = c?.dataset.kind || (doc.querySelector('#map-pane') ? 'pins' : ''); return k === 'pins' && c?.dataset.tool ? `pins:${c.dataset.tool}` : k; };
const PATHS = /^\/($|rent\/|parking\/|pharmacy\/|clinic\/|sports\/|toilet\/|childcare\/|kok\/|my\/|apply\/)/; // 발급기(동결)는 옛 스크립트라 보통 이동. 약국·병원·체육관·화장실도 같은 지도 위에서 바꿈(2026-12-04 사용자 "핀 바꿨다고 화면 안 깜빡이게")

// 같은 화면을 두 번 받지 않게: 미리 받는 중(warm)에 누르면 그 요청을 이어 쓴다
const inflight = new Map<string, Promise<string | null>>();
function fetchHtml(url: URL): Promise<string | null> {
  const k = keyOf(url);
  let p = inflight.get(k);
  if (!p) {
    p = fetch(url.href, { headers: { Accept: 'text/html' } }).then(async (r) => {
      if (!r.ok || !(r.headers.get('content-type') ?? '').includes('text/html')) return null;
      const html = await r.text(); cache.set(k, html); return html;
    }).finally(() => inflight.delete(k));
    inflight.set(k, p);
  }
  return p;
}
async function load(url: URL): Promise<Document | null> {
  const html = cache.get(keyOf(url)) ?? await fetchHtml(url);
  return html ? new DOMParser().parseFromString(html, 'text/html') : null;
}
// 미리 받아 두기(2026-12-07 미리보기에서 잼: 화면마다 첫 요청은 0.43~0.51초, 두 번째부터 0.03초 — Cloudflare가 그 화면을 처음 내줄 때 느리다.
// 손님이 적은 사이트라 '처음'이 흔해서, 메뉴를 누르면 0.5초쯤 아무 반응이 없어 보였다). 마우스를 올리거나 손가락이 닿는 순간 받기 시작하고,
// 메뉴 칸 화면(4~5개, 각 14~33KB)은 한가할 때 미리 받는다. 데이터 절약을 켰거나 느린 망(2G)이면 하지 않는다
const softUrl = (a: HTMLAnchorElement | null) => {
  if (!a || a.target || a.hasAttribute('download')) return null;
  const url = new URL(a.href, location.href);
  return url.origin === location.origin && PATHS.test(url.pathname) && keyOf(url) !== current ? url : null;
};
const thrifty = () => { const c = (navigator as unknown as { connection?: { saveData?: boolean; effectiveType?: string } }).connection; return !!c?.saveData || /2g/.test(c?.effectiveType ?? ''); };
function warm(url: URL | null) {
  if (!url || thrifty() || navigator.onLine === false || cache.has(keyOf(url))) return;
  void fetchHtml(url).catch(() => {});
}


/** 새 페이지의 모듈 스크립트(본문 밖 것 포함: 페이지 끝 <script>, 지도 칸 등): 처음 보는 것만 새 요소로 만들어 실행.
 *  인라인 모듈(작은 스크립트는 Astro가 인라인으로 넣음)도 내용이 처음일 때만 한 번 실행한다(2026-11-26 '안 눌리는 버튼' 수정) */
const seenInline = new Set<string>();
function runScripts(root: ParentNode) {
  root.querySelectorAll<HTMLScriptElement>('script[type="module"]').forEach((s) => {
    const n = document.createElement('script'); n.type = 'module';
    const srcAttr = s.getAttribute('src');
    if (srcAttr) {
      const src = new URL(srcAttr, location.href).href;
      if (loadedSrc.has(src)) return;
      loadedSrc.add(src); n.src = src;
    } else {
      const t = s.textContent ?? '';
      if (!t || seenInline.has(t)) return;
      seenInline.add(t); n.textContent = t;
    }
    document.body.append(n);
  });
}

function swap(doc: Document, url: URL, push: boolean, quiet = false) {
  const main = document.getElementById('main');
  const next = doc.getElementById('main');
  if (!main || !next) return false;
  // 같은 종류 지도끼리(전월세↔전월세, 주차장 핀↔핀)는 지도를 그대로 두고 본문만 바꾼다(깜빡임 없음, 2026-11-27 사용자)
  const a = kindOf(document), z = kindOf(doc);
  const cv = document.querySelector<HTMLElement>('#map-pane .map-canvas'), ncv = doc.querySelector<HTMLElement>('#map-pane .map-canvas');
  const remount = !a || a !== z || !cv || !ncv;
  main.replaceChildren(...[...next.childNodes].map((n) => document.importNode(n, true)));
  if (!remount && z !== 'rent') {
    // 핀 지도: 새 화면의 핀·지역·고른 핀·제목·출처만 옮긴다
    for (const k of ['points', 'area', 'focusId'] as const) { if (ncv!.dataset[k] !== undefined) cv!.dataset[k] = ncv!.dataset[k]!; else delete cv!.dataset[k]; }
    const pane = document.getElementById('map-pane')!, np = doc.getElementById('map-pane')!;
    pane.setAttribute('aria-label', np.getAttribute('aria-label') ?? '');
    const t = pane.querySelector('.map-bar h2'), nt = np.querySelector('.map-bar h2'); if (t && nt) t.textContent = nt.textContent;
    const note = pane.querySelector('.map-note'), nn = np.querySelector('.map-note'); if (note && nn) note.replaceWith(document.importNode(nn, true));
    const np0 = pane.querySelector('.mv-nopins'), nnp = np.querySelector('.mv-nopins');
    if (np0 && !nnp) np0.remove(); else if (!np0 && nnp) pane.querySelector('.mv-card')?.before(document.importNode(nnp, true)); else if (np0 && nnp) np0.textContent = nnp.textContent;
  }
  if (remount) {
    const pane = document.getElementById('map-pane'), np = doc.getElementById('map-pane');
    if (pane && np) {
      document.dispatchEvent(new CustomEvent('dnkk:unmount'));
      const fresh = document.importNode(np, true) as HTMLElement;
      // 지도 칸은 옮겨 와서 다시 쓴다(배경 타일·확대 버튼이 그대로라 흰 화면으로 깜빡이지 않음, 2026-12-01 사용자 '메뉴 전환할 때 무조건 깜빡여야 하나')
      const nc = fresh.querySelector<HTMLElement>('.map-canvas');
      if (cv && nc && (cv as unknown as { __kk?: unknown }).__kk) {
        // 바탕 지도 상태(data-base: 네이버·브이월드 예비 등)는 이 칸에 붙은 지도의 것이라 남긴다. 지우면 네이버 판이 Leaflet을 따라가지 않아
        // 동 화면으로 넘어가도 바탕이 첫 화면 자리에 멈춰 있었다(2026-12-02 실사이트 점검)
        const base = cv.dataset.base;
        for (const k of Object.keys(cv.dataset)) delete cv.dataset[k];
        Object.assign(cv.dataset, nc.dataset);
        if (base) cv.dataset.base = base;
        nc.replaceWith(cv);
      }
      pane.replaceWith(fresh);
    }
  }
  // 하단 고정 바(상세의 카카오맵·네이버 지도·주소 복사)도 새 화면 것으로. 예전엔 본문만 바뀌어 바가 빠지거나 남았다(2026-11-27 사용자 제보)
  const bot = document.getElementById('v-bottom'), nbot = doc.getElementById('v-bottom');
  if (bot) bot.replaceChildren(...(nbot ? [...nbot.childNodes].map((n) => document.importNode(n, true)) : []));
  // 머리말 도구 메뉴의 '지금 도구' 표시와 문서 정보
  // 홈('/')은 어느 도구도 아님(전월세로 떨어지면 안 됨: 2026-11-26 맥락 이탈 점검)
  // 메뉴 세 곳(PC 세로 메뉴·시트 탭·폰 메뉴 줄)의 '지금' 표시는 새 화면 HTML 것을 그대로 옮긴다(약국·화장실도 '생활 지도'로, 2026-12-01)
  for (const sel of ['.v-tools a', '.v-tab a', '.v-rail-end a']) {
    const mine = [...document.querySelectorAll<HTMLAnchorElement>(sel)], theirs = [...doc.querySelectorAll<HTMLAnchorElement>(sel)];
    mine.forEach((a, i) => { const c = theirs[i]?.getAttribute('aria-current'); if (c) a.setAttribute('aria-current', c); else a.removeAttribute('aria-current'); });
  }
  document.documentElement.dataset.tool = doc.documentElement.dataset.tool ?? '';
  if (doc.documentElement.dataset.home) document.documentElement.dataset.home = doc.documentElement.dataset.home; else delete document.documentElement.dataset.home;
  if (doc.documentElement.dataset.dong) document.documentElement.dataset.dong = doc.documentElement.dataset.dong; else delete document.documentElement.dataset.dong;
  // 검색 시트는 본문 밖이라 새 화면의 도구로 맞춰 준다(주차장 화면 검색이 전월세 우선으로 남지 않게)
  const sheet = document.getElementById('v-sheet'), nsheet = doc.getElementById('v-sheet');
  if (sheet) sheet.dataset.tool = nsheet?.dataset.tool ?? '';
  document.title = doc.title;
  for (const sel of ['meta[name="description"]', 'link[rel="canonical"]', 'meta[name="robots"]']) {
    const a = document.head.querySelector(sel), b = doc.head.querySelector(sel);
    if (a && b) a.replaceWith(document.importNode(b, true)); else if (a) a.remove(); else if (b) document.head.append(document.importNode(b, true));
  }
  // 새 화면에만 있는 부품 스타일(빌드가 <head>의 <style>로 넣음)을 붙인다. 없으면 '숫자로 정리하면' 같은 칸이 모양 없이 세로로 흩어졌다(2026-12-01 사용자 '여전히 이상')
  const have = new Set([...document.head.querySelectorAll('style')].map((x) => x.textContent ?? ''));
  for (const st of doc.head.querySelectorAll('style')) if (!have.has(st.textContent ?? '')) document.head.append(document.importNode(st, true));
  // 빌드가 부품 스타일을 파일(<link rel=stylesheet>)로 뺐을 때도 같게: 없던 파일만 붙인다(2026-12-02 첫 화면→동 화면 '걸어서 닿는 생활'이 모양 없이 나옴)
  const links = new Set([...document.head.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')].map((x) => x.href));
  for (const ln of doc.head.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')) { const h = new URL(ln.getAttribute('href') ?? '', url).href; if (!links.has(h)) { const n = document.importNode(ln, true) as HTMLLinkElement; n.href = h; document.head.append(n); } }
  // 카드·목록 화면이 열려 있던 기록 칸(주소 같음, shell.ts kkCard·sheet.ts kkList)은 새 화면으로 바꿔 끼운다: 안 그러면 뒤로 가기 한 번이 헛돈다
  if (push) { if (history.state?.kkCard || history.state?.kkList) history.replaceState({ soft: 1, depth }, '', url.href); else history.pushState({ soft: 1, depth }, '', url.href); }
  // 지도를 움직여 가운데 동네가 바뀐 경우(quiet): 주소만 바꿔 두고(뒤로 가기 기록은 쌓지 않음) 초점·스크롤·안내는 건드리지 않는다
  if (quiet) history.replaceState(history.state, '', url.href);
  current = keyOf(url);
  main.scrollTop = 0;
  if (!quiet) {
    if (!matchMedia('(min-width: 1024px)').matches) scrollTo({ top: 0 });
    main.focus({ preventScroll: true });
    announce(`${doc.querySelector('h1')?.textContent?.trim() ?? doc.title} 화면이에요.`);
  }
  const w = window as unknown as { adsbygoogle?: unknown[] };
  if (w.adsbygoogle) main.querySelectorAll('ins.adsbygoogle:not([data-adsbygoogle-status])').forEach(() => w.adsbygoogle!.push({}));
  const canvas = doc.querySelector('#map-pane .map-canvas') as HTMLElement | null;
  const focus = canvas?.dataset.focus ? JSON.parse(canvas.dataset.focus) : null;
  document.dispatchEvent(new CustomEvent<SwapDetail>('dnkk:swap', { detail: { focus, url: url.href, remount, quiet } }));
  runScripts(doc);
  return true;
}

/** 지도 화면 안 이동. 지도 없는 페이지로 가면 보통 이동 */
// 머리말 메뉴처럼 통째로 다시 여는 링크를 누른 뒤엔(페이지가 바뀌는 중) 지도가 뒤늦게 부르는 따라가기·건물 열기를 하지 않는다.
// 이게 없으면 pushState/replaceState가 진행 중인 이동을 취소해서, 전월세 핀을 누른 뒤 '동네' 메뉴를 눌러도 전월세에 남았다(2026-12-03 사용자 제보)
let leavingAt = 0;
// 새 화면에만 있는 CSS 파일(<link rel=stylesheet>, 2026-12-07부터 CSS를 파일로 뺌)을 머리에 먼저 붙이고 받을 때까지(최대 3초) 기다린다.
// swap()은 이미 붙은 파일을 다시 붙이지 않는다
function styles(doc: Document, url: URL): Promise<unknown> {
  const have = new Set([...document.head.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')].map((x) => x.href));
  const wait: Promise<unknown>[] = [];
  for (const ln of doc.head.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')) {
    const h = new URL(ln.getAttribute('href') ?? '', url).href;
    if (have.has(h)) continue;
    const n = document.importNode(ln, true) as HTMLLinkElement; n.href = h;
    wait.push(new Promise((ok) => { n.addEventListener('load', ok, { once: true }); n.addEventListener('error', ok, { once: true }); }));
    document.head.append(n); have.add(h);
  }
  return wait.length ? Promise.race([Promise.all(wait), new Promise((ok) => setTimeout(ok, 3000))]) : Promise.resolve();
}

const leaving = () => Date.now() - leavingAt < 4000;
// 늦게 도착한 이전 이동이 새 이동을 덮지 않게(핀을 누르고 바로 메뉴를 누르면 핀 쪽 화면이 나중에 와서 메뉴 화면을 덮었다)
let seq = 0;
export async function navigate(url: URL, push = true, quiet = false) {
  if (leaving()) return;
  const my = ++seq;
  if (!started) { if (!quiet) location.href = url.href; return; }
  // 연결이 끊겼으면 빈 오류 화면으로 넘어가지 않고 이유만 알린다(2026-12-01)
  if (!quiet && navigator.onLine === false && !cache.has(keyOf(url))) { toast('인터넷 연결이 끊겨 화면을 열 수 없어요. 연결되면 다시 눌러 주세요.', { key: 'net' }); return; }
  if (!quiet) document.documentElement.classList.add('soft-loading');
  try {
    const doc = await load(url);
    if (leaving() || my !== seq) return;
    if (doc && kindOf(doc)) await styles(doc, url); // 새 화면에만 있는 CSS 파일을 먼저 받아 두고 바꾼다(모양 없이 잠깐 보이는 것 막기)
    if (leaving() || my !== seq) return;
    if (doc && kindOf(doc) && swap(doc, url, push, quiet)) return; // quiet + push: 지도 카드를 눌러 옮긴 화면(2026-12-02) — 조용히 바꾸되 '뒤로'로 돌아올 수 있게 기록은 쌓는다
    if (quiet) return;
    location.href = url.href;
  } catch { if (!quiet) { if (navigator.onLine === false) toast('인터넷 연결이 끊겨 화면을 열 수 없어요. 연결되면 다시 눌러 주세요.', { key: 'net' }); else location.href = url.href; } }
  finally { document.documentElement.classList.remove('soft-loading'); }
}

export function initSoftNav() {
  if (started || !document.getElementById('map-pane') || !('pushState' in history)) return;
  started = true;
  document.querySelectorAll<HTMLScriptElement>('script[type="module"]').forEach((s) => { const a = s.getAttribute('src'); if (a) loadedSrc.add(new URL(a, location.href).href); else if (s.textContent) seenInline.add(s.textContent); });
  current = keyOf(new URL(location.href));
  history.replaceState({ ...(history.state ?? {}), soft: 1, depth: 0 }, '');
  addEventListener('pageshow', () => { leavingAt = 0; }); // 뒤로 가기 캐시로 돌아온 화면은 다시 정상

  document.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = (e.target as Element).closest?.('a[href]') as HTMLAnchorElement | null;
    if (!a || a.target || a.hasAttribute('download')) return;
    const url = new URL(a.href, location.href);
    if (url.origin !== location.origin || (url.hash && keyOf(url) === current)) return;
    // 메뉴(PC 왼쪽 세로 메뉴·폰 아래 메뉴)도 지도 화면끼리는 지도를 그대로 두고 판만 바꾼다(2026-12-07 사용자 '화면들 깜빡이는 게 너무 싫은데').
    // 지도 없는 화면(집 공부·소개 등)으로 가는 링크만 통째로 다시 연다
    if (!PATHS.test(url.pathname)) { if (a.closest('header, footer') && !(url.pathname === location.pathname && url.hash)) leavingAt = Date.now(); return; }
    e.preventDefault();
    if (keyOf(url) === current) return;
    depth++;
    // 지도 위 도구 전환은 지금 보던 지도 위치를 그대로 이어 간다
    if (a.hasAttribute('data-keep-view')) document.dispatchEvent(new CustomEvent('dnkk:keep-view'));
    void navigate(url);
  });
  // 누르기 전에 받기 시작: 마우스는 올린 지 65ms 뒤(스쳐 지나가는 건 빼고), 손가락·누름은 닿는 순간
  let hoverT = 0;
  document.addEventListener('pointerover', (e) => {
    if (e.pointerType !== 'mouse') return;
    const a = (e.target as Element).closest?.('a[href]') as HTMLAnchorElement | null;
    clearTimeout(hoverT); if (a) hoverT = window.setTimeout(() => warm(softUrl(a)), 65);
  }, { passive: true });
  document.addEventListener('pointerdown', (e) => warm(softUrl((e.target as Element).closest?.('a[href]') as HTMLAnchorElement | null)), { passive: true });
  // 메뉴 칸(PC 왼쪽·폰 아래) 화면은 한가할 때 미리
  const menu = () => { for (const a of document.querySelectorAll<HTMLAnchorElement>('.v-tools a[href], .v-tab a[href]')) warm(softUrl(a)); };
  const idle = (window as unknown as { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
  window.setTimeout(() => (idle ? idle(menu, { timeout: 4000 }) : menu()), 2500);
  addEventListener('popstate', (e) => {
    const url = new URL(location.href);
    if (keyOf(url) === current) return; // 지도 전체 화면 닫기 등 주소가 같은 뒤로 가기
    if (!cache.has(keyOf(url)) && (!e.state || !e.state.soft)) { location.reload(); return; }
    depth = Number(e.state?.depth) || 0;
    (window as unknown as { __kkPop?: number }).__kkPop = Date.now(); // 지도가 다시 뜨면 떠날 때 자리로(shell.ts BACK_VIEW)
    void navigate(url, false);
  });
}

/** 페이지가 history.replaceState로 주소(쿼리)를 바꾼 뒤 알려 준다(같은 주소 링크 판정이 어긋나지 않게) */
export const noteUrl = () => { if (started) current = keyOf(new URL(location.href)); };

/** 본문이 바뀔 때마다 다시 돌려야 하는 초기화(탭·더 보기·계산기 등). 자기 요소가 없으면 아무것도 하지 않게 짠다 */
export function onPage(fn: () => void) {
  fn();
  document.addEventListener('dnkk:swap', fn);
}
