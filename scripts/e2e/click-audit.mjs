// 전체 자동 클릭 점검(2026-11-30 사용자 '버튼 안 눌리는 것들이나 오류 등 전체 점검').
// 폰(375·390)·PC(1024·1280·1440)에서 주요 화면을 열고 확인한다:
//  ① 페이지 오류·콘솔 오류 ② 가로 넘침 ③ 보이는 버튼·링크가 다른 요소에 가려 눌리지 않는지(가운데 점이 그 요소에 닿는지)
//  ④ 누름 영역 44px 미만 ⑤ 같은 사이트 링크가 열리는지(200) ⑥ 화면별 핵심 동작(유형 칩·탭·시트·지역 고르기·검색·지도 알약)
// 쓰는 법: npm run build && npm run preview(다른 창) → node scripts/e2e/click-audit.mjs  (BASE=주소 로 바꿀 수 있음)
// 필요: playwright(npx playwright install chromium). 저장소 의존성에는 넣지 않았다(점검할 때만 씀).
// 결과: 콘솔 요약 + scripts/e2e/out/report.json. 문제가 있으면 끝 상태 코드 1.
import { createRequire } from 'node:module';
// 저장소에 playwright가 없으면 전역 설치본을 쓴다(NODE_PATH=$(npm root -g))
const { chromium } = await import('playwright').catch(() => createRequire(import.meta.url)(createRequire(import.meta.url).resolve('playwright', { paths: (process.env.NODE_PATH ?? '').split(':') })));
import { mkdirSync, writeFileSync } from 'node:fs';
import { pickClick } from './pick.mjs';

const BASE = process.env.BASE ?? 'http://localhost:4321';
const PAGES = [
  '/', '/rent/', '/rent/seoul/', '/rent/seoul/mapo-gu/', '/rent/seoul/mapo-gu/망원동/', '/rent/gyeonggi/seongnam-si/',
  '/parking/', '/parking/seoul/', '/parking/seoul/mapo-gu/', '/parking/gyeonggi/seongnam-si/', '/parking/seoul/free/',
  '/about/', '/guide/', // /muin/은 없어짐(개선 26)
  '/kok/', '/kok/seoul/mapo-gu/망원동/', '/pharmacy/', '/toilet/', '/rent/compare/', '/privacy/', '/contact/',
];
// 폭 다섯 가지(전체 점검 A-13, 2026-12-07: 1024에서 [보기 ▾]가 버튼 밑에 숨은 걸 1280·375만 봐서 놓침). 빠르게 돌릴 땐 SIZES=phone,pc
const ALL_SIZES = [{ name: 'phone', width: 375, height: 780, mobile: true }, { name: 'phone390', width: 390, height: 844, mobile: true },
  { name: 'pc1024', width: 1024, height: 768, mobile: false }, { name: 'pc', width: 1280, height: 800, mobile: false }, { name: 'pc1440', width: 1440, height: 900, mobile: false }];
const SIZES = process.env.SIZES ? ALL_SIZES.filter((s) => process.env.SIZES.split(',').includes(s.name)) : ALL_SIZES;
const issues = [];
const add = (size, path, kind, detail) => issues.push({ size, path, kind, detail });
const linkSeen = new Map();

async function checkPage(page, size, path) {
  const errs = [];
  const onErr = (e) => errs.push(String(e).slice(0, 200));
  const onCon = (m) => { if (m.type() === 'error' && !/vworld|favicon|ERR_|net::/i.test(m.text())) errs.push(m.text().slice(0, 200)); };
  page.on('pageerror', onErr); page.on('console', onCon);
  const r = await page.goto(BASE + encodeURI(path), { waitUntil: 'networkidle' }).catch((e) => { add(size, path, '열기 실패', String(e).slice(0, 120)); return null; });
  if (!r) return;
  if (r.status() >= 400) { add(size, path, '열기 실패', `HTTP ${r.status()}`); return; }
  await page.waitForTimeout(1500);
  // ② 가로 넘침
  const ov = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  if (ov > 1) add(size, path, '가로 넘침', `${ov}px`);
  // ③④ 버튼·링크: 가려짐, 44px
  const res = await page.evaluate(() => {
    const out = { covered: [], small: [], links: [] };
    const sel = 'a[href], button, summary, [role="button"], [role="tab"], input:not([type="hidden"]), select, textarea, label[for]';
    const vis = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth; };
    const name = (el) => (el.getAttribute('aria-label') || el.textContent || el.getAttribute('href') || el.tagName).replace(/\s+/g, ' ').trim().slice(0, 40);
    for (const el of document.querySelectorAll(sel)) {
      if (el.closest('.leaflet-container') && !el.closest('.leaflet-control')) continue; // 지도 위 표시는 따로 본다
      if (el.closest('#map-pane') && document.documentElement.dataset.sheet === 'full' && innerWidth < 1024) continue; // 폰 목록 화면: 지도는 목록 뒤(버튼으로 바꿈)
      if (el.matches('.sr-only, .sr-only *') || el.closest('[hidden], [aria-hidden="true"]')) continue;
      const dt = el.closest('details:not([open])'); if (dt && el.parentElement !== dt) continue; // 닫힌 판 속
      if (dt && dt.parentElement?.closest('details:not([open])')) continue; // 닫힌 판 속의 접힌 판(겉 판이 닫혀 있으면 안 보임)
      if (el.closest('.sh-body') && document.documentElement.dataset.sheet === 'peek' && innerWidth < 640) { /* 접힌 시트 아래쪽은 스크롤로 닿는다 */ }
      if (el.tagName === 'A' && el.getAttribute('href')) out.links.push(new URL(el.getAttribute('href'), location.href).href);
      if (!vis(el)) continue;
      const r = el.getBoundingClientRect();
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      if (cx < 0 || cy < 0 || cx > innerWidth || cy > innerHeight) continue;
      // 스크롤 상자 밖으로 잘린 것(스크롤하면 닿음)은 가림이 아니다
      let clipped = false;
      for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) { const o = getComputedStyle(p); if (/(auto|scroll|hidden|clip)/.test(o.overflow + o.overflowY + o.overflowX)) { const q = p.getBoundingClientRect(); if (cy < q.top || cy > q.bottom || cx < q.left || cx > q.right) { clipped = true; break; } } }
      if (clipped) continue;
      const hit = document.elementFromPoint(cx, cy);
      if (hit?.closest('.v-tab') && document.scrollingElement.scrollHeight > innerHeight) continue; // 폰 아래 메뉴 줄(고정) 밑은 스크롤하면 닿는다(구조 v4)
      if (hit?.closest('.kk-cmore') && hit.parentElement?.contains(el)) continue; // 칩 줄 '›' 단추 밑의 칩은 밀면 닿는다(chip-more.ts)
      if (hit?.closest('#sh-toggle') && el.closest('#main')) continue; // 목록 끝은 버튼 높이만큼 비워 둬서 스크롤하면 닿는다
      const lab = el.tagName === 'INPUT' && el.id ? document.querySelector(`label[for="${el.id}"]`) : null;
      if (hit && hit !== el && !el.contains(hit) && !hit.contains(el) && !(lab && (lab === hit || lab.contains(hit))) && !(el.tagName === 'INPUT' && hit.closest('label')?.contains(el)))
        out.covered.push(`${name(el)} ← ${hit.tagName.toLowerCase()}.${String(hit.className).split(' ')[0]}`);
      // 누름 영역: 요소 + ::after 확장은 못 재므로 본 크기만. 글 속 링크(문장 안)는 예외(WCAG 2.5.8 inline 예외)
      const inline = el.tagName === 'A' && getComputedStyle(el).display === 'inline';
      if (!inline && !['INPUT', 'TEXTAREA'].includes(el.tagName) && (r.width < 24 || r.height < 24)) out.small.push(`${name(el)} ${Math.round(r.width)}×${Math.round(r.height)}`);
    }
    return out;
  });
  for (const c of res.covered) add(size, path, '가려져 안 눌림', c);
  for (const s of res.small) add(size, path, '누름 영역 24px 미만', s);
  // ⑤ 링크 열림(같은 사이트, 처음 보는 것만)
  for (const h of new Set(res.links)) {
    const u = new URL(h); if (u.origin !== new URL(BASE).origin || linkSeen.has(u.pathname)) continue;
    const st = await page.evaluate((x) => fetch(x, { method: 'GET' }).then((r) => r.status).catch(() => 0), u.pathname); linkSeen.set(u.pathname, st);
    if (st >= 400 || st === 0) add(size, path, '깨진 링크', `${u.pathname} → ${st}`);
  }
  // ⑥ 화면별 동작
  await flows(page, size, path);
  for (const e of errs) add(size, path, '오류', e);
  page.off('pageerror', onErr); page.off('console', onCon);
}

async function tryStep(size, path, label, fn) { try { await fn(); } catch (e) { add(size, path, '동작 실패', `${label}: ${String(e).split('\n')[0].slice(0, 160)}`); } }

async function flows(page, size, path) {
  const T = 4000;
  // 유형·전월세 칩
  if (await page.locator('#main [data-rm-t]').count()) await tryStep(size, path, '유형 칩', async () => {
    for (const t of ['v', 'o', 'a']) { await pickClick(page, `#main [data-rm-t="${t}"]`, undefined, T); const rt = await page.evaluate(() => document.documentElement.dataset.rt); if (rt !== t) throw new Error(`눌러도 ${t}로 안 바뀜(${rt})`); }
    await pickClick(page, '#main [data-rm-k="w"]', undefined, T); await pickClick(page, '#main [data-rm-k="j"]', undefined, T);
  });
  // 탭
  const tabs = page.locator('#main [role="tab"]');
  if (await tabs.count()) await tryStep(size, path, '탭', async () => {
    const n = await tabs.count();
    for (let i = 0; i < n; i++) { if (size.startsWith('phone') && await page.evaluate(() => document.documentElement.classList.contains('msheet'))) await setSheet(page, 'full'); await tabs.nth(i).click({ timeout: T }); if (await tabs.nth(i).getAttribute('aria-selected') !== 'true') throw new Error(`${i + 1}번째 탭이 안 열림`); }
    await tabs.first().click({ timeout: T });
  });
  // 폰 지도 ↔ 목록 버튼
  if (size.startsWith('phone') && await page.locator('#sh-toggle').isVisible().catch(() => false)) await tryStep(size, path, '지도↔목록 버튼', async () => {
    const a = await page.evaluate(() => document.documentElement.dataset.sheet);
    await page.locator('#sh-toggle').click({ timeout: T }); await page.waitForTimeout(300);
    const b = await page.evaluate(() => document.documentElement.dataset.sheet);
    if (a === b) throw new Error(`눌러도 그대로(${a})`);
    await page.locator('#sh-toggle').click({ timeout: T }); await page.waitForTimeout(300);
  });
  // 지역 고르기 판
  const picks = page.locator('#main .v-place .v-pick > summary');
  if (await picks.count()) await tryStep(size, path, '지역 고르기', async () => {
    if (size.startsWith('phone')) await setSheet(page, 'peek');
    const last = picks.last();
    await last.click({ timeout: T });
    const pop = page.locator('#main .v-pick[open] .pop');
    await pop.waitFor({ state: 'visible', timeout: T });
    const q = pop.locator('[data-pop-q]');
    if (await q.count()) { await q.fill('ㅁ'); await page.waitForTimeout(200); await q.fill(''); }
    const box = await pop.boundingBox(); const vp = page.viewportSize();
    if (box && (box.y < -1 || box.y + Math.min(box.height, 200) > vp.height + 1)) throw new Error('판이 화면 밖으로 나감');
    await pop.locator('.pop-x').click({ timeout: T });
  });
  // 머리말 검색
  if (await page.locator('[data-sheet-open]').first().isVisible().catch(() => false)) await tryStep(size, path, '검색', async () => {
    await page.locator('[data-sheet-open]').first().click({ timeout: T });
    const q = page.locator('#v-sheet input[type="search"]').first();
    await q.fill('망원'); await page.waitForTimeout(900);
    if (!(await page.locator('#v-sheet .v-sres-row').count())) throw new Error("'망원' 결과 없음");
    await page.keyboard.press('Escape');
  });
  // 지도 알약·묶음(전월세 동 화면, 주차장 시·군·구)
  if (/^\/(rent|parking)\/[^/]+\/[^/]+\//.test(path)) await tryStep(size, path, '지도 표시 누르기', async () => {
    if (size.startsWith('phone')) await setSheet(page, 'peek');
    await page.waitForTimeout(800);
    // 화면에 보이고 손가락이 실제로 닿는(위에 다른 것이 없는) 표시 하나를 고른다
    const pt = await page.evaluate(() => {
      for (const el of document.querySelectorAll('.leaflet-marker-pane .kk-pin, .leaflet-marker-pane .kk-grp, .leaflet-marker-pane .kk-lf, .leaflet-marker-pane .kk-pl, .leaflet-marker-pane .kk-area')) {
        const r = el.getBoundingClientRect(); if (!r.width || getComputedStyle(el.closest('.leaflet-marker-icon') ?? el).visibility === 'hidden') continue;
        const x = r.left + r.width / 2, y = r.top + r.height / 2; if (x < 8 || y < 8 || x > innerWidth - 8 || y > innerHeight - 8) continue;
        const h = document.elementFromPoint(x, y); if (h && (el.matches('.kk-area') && h.closest('.leaflet-container') && !h.closest('.leaflet-control') || el.contains(h) || h.contains(el) || h.closest('.leaflet-marker-icon') === el.closest('.leaflet-marker-icon'))) return [x, y];
      }
      return null;
    });
    if (!pt) throw new Error('누를 수 있는 지도 표시가 화면에 없음');
    const before = await page.evaluate(() => location.href + '|' + document.querySelector('#map-pane .leaflet-map-pane')?.style.transform + '|' + document.querySelector('#map-pane .leaflet-proxy')?.style.transform + '|' + document.querySelectorAll('.is-on, .is-active, .is-sel').length + (document.querySelector('.mv-card:not([hidden]), .bld-hist:not([hidden])') ? '|card' : ''));
    await page.mouse.click(pt[0], pt[1]); await page.waitForTimeout(1200);
    const after = await page.evaluate(() => location.href + '|' + document.querySelector('#map-pane .leaflet-map-pane')?.style.transform + '|' + document.querySelector('#map-pane .leaflet-proxy')?.style.transform + '|' + document.querySelectorAll('.is-on, .is-active, .is-sel').length + (document.querySelector('.mv-card:not([hidden]), .bld-hist:not([hidden])') ? '|card' : ''));
    if (before === after) throw new Error('눌러도 아무 변화 없음');
  });
}

// 2026-12-02 폰은 끌어 올리는 시트 대신 '지도 ↔ 목록' 버튼(#sh-toggle) 하나: peek = 지도 화면, full = 목록 화면
async function setSheet(page, want) {
  if (want === 'half') want = 'full';
  for (let i = 0; i < 3; i++) { if (await page.evaluate(() => document.documentElement.dataset.sheet) === want) return; await page.locator('#sh-toggle').click({ timeout: 3000 }).catch(() => {}); await page.waitForTimeout(350); }
}

// ⑦ 두 지도 일관성(2026-11-30 사용자 '같은 사이트는 일관성도 중요'): 전월세 건물 알약과 주차장 핀을 같은 잣대로 재서 다른 값을 적는다
async function sample(page, url, sel) {
  await page.goto(BASE + encodeURI(url), { waitUntil: 'networkidle' }); await page.waitForTimeout(1500);
  for (let i = 0; i < 3 && !(await page.locator(sel).count()); i++) { await page.locator('.mv-tools .mv-z').first().click().catch(() => {}); await page.waitForTimeout(800); }
  const pt = await page.evaluate((sel) => { const m = document.querySelector('#map-pane').getBoundingClientRect(); for (const el of document.querySelectorAll(sel)) { const r = el.getBoundingClientRect(); const x = r.left + r.width / 2, y = r.top + r.height / 2; if (r.width && x > m.left + 320 && x < m.right - 80 && y > m.top + 140 && y < m.bottom - 80) return [x, y]; } return null; }, sel);
  if (!pt) return null;
  const read = () => page.evaluate(([x, y, sel]) => { const el = document.elementFromPoint(x, y)?.closest(sel.split(',')[0].trim().split(' ').pop()) ?? [...document.querySelectorAll(sel)].find((e) => { const r = e.getBoundingClientRect(); return Math.abs(r.left + r.width / 2 - x) < 30 && Math.abs(r.bottom - y) < 80; }); if (!el) return null;
    const c = getComputedStyle(el), b = el.querySelector(':scope > b, .kk-t > b'); const r = el.getBoundingClientRect();
    return { '가격 글자 크기': b ? getComputedStyle(b).fontSize : '', '가격 굵기': b ? getComputedStyle(b).fontWeight : '', '모서리': c.borderRadius, '높이(px)': Math.round(r.height / (new DOMMatrix(c.transform).a || 1)), '포인터': getComputedStyle(el.closest('.leaflet-marker-icon')).cursor, '크기 변화(배)': (new DOMMatrix(c.transform).a).toFixed(2), '움직임 시간': c.transitionDuration.split(',')[0] }; }, [...pt, sel]);
  const base = await read();
  await page.mouse.move(pt[0], pt[1]); await page.waitForTimeout(400);
  const hov = await read();
  return { base, hov };
}
async function consistency(ctx) {
  const page = await ctx.newPage();
  await ctx.route(/vworld/, (r) => r.fulfill({ status: 200, contentType: 'image/png', body: Buffer.alloc(0) }));
  const a = await sample(page, '/rent/seoul/mapo-gu/망원동/', '.leaflet-marker-pane .kk-lf');
  const b = await sample(page, '/parking/seoul/mapo-gu/', '.leaflet-marker-pane .kk-pl');
  await page.close();
  if (!a || !b) { add('pc', '두 지도', '일관성', `잴 표시를 못 찾음(전월세 ${!!a}, 주차장 ${!!b})`); return; }
  for (const st of ['base', 'hov']) for (const k of Object.keys(a[st] ?? {})) {
    const x = a[st]?.[k], y = b[st]?.[k];
    // 2026-12 건물은 잎 카드(.kk-lf), 주차장은 장소 핀(.kk-pl)으로 생김새가 다르다 → 누르는 느낌(포인터)만 맞춘다
    if (k !== '포인터') continue;
    if (String(x) !== String(y)) add('pc', '두 지도', '일관성', `${st === 'hov' ? '마우스 올림 ' : ''}${k}: 전월세 ${x} / 주차장 ${y}`);
  }
}

// ⑧ 건물 알약 전부 눌러 보기(2026-11-30 사용자 '죽어도 안 눌리는 단지'): 화면의 낱개 알약을 하나씩 눌러 그 건물 이력이 열리는지
const PILL_SPOTS = [
  ['/rent/seoul/mapo-gu/망원동/', null],
  ['/rent/gyeonggi/gwacheon-si/갈현동/', null],
  ['/rent/seoul/seocho-gu/신원동/', [37.4547, 127.0626, 16]], // 옆 내곡동은 따로 페이지가 없는 아파트 동
  ['/rent/seoul/seocho-gu/', [37.4547, 127.0626, 16]], // 시·군·구 화면(건물 목록 없음)에서 누르기
];
async function pillsAll(ctx, size) {
  const page = await ctx.newPage();
  const setView = async (v) => { if (v) { await page.evaluate((v) => { window.kkMap?.setView([v[0], v[1]], v[2], { animate: false }); }, v); await page.waitForTimeout(1500); } };
  for (const [url, view] of PILL_SPOTS) {
    await page.goto(BASE + encodeURI(url), { waitUntil: 'networkidle' }); await page.waitForTimeout(1500); await setView(view);
    const names = await page.evaluate(() => [...document.querySelectorAll('.mv-bpin-wrap')].map((e) => e.getAttribute('aria-label') ?? '').filter((l) => l && !l.startsWith('같은 자리')).map((l) => l.split(',')[0]));
    if (!names.length) { add(size, url, '알약 누르기', '건물 알약이 하나도 없음'); continue; }
    let bad = 0;
    for (const nm of names.slice(0, 20)) {
      if (size.startsWith('phone')) await setSheet(page, 'peek');
      const pt = await page.evaluate((nm) => { const el = [...document.querySelectorAll('.mv-bpin-wrap')].find((e) => (e.getAttribute('aria-label') ?? '').split(',')[0] === nm); if (!el) return null; const r = el.querySelector('.kk-lf').getBoundingClientRect(); const x = r.left + r.width / 2, y = r.top + r.height * 0.7; if (x < 4 || y < 60 || x > innerWidth - 4 || y > innerHeight - 4) return 'off'; const h = document.elementFromPoint(x, y); return h && el.contains(h) ? [x, y] : (h?.closest('.leaflet-control') ? '가림: leaflet-control' : `가림: ${h?.tagName.toLowerCase()}.${String(h?.className).split(' ')[0]}`); }, nm); // 배경지도 출처 글자 밑은 지도를 옮기면 닿음
      if (pt === null || pt === 'off') continue;
      if (typeof pt === 'string') { if (!/map-float|map-note|split-main|v-mapf|mv-legend|leaflet-control|v-place|v-rentmode|sh-/.test(pt)) { add(size, url, '알약 누르기', `${nm}: 위에 다른 것이 있어 안 눌림(${pt})`); bad++; } continue; } // 떠 있는 안내·범례 밑은 지도를 옮기면 닿음
      await page.mouse.click(pt[0], pt[1]); await page.waitForTimeout(1600);
      // 폰은 #313부터 핀을 누르면 작은 카드가 먼저 뜬다: 카드의 '3년 이력 보기'(같은 자리 묶음이면 첫 줄)를 눌러야 이력이 열림
      if (size.startsWith('phone')) { const c = page.locator('[data-pc-act="hist"], [data-pc-act="b0"]').first(); if (await c.count()) { await c.click(); await page.waitForTimeout(1600); } else { add(size, url, '알약 누르기', `${nm}: 눌러도 카드가 안 뜸`); bad++; continue; } }
      const got = await page.evaluate(() => document.querySelector('#rent-bld h3')?.textContent?.trim() ?? '');
      if (got !== nm && !(nm === '이름 없는 건물' && got)) { add(size, url, '알약 누르기', `${nm}: 눌러도 이력이 안 열림(열린 것: ${got || '없음'})`); bad++; }
      if (decodeURIComponent(new URL(page.url()).pathname) !== url) { await page.goto(BASE + encodeURI(url), { waitUntil: 'networkidle' }); await page.waitForTimeout(1200); await setView(view); }
      if (bad >= 5) break;
    }
  }
  await page.close();
}

const browser = await chromium.launch();
for (const s of SIZES) {
  const ctx = await browser.newContext({ viewport: { width: s.width, height: s.height }, isMobile: s.mobile, hasTouch: s.mobile });
  await ctx.route(/vworld/, (r) => r.fulfill({ status: 200, contentType: 'image/png', body: Buffer.alloc(0) }));
  const page = await ctx.newPage();
  for (const p of PAGES) await checkPage(page, s.name, p);
  await pillsAll(ctx, s.name);
  await ctx.close();
}
{ const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } }); await consistency(ctx); await ctx.close(); }
await browser.close();
mkdirSync(new URL('./out/', import.meta.url), { recursive: true });
writeFileSync(new URL('./out/report.json', import.meta.url), JSON.stringify(issues, null, 2));
const by = Object.groupBy(issues, (i) => i.kind);
console.log(`점검 ${SIZES.length * PAGES.length}화면, 문제 ${issues.length}건`);
for (const [k, xs] of Object.entries(by)) { console.log(`\n■ ${k} ${xs.length}건`); for (const x of xs.slice(0, 40)) console.log(`  [${x.size}] ${x.path}  ${x.detail}`); }
process.exitCode = issues.length ? 1 : 0;
