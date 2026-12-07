// 위치가 기기 밖으로 나가는지 실제 브라우저로 확인(2026-12-04, docs/location-privacy.md).
// 가짜 위치(망원동 근처, 눈에 띄는 소수점)를 브라우저에 주고 '내 위치'를 누른 뒤 지켜본다:
//  ① 모든 요청 주소·본문에 좌표 숫자가 없는가 ② 우리 사이트로 가는 요청은 정적 자료(/geo/·/_astro/ 등)뿐이고 동 화면(HTML)을 받지 않는가
//  ③ 주소창이 그대로인가 ④ localStorage·sessionStorage·쿠키에 좌표가 없는가
// 지도 바탕(네이버·브이월드·OpenFreeMap)과 우리 지역 자료 파일은 그 지역 것을 받는다: 좌표가 아니라 '지도를 그 지역으로 끈 것'과 같은 요청이라 따로 적기만 한다.
// 쓰는 법: BASE=https://dev.dongnekokkok.pages.dev node scripts/e2e/geo-leak.mjs   (기본은 npm run preview 주소)
import { createRequire } from 'node:module';
const { chromium } = await import('playwright').catch(() => createRequire(import.meta.url)(createRequire(import.meta.url).resolve('playwright', { paths: (process.env.NODE_PATH ?? '').split(':') })));

const BASE = (process.env.BASE ?? 'http://localhost:4321').replace(/\/$/, '');
const ME = { latitude: 37.5561237, longitude: 126.9012345 }; // 찾기 쉬운 숫자
const NEEDLES = ['37.556', '126.901', '37.5561', '126.9012', '375561', '1269012'];
const PAGES = [
  { path: '/', size: 'pc' }, { path: '/', size: 'phone' },
  { path: '/parking/', size: 'pc' }, { path: '/pharmacy/', size: 'pc' },
  { path: '/rent/', size: 'pc' }, { path: '/rent/', size: 'phone' },
];
const SIZES = { pc: { viewport: { width: 1280, height: 800 } }, phone: { viewport: { width: 390, height: 800 }, isMobile: true, hasTouch: true } };
const STATIC = /^\/(geo|_astro|fonts?|icons?|img|images|favicon|search\.json|og|preload)/;
const bad = [];
const browser = await chromium.launch();
for (const { path, size } of PAGES) {
  const ctx = await browser.newContext({ ...SIZES[size], geolocation: ME, permissions: ['geolocation'], locale: 'ko-KR' });
  const page = await ctx.newPage();
  await page.goto(BASE + path, { waitUntil: 'networkidle' }).catch(() => {});
  // 사람이 먼저 지도를 한 번 끈 상태(따라가기가 켜진 상태)를 만든다
  const box = await page.locator('.leaflet-container').first().boundingBox().catch(() => null);
  if (box) { await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down(); await page.mouse.move(box.x + box.width / 2 + 30, box.y + box.height / 2 + 10, { steps: 4 }); await page.mouse.up(); await page.waitForTimeout(1500); }
  const startUrl = page.url();
  const seen = [];
  page.on('request', (r) => seen.push({ url: r.url(), type: r.resourceType(), body: r.postData() ?? '' }));
  const btn = page.locator('.mv-t-loc:visible, [data-near-btn]:visible').first();
  if (!(await btn.count())) { bad.push(`${size} ${path}: '내 위치' 버튼을 못 찾음`); await ctx.close(); continue; }
  await btn.click().catch((e) => bad.push(`${size} ${path}: 누르기 실패 ${String(e).slice(0, 80)}`));
  await page.waitForTimeout(6000);
  const own = new URL(BASE).host;
  const MENU = /^\/(rent\/|apply\/|my\/|kok\/)?$/;
  for (const r of seen) {
    const s = decodeURIComponent(r.url) + r.body;
    const hit = NEEDLES.find((n) => s.includes(n));
    if (hit) bad.push(`${size} ${path}: 요청에 좌표(${hit}) → ${r.url.slice(0, 140)}`);
    const u = new URL(r.url);
    // 메뉴 4칸 첫 화면 미리 받기(#452, soft-nav warm)는 위치와 무관한 고정 주소라 괜찮다. 위치로 고른 동·지역 화면을 받는지만 본다
    if (u.host === own && !STATIC.test(u.pathname) && !MENU.test(u.pathname) && r.type !== 'image' && r.type !== 'font' && r.type !== 'stylesheet') bad.push(`${size} ${path}: 우리 서버에 화면·API 요청 ${r.type} ${u.pathname}`);
  }
  if (page.url() !== startUrl) bad.push(`${size} ${path}: 주소창이 바뀜 ${startUrl} → ${page.url()}`);
  const store = await page.evaluate(() => JSON.stringify({ l: { ...localStorage }, s: { ...sessionStorage }, c: document.cookie }));
  const sh = NEEDLES.find((n) => store.includes(n));
  if (sh) bad.push(`${size} ${path}: 기기 저장소에 좌표(${sh})`);
  const tiles = [...new Set(seen.map((r) => new URL(r.url).host).filter((h) => h !== own))];
  console.log(`${size.padEnd(5)} ${path.padEnd(11)} 요청 ${String(seen.length).padStart(3)}개 · 바깥 호스트(지도 바탕 등): ${tiles.join(', ') || '없음'}`);
  await ctx.close();
}
await browser.close();
if (bad.length) { console.log(`\n문제 ${bad.length}건`); for (const b of bad) console.log(' - ' + b); process.exit(1); }
console.log('\n좌표가 기기 밖으로 나간 곳 없음');
