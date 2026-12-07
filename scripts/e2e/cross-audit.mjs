// 교차 점검(2026-12-03 사용자 '이런 점검도 넣어줘 · 교차점검').
// 한 메뉴에서 지도 핀을 누른 채로 다른 메뉴로 가기 → 뒤로 가기 → 새로고침 → 다시 그 메뉴로, 순서를 섞어 상태가 꼬이지 않는지 본다.
// 계기: 전월세에서 건물 핀을 누르고 바로 '동네' 메뉴를 누르면, 지도가 멈출 때 부른 '따라가기'가 이동을 취소해 전월세에 남았다.
// PC(1280)·폰(390) 모두, 메뉴 5개(동네·동네 찾기·전월세·생활 지도·담은 곳)끼리 모든 조합(5×4=20)을 두 박자(바로·0.9초 뒤)로 돈다.
// 쓰는 법: npm run build && npx astro preview(다른 창) → NODE_PATH=$(npm root -g) node scripts/e2e/cross-audit.mjs  (BASE=주소, ONLY=pc|phone)
// 결과: 콘솔 요약 + scripts/e2e/out/cross.json. 문제가 있으면 끝 상태 코드 1.
import { createRequire } from 'node:module';
const { chromium } = await import('playwright').catch(() => createRequire(import.meta.url)(createRequire(import.meta.url).resolve('playwright', { paths: (process.env.NODE_PATH ?? '').split(':') })));
import { mkdirSync, writeFileSync } from 'node:fs';
import { pickClick } from './pick.mjs';

const BASE = process.env.BASE ?? 'http://localhost:4321';
// 메뉴: 이름, 메뉴 링크 주소, 처음 열 화면, 도착했는지 볼 주소 규칙
const MENUS = [
  { name: '동네', href: '/', open: '/', ok: (p) => p === '/' },
  { name: '동네 찾기', href: '/kok/', open: '/kok/', ok: (p) => p.startsWith('/kok/') },
  { name: '전월세', href: '/rent/', open: '/rent/seoul/mapo-gu/망원동/', ok: (p) => p.startsWith('/rent/') },
  { name: '생활 지도', href: '/pharmacy/', open: '/pharmacy/', ok: (p) => /^\/(pharmacy|toilet|parking|hospital|library|gym|pool|pet|life)\b/.test(p) || p.startsWith('/pharmacy') },
  { name: '담은 곳', href: '/my/', open: '/my/', ok: (p) => p.startsWith('/my/') },
];
const SIZES = [{ name: 'pc', width: 1280, height: 800, mobile: false }, { name: 'phone', width: 390, height: 844, mobile: true }].filter((s) => !process.env.ONLY || s.name === process.env.ONLY);
const SPOT = [37.5560, 126.9050]; // 망원동 가운데쯤
const issues = [];
let runs = 0;
const add = (size, seq, kind, detail) => { issues.push({ size, seq, kind, detail }); console.log(`  ✗ [${size}] ${seq} — ${kind}: ${detail}`); };

// 지도 가운데에서 가장 가까운 눌리는 핀(건물·장소·동 이름표)을 누른다. 없으면 false
async function tapPin(page, only = '') {
  return page.evaluate((only) => {
    const m = document.querySelector('.leaflet-container'); if (!m) return false;
    const r = m.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const els = [...document.querySelectorAll(only || '.leaflet-marker-icon, .leaflet-tooltip.leaflet-interactive, .ex-lbl, .kk-area, .kk-pl')].map((e) => (only ? e.firstElementChild ?? e : e))
      .filter((e) => { const b = e.getBoundingClientRect(); return b.width > 4 && b.height > 4 && b.left > r.left && b.right < r.right && b.top > r.top + 60 && b.bottom < r.bottom - 60; });
    if (!els.length) return false;
    els.sort((a, b) => { const A = a.getBoundingClientRect(), B = b.getBoundingClientRect(); return Math.hypot(A.left - cx, A.top - cy) - Math.hypot(B.left - cx, B.top - cy); });
    const e = els[0], b = e.getBoundingClientRect();
    const hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
    (hit && e.contains(hit) ? hit : e).dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, clientX: b.left + b.width / 2, clientY: b.top + b.height / 2 }));
    return true;
  }, only);
}
const menuSel = (size, href) => `${size.mobile ? '.v-tab' : '.v-tools'} a[href="${href}"]:not([data-mine-nav])`;
const path = (page) => decodeURIComponent(new URL(page.url()).pathname);

async function one(browser, size, from, to, wait) {
  const seq = `${from.name} 핀 → ${wait ? '0.9초 뒤 ' : '바로 '}${to.name}`;
  runs++;
  const ctx = await browser.newContext({ viewport: { width: size.width, height: size.height }, isMobile: size.mobile, hasTouch: size.mobile, deviceScaleFactor: 1 });
  await ctx.route(/pstatic|navercorp|naver\.net|vworld|openstreetmap|tile/i, (r) => r.abort());
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
  try {
    await page.goto(BASE + encodeURI(from.open), { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(2200);
    // 지도를 핀이 보이는 곳으로(전월세는 건물 단계)
    await page.evaluate(([la, ln, z]) => { const m = window.kkMap; if (m) m.setView([la, ln], z, { animate: false }); }, [SPOT[0], SPOT[1], from.href === '/rent/' ? 17 : 15]);
    await page.waitForTimeout(1600);
    const tapped = await tapPin(page);
    if (wait) await page.waitForTimeout(900);
    const link = page.locator(menuSel(size, to.href)).first();
    if (!(await link.isVisible().catch(() => false))) { add(size.name, seq, '메뉴 안 보임', to.name); return; }
    await link.click({ timeout: 4000 });
    await page.waitForTimeout(3200);
    const p1 = path(page);
    if (!to.ok(p1)) add(size.name, seq, '다른 화면에 남음', `${to.name} 눌렀는데 ${p1}${tapped ? '' : ' (핀 못 누름)'}`);
    const cur = await page.locator(`${size.mobile ? '.v-tab' : '.v-tools'} a[aria-current="page"]`).first().getAttribute('href').catch(() => null);
    if (to.href !== '/' && cur !== to.href && !(to.href === '/pharmacy/' && cur)) add(size.name, seq, '메뉴 켜짐 표시 어긋남', `켜진 칸 ${cur}`);
    // 뒤로 가기: 메뉴 화면을 벗어나야 한다(같은 화면에 갇히지 않게)
    await page.goBack({ waitUntil: 'domcontentloaded' }).catch(() => {});
    await page.waitForTimeout(2200);
    const p2 = path(page);
    if (from.href !== to.href && to.ok(p2) && !from.ok(p2)) add(size.name, seq, '뒤로 가기 안 됨', p2);
    // 새로고침 뒤 지도·메뉴가 살아 있는지
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(2200);
    const alive = await page.evaluate(() => !!document.querySelector('.leaflet-container') || location.pathname.startsWith('/my/') || !!document.querySelector('#main h1'));
    if (!alive) add(size.name, seq, '새로고침 뒤 빈 화면', path(page));
    // 다시 그 메뉴로
    const back = page.locator(menuSel(size, to.href)).first();
    if (await back.isVisible().catch(() => false)) { await back.click({ timeout: 4000 }).catch(() => {}); await page.waitForTimeout(2500); if (!to.ok(path(page))) add(size.name, seq, '다시 누른 메뉴로 안 감', path(page)); }
    if (errs.length) add(size.name, seq, '스크립트 오류', errs.slice(0, 2).join(' | '));
  } catch (e) { add(size.name, seq, '점검 실패', String(e).slice(0, 160)); }
  finally { await ctx.close(); }
}

// 건물 상세를 연 채 지도를 옮기고 전세↔월세를 바꾸면: 지도 자리는 그대로, 상세는 열린 채(2026-12-03 사용자 '위치가 바껴')
async function kindSwap(browser, size) {
  const seq = '전월세 건물 상세 → 지도 옮김 → 전세·월세 바꿈';
  runs++;
  const ctx = await browser.newContext({ viewport: { width: size.width, height: size.height }, isMobile: size.mobile, hasTouch: size.mobile, deviceScaleFactor: 1 });
  await ctx.route(/pstatic|navercorp|naver\.net|vworld|openstreetmap|tile/i, (r) => r.abort());
  const page = await ctx.newPage();
  try {
    await page.goto(BASE + encodeURI('/rent/seoul/mapo-gu/망원동/'), { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(2200);
    await page.evaluate(([la, ln]) => { window.kkMap?.setView([la, ln], 17, { animate: false }); }, SPOT);
    await page.waitForTimeout(1600);
    await tapPin(page, '.mv-bpin-wrap');
    await page.waitForTimeout(1800);
    // 폰은 핀을 누르면 작은 카드가 먼저 나온다(2026-12-03) → 카드의 첫 버튼(이력 보기·건물)으로 연다
    if (size.mobile) { await page.evaluate(() => { const b = [...document.querySelectorAll('[data-pc-act]')].find((x) => x.offsetParent !== null); b?.click(); }); await page.waitForTimeout(1800); }
    if (!(await page.evaluate(() => document.documentElement.classList.contains('bld-on')))) { add(size.name, seq, '건물 상세 안 열림', ''); return; }
    await page.evaluate(() => { window.kkMap.panBy([160, 90], { animate: false }); });
    await page.waitForTimeout(800);
    const before = await page.evaluate(() => { const c = window.kkMap.getCenter(); return [c.lat, c.lng, window.kkMap.getZoom()]; });
    for (const k of ['j', 'w']) {
      // PC는 위 전세·월세 칩, 폰은 전체 화면 상세라 상세 안의 전세·월세 버튼
      let chip = page.locator(`[data-rm-k="${k}"]`).filter({ visible: true }).first();
      // 칩이 '고르는 알약'으로 접혀 있으면(설계도 3-4) 알약을 열어 메뉴에서 고른다
      const folded = !(await chip.count()) && await page.locator(`[data-pick]:has(> [data-rm-k="${k}"]) > .kk-pick`).filter({ visible: true }).count();
      if (folded) await pickClick(page, `[data-pick] > [data-rm-k="${k}"]`, undefined, 4000);
      else {
        if (!(await chip.count())) chip = page.locator('.bld-hist .v-seg button').filter({ hasText: k === 'j' ? '전세' : '월세' }).filter({ visible: true }).first();
        if (!(await chip.count())) { add(size.name, seq, '전세·월세 버튼 안 보임', k); break; }
        await chip.click({ timeout: 4000 });
      }
      await page.waitForTimeout(1500);
      const after = await page.evaluate(() => { const c = window.kkMap.getCenter(); return [c.lat, c.lng, window.kkMap.getZoom()]; });
      if (Math.abs(after[0] - before[0]) > 1e-4 || Math.abs(after[1] - before[1]) > 1e-4 || after[2] !== before[2]) add(size.name, seq, '지도 자리가 바뀜', `${k}: ${before.map((x) => +x.toFixed(5))} → ${after.map((x) => +x.toFixed(5))}`);
      if (!(await page.evaluate(() => document.documentElement.classList.contains('bld-on')))) add(size.name, seq, '건물 상세가 닫힘', k);
    }
  } catch (e) { add(size.name, seq, '점검 실패', String(e).slice(0, 160)); }
  finally { await ctx.close(); }
}

const browser = await chromium.launch();
for (const size of SIZES) {
  console.log(`\n■ ${size.name}`);
  await kindSwap(browser, size);
  for (const from of MENUS) for (const to of MENUS) {
    if (from === to) continue;
    if (to.href === '/kok/') continue; // 메뉴에 '동네 찾기' 칸이 없다(2026-12-07 A안: 동네 화면 탭 [둘러보기 | 조건으로 찾기]로 들어감). 동네 찾기에서 다른 메뉴로 가는 쪽은 그대로 본다
    for (const wait of [false, true]) await one(browser, size, from, to, wait);
  }
}
await browser.close();
mkdirSync(new URL('./out/', import.meta.url), { recursive: true });
writeFileSync(new URL('./out/cross.json', import.meta.url), JSON.stringify({ at: new Date().toISOString(), base: BASE, runs, issues }, null, 1));
console.log(`\n교차 점검 ${runs}번 · 문제 ${issues.length}개`);
process.exit(issues.length ? 1 : 0);
