// 지도 핀 체계 시안 캡처(2026-12-03). 실제 사이트(dongnekokkok.kr, 네이버 지도 바탕) 위에 sian.css·sian.js를 덮어 '지금 / A / B / C'를 같은 자리에서 찍고 나란히 붙인다.
// 배포와 무관: 사이트는 그대로, 이 브라우저 안에서만 모양을 바꿔 찍는다.
// 쓰는 법: node scripts/e2e/pin-sian/shoot.mjs [출력 폴더]   (Windows에선 Edge를 씀: PW_CHANNEL=msedge 기본)
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const req = createRequire(import.meta.url);
let pw;
try { pw = await import('playwright'); } catch { pw = req(req.resolve('playwright', { paths: [process.cwd(), ...(process.env.NODE_PATH ?? '').split(/[;:]/).filter(Boolean)] })); }
const { chromium } = pw;
const HERE = dirname(fileURLToPath(import.meta.url));
const CSS = readFileSync(join(HERE, 'sian.css'), 'utf8');
const JS = readFileSync(join(HERE, 'sian.js'), 'utf8');
const OUT = process.argv[2] ?? 'pin-sian-out';
const BASE = process.env.BASE ?? 'https://dongnekokkok.kr';
const CHANNEL = process.env.PW_CHANNEL ?? (process.platform === 'win32' ? 'msedge' : undefined);
mkdirSync(OUT, { recursive: true });

const VARS = ['now', 'A', 'B', 'C'];
const NAMES = { now: '지금', A: 'A안 흰 카드 · 고른 것만 유칼립투스 (추천)', B: 'B안 유칼립투스 카드 정돈', C: 'C안 점 + 글자(상자 없이)' };
const SPOTS = [
  { k: '1-전월세-시군구', path: '/rent/seoul/', ll: [37.552, 126.985], z: 12 },
  { k: '2-전월세-건물-빌라', path: '/rent/seoul/', ll: [37.5565, 126.906], z: 17, type: 'v' },
  { k: '3-전월세-건물-고름', path: '/rent/seoul/', ll: [37.5565, 126.906], z: 17, type: 'v', pick: true },
  { k: '4-첫화면-동', path: '/', ll: [37.556, 126.955], z: 14 },
  { k: '5-약국', path: '/pharmacy/', ll: [37.5565, 126.906], z: 17 },
];
const SIZES = [
  { k: 'PC', opt: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 } },
  { k: '폰', opt: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, skip: ['3-전월세-건물-고름'] },
];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch(CHANNEL ? { channel: CHANNEL } : {});
const shots = {};
for (const size of SIZES) {
  const ctx = await browser.newContext({ ...size.opt, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  for (const spot of SPOTS) {
    if (size.skip?.includes(spot.k)) continue;
    const page = await ctx.newPage();
    await page.goto(BASE + spot.path, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.kkMap, null, { timeout: 20000 });
    if (spot.type) { await page.click(`[data-rm-t="${spot.type}"] >> visible=true`).catch(() => {}); await wait(800); }
    await page.evaluate(([ll, z]) => window.kkMap.setView(ll, z, { animate: false }), [spot.ll, spot.z]);
    await wait(4500);
    if (spot.pick) {
      // 화면 가운데에서 가장 가까운 건물 핀을 고름
      await page.evaluate(() => {
        const c = document.querySelector('.leaflet-container').getBoundingClientRect();
        const cx = c.left + c.width / 2, cy = c.top + c.height / 2;
        const pins = [...document.querySelectorAll('.leaflet-marker-pane > .mv-bpin-wrap')];
        pins.sort((a, b) => { const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect(); return Math.hypot(ra.x - cx, ra.y - cy) - Math.hypot(rb.x - cx, rb.y - cy); });
        pins[0]?.click();
      });
      await wait(2500);
    }
    await page.addStyleTag({ content: CSS });
    await page.addScriptTag({ content: JS });
    for (const v of VARS) {
      await page.evaluate((v) => { if (v === 'now') delete document.documentElement.dataset.pin; else document.documentElement.dataset.pin = v; }, v);
      await page.evaluate((v) => { document.querySelectorAll('.kp-dot').forEach((e) => e.classList.remove('kp-dot')); document.querySelectorAll('.kp-hide').forEach((e) => e.classList.remove('kp-hide')); if (v !== 'now') window.kpDeclutter?.(); }, v);
      await page.mouse.move(2, 2);
      await wait(500);
      const file = join(OUT, `${size.k}-${spot.k}-${v}.png`);
      await page.screenshot({ path: file });
      (shots[`${size.k}|${spot.k}`] ??= {})[v] = file;
      console.log('찍음', file);
    }
    await page.close();
  }
  await ctx.close();
}
// 나란히 붙이기: PC는 2×2, 폰은 한 줄 4장
const b64 = (f) => `data:image/png;base64,${readFileSync(f).toString('base64')}`;
for (const [key, set] of Object.entries(shots)) {
  const [sz, spot] = key.split('|');
  const pc = sz === 'PC';
  const w = pc ? 1440 : 390, h = pc ? 900 : 844, cols = pc ? 2 : 4, sc = pc ? 0.5 : 1;
  const page = await browser.newPage({ viewport: { width: Math.round(cols * w * sc + (cols + 1) * 28), height: 400 }, deviceScaleFactor: 2 });
  await page.setContent(`<body style="margin:0;padding:24px 28px 28px;background:#F4F6F5;font:600 17px/1.4 'Pretendard','Malgun Gothic',sans-serif;color:#191F28">
    <div style="display:grid;grid-template-columns:repeat(${cols},${w * sc}px);gap:24px 28px">
    ${VARS.map((v) => `<figure style="margin:0"><figcaption style="margin:0 0 8px;${v === 'A' ? 'color:#24493F' : ''}">${NAMES[v]}</figcaption><img src="${b64(set[v])}" style="width:${w * sc}px;height:${h * sc}px;display:block;border-radius:12px;box-shadow:0 0 0 1px rgb(0 0 0/.06),0 2px 8px rgb(0 0 0/.08)${v === 'A' ? ';outline:3px solid #3B7366;outline-offset:3px' : ''}"></figure>`).join('')}
    </div></body>`);
  const file = join(OUT, `비교-${sz}-${spot}.png`);
  await page.screenshot({ path: file, fullPage: true });
  console.log('비교', file);
  await page.close();
}
await browser.close();
