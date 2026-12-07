// 화면 그림 찍기(2026-12-07 자동화 5). 주요 화면(scripts/lib/shots.ts)을 폭 375·390·1024·1280·1440으로 찍는다.
// 흔들림 없게: 바탕 지도 그림은 모두 같은 회색 조각(가짜 바탕 지도), 네이버 지도·바깥 요청·/api는 막음, 움직임 줄이기 켬, 글자 깜빡이 커서 숨김.
// 쓰는 법: BASE=http://localhost:4321 OUT=shots/head NODE_PATH=$(npm root -g) node scripts/e2e/shots.mjs
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { SHOT_PAGES, SHOT_WIDTHS, viewportOf, shotName } from '../lib/shots.ts';

const { chromium } = await import('playwright').catch(() => createRequire(import.meta.url)(createRequire(import.meta.url).resolve('playwright', { paths: (process.env.NODE_PATH ?? '').split(':') })));
const BASE = (process.env.BASE ?? 'http://localhost:4321').replace(/\/$/, '');
const OUT = process.env.OUT ?? 'shots/head';
mkdirSync(OUT, { recursive: true });
const origin = new URL(BASE).origin;
// 256×256 옅은 회색 조각(가짜 바탕 지도)
const TILE = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAQAAAAEACAYAAABccqhmAAACvElEQVR4Ae3BAQ3AIAADsH3+lT54ACFr+/3n3ACTGmBWA8xqgFkNMKsBZjXArAaY1QCzGmBWA8xqgFkNMKsBZjXArAaY1QCzGmBWA8xqgFkNMKsBZjXArAaY1QCzGmBWA8xqgFkNMKsBZjXArAaY1QCzGmBWA8xqgFkNMKsBZjXArAaY1QCzGmBWA8xqgFkNMKsBZjXArAaY1QCzGmBWA8xqgFkNMKsBZjXArAaY1QCzGmBWA8xqgFkNMKsBZjXArAaY1QCzGmBWA8xqgFkNMKsBZjXArAaY1QCzGmBWA8xqgFkNMKsBZjXArAaY1QCzGmBWA8xqgFkNMKsBZjXArAaY1QCzGmBWA8xqgFkNMKsBZjXArAaY1QCzGmBWA8xqgFkNMKsBZjXArAaY1QCzGmBWA8xqgFkNMKsBZjXArAaY1QCzGmBWA8xqgFkNMKsBZjXArAaY1QCzGmBWA8xqgFkNMKsBZjXArAaY1QCzGmBWA8xqgFkNMKsBZjXArAaY1QCzGmBWA8xqgFkNMKsBZjXArAaY1QCzGmBWA8xqgFkNMKsBZjXArAaY1QCzGmBWA8xqgFkNMKsBZjXArAaY1QCzGmBWA8xqgFkNMKsBZjXArAaY1QCzGmBWA8xqgFkNMKsBZjXArAaY1QCzGmBWA8xqgFkNMKsBZjXArAaY1QCzGmBWA8xqgFkNMKsBZjXArAaY1QCzGmBWA8xqgFkNMKsBZjXArAaY1QCzGmBWA8xqgFkNMKsBZjXArAaY1QCzGmBWA8xqgFkNMKsBZjXArAaY1QCzGmBWA8xqgFkNMKsBZjXArAaY1QCzGmBWA8xqgFkNMKsBZjXArAaY1QCzGmBWA8xqgFkNMKsBZjXArAaY1QCzGmBWA8xqgFkNMKsBZjXArAaY1QCzGmBWA8xqgFkNMKsBZjXArAaY9QDWQQXBLHNF+wAAAABJRU5ErkJggg==', 'base64');
const CSS = '*,*::before,*::after{caret-color:transparent!important;animation-duration:0s!important;animation-delay:0s!important;transition-duration:0s!important;transition-delay:0s!important}astro-dev-toolbar{display:none!important}';

const b = await chromium.launch();
let n = 0, bad = 0;
for (const w of SHOT_WIDTHS) {
  const vp = viewportOf(w);
  const ctx = await b.newContext({ viewport: { width: vp.width, height: vp.height }, isMobile: vp.mobile, hasTouch: vp.mobile, deviceScaleFactor: 1, reducedMotion: 'reduce', locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  await ctx.route('**/*', (route) => {
    const req = route.request(); const u = new URL(req.url());
    if (u.origin === origin) return u.pathname.startsWith('/api/') ? route.fulfill({ status: 503, body: '' }) : route.continue();
    if (req.resourceType() === 'image') return route.fulfill({ status: 200, contentType: 'image/png', body: TILE });
    return route.abort();
  });
  await ctx.addInitScript((css) => { const f = () => { const s = document.createElement('style'); s.textContent = css; (document.head || document.documentElement).appendChild(s); }; if (document.documentElement) f(); else document.addEventListener('readystatechange', f, { once: true }); }, CSS);
  for (const path of SHOT_PAGES) {
    const p = await ctx.newPage();
    try {
      await p.goto(BASE + encodeURI(path), { waitUntil: 'load', timeout: 45_000 });
      await p.waitForFunction(() => !document.querySelector('.map-canvas') || !!window.kkMap, null, { timeout: 20_000 }).catch(() => {});
      await p.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {});
      await p.waitForTimeout(2500);
      await p.screenshot({ path: `${OUT}/${shotName(path, w)}` });
      n++;
    } catch (e) { bad++; console.log(`✗ ${path} ${w}: ${String(e).slice(0, 120)}`); }
    await p.close();
  }
  await ctx.close();
}
await b.close();
console.log(`${BASE} → ${OUT}: ${n}장${bad ? `, 못 찍음 ${bad}` : ''}`);
