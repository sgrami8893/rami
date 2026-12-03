// 핀 움직임 시안 영상(2026-12-03, 병합 전 삭제): 지도 열기·확대 단계 바뀜 → 핀 톡, 건물 핀 누름 → 통, 약국 켜기·화장실로 바꾸기 → 스르륵·톡, 끌기 → 움직임 없음, 비교 화면 점선.
// 쓰는 법: npm run dev(다른 창) → node scripts/e2e/motion-sian.mjs   결과: scripts/e2e/out/motion/*.webm
// 집 PC: CHANNEL=msedge 로 설치된 Edge를 쓴다(따로 브라우저 받지 않음)
import { createRequire } from 'node:module';
import { mkdirSync, readdirSync, renameSync } from 'node:fs';
const { chromium } = await import('playwright').catch(() => createRequire(import.meta.url)(createRequire(import.meta.url).resolve('playwright', { paths: (process.env.NODE_PATH ?? '').split(':') })));
const BASE = process.env.BASE ?? 'http://localhost:4321';
const OUT = 'scripts/e2e/out/motion';
mkdirSync(OUT, { recursive: true });
const SIZES = [{ name: 'PC', viewport: { width: 1280, height: 800 } }, { name: '폰', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }];
const browser = await chromium.launch(process.env.CHANNEL ? { channel: process.env.CHANNEL } : {});
const wait = (p, ms) => p.waitForTimeout(ms);
const tapEl = async (p, sel) => { const el = p.locator(sel).first(); if (!(await el.count())) { console.log('없음', sel); return false; } const b = await el.boundingBox(); if (!b) return false; await p.mouse.click(b.x + Math.min(b.width / 2, 30), b.y + b.height / 2); return true; };
const ready = (p) => p.waitForFunction(() => window.kkMap, null, { timeout: 20000 });
const view = (p, ll, z) => p.evaluate(([ll, z]) => { window.kkMap.setView(ll, z, { animate: false }); }, [ll, z]);
async function shoot(size, name, fn) {
  const dir = `${OUT}/tmp-${Date.now()}`;
  const ctx = await browser.newContext({ viewport: size.viewport, isMobile: size.isMobile, hasTouch: size.hasTouch, locale: 'ko-KR', recordVideo: { dir, size: size.viewport } });
  const p = await ctx.newPage();
  try { await fn(p, size); } catch (e) { console.log('실패', name, e.message); }
  await ctx.close();
  const f = readdirSync(dir)[0]; renameSync(`${dir}/${f}`, `${OUT}/${size.name}-${name}.webm`); console.log('찍음', `${OUT}/${size.name}-${name}.webm`);
}
const ONLY = process.env.ONLY ?? '';
for (const size of SIZES) {
  if (ONLY === 'cards') break;
  const phone = !!size.isMobile;
  // ① 전월세 지도: 동 단계로 → 건물 단계로 → 건물 핀 누름 → 끌기(움직임 없음)
  await shoot(size, '1-핀-나타남-누름', async (p) => {
    await p.goto(`${BASE}/rent/`, { waitUntil: 'networkidle' }); await ready(p); await wait(p, 2500);
    await view(p, [37.5565, 126.912], 14); await wait(p, 2200);
    await view(p, [37.5555, 126.906], 17); await p.waitForSelector('.mv-bpin-wrap .kk-lf', { timeout: 15000 }).catch(() => {}); await wait(p, 1500);
    await tapEl(p, '.mv-bpin-wrap .kk-lf'); await wait(p, 2200);
    if (phone) { await p.keyboard.press('Escape'); await wait(p, 600); }
    const c = size.viewport; await p.mouse.move(c.width / 2, c.height / 2); await p.mouse.down(); await p.mouse.move(c.width / 2 - 160, c.height / 2 - 60, { steps: 20 }); await p.mouse.up(); await wait(p, 1800);
  });
  // ② 생활 편의 레이어: 약국 켜기 → 약국 끄고 화장실 켜기
  await shoot(size, '2-레이어-바꾸기', async (p) => {
    await p.goto(`${BASE}/rent/`, { waitUntil: 'networkidle' }); await ready(p); await view(p, [37.5555, 126.906], 16); await wait(p, 2500);
    await tapEl(p, '[data-lo="pharmacy"]'); await wait(p, 2200);
    await tapEl(p, '[data-lo="pharmacy"]'); await wait(p, 300); await tapEl(p, '[data-lo="toilet"]'); await wait(p, 2200);
  });
  // ③ 비교 화면: '역까지' 줄 누름 → 점선이 그려지듯
  await shoot(size, '3-비교-점선', async (p) => {
    await p.goto(`${BASE}/kok/?d=11440123,11440121,11440120`, { waitUntil: 'networkidle' }); await ready(p); await wait(p, 2500);
    const rows = await p.locator('[data-row]').evaluateAll((xs) => xs.map((x) => x.getAttribute('data-row')));
    console.log('줄', [...new Set(rows)].join(','));
    for (const k of ['station', 'night', 'green']) { if (await tapEl(p, `button[data-row="${k}"], tr[data-row="${k}"]`)) await wait(p, 2200); if (phone) { await p.goBack(); await wait(p, 800); } }
  });
}
// 핀 카드 캡처(폰): 핀을 누르면 바로 넘어가지 않고 카드 먼저. scripts/e2e/out/motion/card-*.png
if (!ONLY || ONLY === 'cards') {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' });
  const p = await ctx.newPage();
  const shot = async (name, url, ll, z, sel, pre) => {
    await p.goto(`${BASE}${url}`, { waitUntil: 'networkidle' }); await ready(p); await view(p, ll, z);
    if (pre) await pre();
    await p.waitForSelector(sel, { timeout: 15000 }).catch(() => {}); await wait(p, 1500);
    const els = p.locator(sel); const n = await els.count(); let ok = false;
    for (let i = 0; i < n && !ok; i++) { const b = await els.nth(i).boundingBox(); if (b && b.width > 5 && b.y > 200 && b.y < 560 && b.x > 20 && b.x < 330) { await p.mouse.click(b.x + b.width / 2, b.y + b.height / 2); ok = true; } }
    await wait(p, 1800); await p.screenshot({ path: `${OUT}/card-${name}.png` }); console.log(ok ? '찍음' : '핀 못 찾음', name);
  };
  const M = [37.5555, 126.906];
  await shot('1-건물', '/rent/', M, 17, '.mv-bpin-wrap .kk-lf');
  await shot('2-주차장', '/parking/', M, 16, '.map-hit-tag .kk-pl');
  await shot('3-약국(지금도-카드)', '/pharmacy/', M, 16, '.map-hit-tag .kk-pl');
  await shot('4-건물-이력보기-누름', '/rent/', M, 17, '.mv-bpin-wrap .kk-lf');
  await tapEl(p, '[data-pc-act="hist"]'); await wait(p, 2500); await p.screenshot({ path: `${OUT}/card-5-이력보기-누른뒤.png` });
  await ctx.close();
}
await browser.close();
