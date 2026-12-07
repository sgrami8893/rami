// 배포 뒤 확인(스모크, 2026-12-07 자동화 6). 주요 화면(scripts/lib/smoke.ts SMOKE_PAGES)을 PC 1440·폰 390으로 열어
// 열리는지·글자가 있는지·지도와 핀이 뜨는지·바탕이 네이버인지·브라우저 오류가 나는지 본다.
// 쓰는 법: BASE=https://dongnekokkok.kr NODE_PATH=$(npm root -g) node scripts/e2e/smoke.mjs [--json out.json] [--md out.md]
//   집 PC(진짜 크롬): CHANNEL=chrome 을 붙이면 설치된 크롬으로 연다.
// 끝 코드: 0 = 깨진 곳 없음(살펴볼 것은 있을 수 있음), 1 = 깨진 곳 있음, 2 = 확인 도구가 끝까지 못 돎(사이트 탓 아님 → 되돌리지 않음)
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { SMOKE_PAGES, judge, smokeReport } from '../lib/smoke.ts';

const args = process.argv.slice(2);
const arg = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : ''; };
const BASE = (process.env.BASE ?? 'https://dongnekokkok.kr').replace(/\/$/, '');

try {
  const { chromium } = await import('playwright').catch(() => createRequire(import.meta.url)(createRequire(import.meta.url).resolve('playwright', { paths: (process.env.NODE_PATH ?? '').split(':') })));
  const browser = await chromium.launch(process.env.CHANNEL ? { channel: process.env.CHANNEL } : {});
  const results = [];
  for (const mob of [false, true]) {
    const device = mob ? '폰' : 'PC';
    const ctx = await browser.newContext({ viewport: mob ? { width: 390, height: 844 } : { width: 1440, height: 900 }, isMobile: mob, hasTouch: mob, locale: 'ko-KR' });
    for (const spec of SMOKE_PAGES) {
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(String(e?.message ?? e)));
      const t0 = Date.now();
      let status = 0;
      try {
        const res = await page.goto(BASE + encodeURI(spec.path), { waitUntil: 'load', timeout: 45_000 });
        status = res?.status() ?? 0;
      } catch { status = 0; }
      const r = { path: spec.path, device, status, textLen: 0, errors, ms: 0 };
      if (status === 200) {
        if (spec.map) {
          const made = await page.waitForFunction(() => !!window.kkMap, null, { timeout: 25_000 }).then(() => true, () => false);
          // 바탕 지도: 네이버가 붙거나(naver) 예비로 넘어갈(backup) 때까지(네이버는 12초 안에 안 되면 예비로 넘어감)
          if (made) await page.waitForFunction(() => /^(naver|backup)$/.test(document.querySelector('.map-canvas')?.dataset.base ?? ''), null, { timeout: 15_000 }).catch(() => {});
          await page.waitForTimeout(3000);
          r.map = await page.evaluate((made) => {
            // 핀·이름표(marker-pane)와 지도 위에 그린 선·면(overlay-pane의 경계·점). 크기 0인 Leaflet 감싸개도 있어 display로만 거른다
            const vis = (e) => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
            const marks = [...document.querySelectorAll('#map-pane .leaflet-marker-pane > *, #map-pane .leaflet-overlay-pane path')].filter(vis).length;
            return { made, base: document.querySelector('.map-canvas')?.dataset.base ?? '', marks };
          }, made);
        }
        r.textLen = await page.evaluate(() => (document.body?.innerText ?? '').replace(/\s+/g, '').length);
      }
      r.ms = Date.now() - t0;
      results.push(r);
      console.log(`${device} ${spec.path} ${status} 글자 ${r.textLen}${r.map ? ` 지도 ${r.map.made ? r.map.base || '?' : '없음'} 핀 ${r.map.marks}` : ''}${errors.length ? ` 오류 ${errors.length}` : ''} ${(r.ms / 1000).toFixed(1)}초`);
      await page.close();
    }
    await ctx.close();
  }
  await browser.close();
  const j = judge(results);
  const md = smokeReport({ site: BASE, ...j, checked: SMOKE_PAGES.length });
  console.log('\n' + md);
  if (arg('--json')) writeFileSync(arg('--json'), JSON.stringify({ site: BASE, at: new Date().toISOString(), results, ...j }, null, 1));
  if (arg('--md')) writeFileSync(arg('--md'), md);
  process.exit(j.breaks.length ? 1 : 0);
} catch (e) {
  console.error('확인 도구가 끝까지 못 돌았어요:', e);
  process.exit(2);
}
