// 고르는 알약이 '진짜 누름'에도 열리나(2026-12-07 사용자 "아파트 매매는 안 눌려").
// 알약을 화면마다 다시 그리면 검사 도구의 순간 클릭은 통과해도, 사람처럼 눌렀다 0.25초 뒤 떼는 누름은 놓친다.
// 그래서 ① 가만히 둔 1초 동안 알약이 다시 그려지지 않는지 ② 꾹 눌렀다 떼면 메뉴가 열리고, 메뉴 칸도 꾹 눌러 고르면 값이 바뀌는지 본다.
// 쓰는 법: npm run build && npm run preview(다른 창) → NODE_PATH=$(npm root -g) node scripts/e2e/pick-press.mjs
import { createRequire } from 'node:module';
const { chromium } = await import('playwright').catch(() => createRequire(import.meta.url)(createRequire(import.meta.url).resolve('playwright', { paths: [process.env.NODE_PATH ?? ''] })));
const BASE = process.env.BASE ?? 'http://localhost:4321';
const PAGES = ['/rent/', '/rent/?s=1', '/pharmacy/', '/parking/', '/apply/', '/kok/seoul/mapo-gu/' + encodeURIComponent('망원동') + '/'];
const bad = [];
const b = await chromium.launch();
for (const [nm, vp] of [['PC', { width: 1440, height: 900 }], ['폰', { width: 390, height: 780 }]]) {
  const c = await b.newContext({ viewport: vp });
  for (const u of PAGES) {
    const p = await c.newPage();
    await p.route(/naver|vworld|openstreetmap|pstatic/, (r) => r.abort());
    await p.addInitScript(() => document.addEventListener('DOMContentLoaded', () => document.head.insertAdjacentHTML('beforeend', '<style>astro-dev-toolbar{display:none!important}</style>')));
    await p.goto(BASE + u, { waitUntil: 'load', timeout: 240000 }); await p.waitForTimeout(4000);
    const pick = p.locator('.kk-pick').filter({ visible: true }).first();
    const covered = (await pick.count()) ? await pick.evaluate((el) => { const r = el.getBoundingClientRect(); const t = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return !t || !el.contains(t); }) : true; // 폰에서 목록이 지도를 덮은 화면
    if (covered) { console.log(`· ${nm} ${u} — 보이는 알약 없음(목록이 먼저인 화면)`); await p.close(); continue; }
    const redraw = await pick.evaluate((el) => new Promise((res) => { let n = 0; const o = new MutationObserver((m) => { n += m.length; }); o.observe(el, { childList: true, subtree: true }); setTimeout(() => { o.disconnect(); res(n); }, 1000); }));
    const press = async (loc) => { const r = await loc.boundingBox(); await p.mouse.move(r.x + r.width / 2, r.y + r.height / 2); await p.mouse.down(); await p.waitForTimeout(250); await p.mouse.up(); await p.waitForTimeout(500); };
    const before = (await pick.innerText()).trim();
    await press(pick);
    const open = await p.locator('.kk-pickmenu:popover-open').count();
    let after = before;
    if (open) { await press(p.locator('.kk-pickmenu:popover-open button[aria-pressed="false"]').first()); await p.waitForTimeout(1500); after = (await p.locator('.kk-pick').filter({ visible: true }).first().innerText().catch(() => '')).trim(); }
    const why = [redraw ? `가만히 둔 1초 동안 알약을 ${redraw}번 다시 그림` : '', open ? '' : '꾹 눌렀다 떼도 메뉴가 안 열림', open && after === before ? `메뉴에서 골라도 값이 그대로(${before})` : ''].filter(Boolean);
    if (why.length) bad.push(`${nm} ${u}: ${why.join(', ')}`);
    console.log(`${why.length ? '✗' : '✓'} ${nm} ${decodeURI(u)} — ${before} → ${after}`);
    await p.close();
  }
  await c.close();
}
await b.close();
if (bad.length) { console.error('\n고르는 알약이 눌리지 않는 곳:\n' + bad.join('\n')); process.exit(1); }
console.log('\n고르는 알약이 사람 누름에도 잘 열려요.');
