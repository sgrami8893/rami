// 배경지도 점검(2026-12-02): 첫 화면을 브이월드(?base=vworld)와 네이버 지도(기본, 키 있을 때)로 같은 자리에서 찍어 나란히 붙인다.
// 준비: .env에 PUBLIC_NAVER_MAP_KEY=(NCP 콘솔 Application의 Client ID). NCP Web 서비스 URL에 http://localhost:4321 등록.
// 쓰는 법: npm run dev(다른 창) → node scripts/e2e/naver-sian.mjs   결과: scripts/e2e/out/naver/*.png (PC-비교·폰-비교)
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync } from 'node:fs';
const { chromium } = await import('playwright').catch(() => createRequire(import.meta.url)(createRequire(import.meta.url).resolve('playwright', { paths: (process.env.NODE_PATH ?? '').split(':') })));
const BASE = process.env.BASE ?? 'http://localhost:4321';
const OUT = 'scripts/e2e/out/naver';
mkdirSync(OUT, { recursive: true });
const SPOTS = [{ name: '수도권', ll: null, z: null }, { name: '마포', ll: [37.556, 126.915], z: 14 }, { name: '망원-확대', ll: [37.5565, 126.905], z: 17 }];
const SIZES = [{ name: 'PC', viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 }, { name: '폰', viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }];
const browser = await chromium.launch();
const shots = [];
for (const size of SIZES) {
  const ctx = await browser.newContext({ viewport: size.viewport, deviceScaleFactor: size.deviceScaleFactor, isMobile: size.isMobile, hasTouch: size.hasTouch, locale: 'ko-KR' });
  for (const base of ['vworld', 'naver']) {
    const page = await ctx.newPage();
    await page.goto(`${BASE}/${base === 'naver' ? '' : '?base=vworld'}`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => (window).kkMap, null, { timeout: 15000 });
    for (const spot of SPOTS) {
      if (spot.ll) await page.evaluate(([ll, z]) => window.kkMap.setView(ll, z, { animate: false }), [spot.ll, spot.z]);
      await page.waitForTimeout(3500);
      const file = `${OUT}/${size.name}-${spot.name}-${base}.png`;
      await page.screenshot({ path: file });
      shots.push({ size: size.name, spot: spot.name, base, file });
      console.log('찍음', file);
    }
    await page.close();
  }
  await ctx.close();
}
// 나란히 붙이기: 왼쪽 지금(브이월드) · 오른쪽 네이버
const b64 = (f) => `data:image/png;base64,${readFileSync(f).toString('base64')}`;
for (const size of SIZES) for (const spot of SPOTS) {
  const pair = ['vworld', 'naver'].map((b) => shots.find((s) => s.size === size.name && s.spot === spot.name && s.base === b));
  const w = size.viewport.width, h = size.viewport.height;
  const page = await browser.newPage({ viewport: { width: w * 2 + 72, height: h + 80 }, deviceScaleFactor: 1 });
  await page.setContent(`<body style="margin:0;padding:20px 24px;background:#F4F6F5;font:600 18px/1.4 'Pretendard','Malgun Gothic',sans-serif;color:#333D4B;display:flex;gap:24px">
    ${pair.map((s, i) => `<figure style="margin:0"><figcaption style="margin-bottom:10px">${i ? '네이버 지도' : '지금 · 브이월드'}</figcaption><img src="${b64(s.file)}" style="width:${w}px;height:${h}px;display:block;border-radius:12px;box-shadow:0 1px 4px rgb(0 0 0/.12)"></figure>`).join('')}</body>`);
  const file = `${OUT}/${size.name}-${spot.name}-비교.png`;
  await page.screenshot({ path: file, fullPage: true });
  console.log('비교', file);
  await page.close();
}
await browser.close();
