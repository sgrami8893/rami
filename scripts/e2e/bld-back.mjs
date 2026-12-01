// 폰 건물 상세(전체 화면)에서 '뒤로' 하면 열기 전 보던 지도 자리로 그대로 돌아오는지(2026-12-01 사용자 '돌아가면 보던 위치에서 다시 이상한 곳으로').
// 돌아온 뒤 2초 동안 지도 가운데·확대가 열기 전과 같아야 하고, 중간에 한 번도 다른 곳으로 움직이면 안 된다.
// 쓰는 법: npm run build && npm run preview(다른 창) → NODE_PATH=$(npm root -g) node scripts/e2e/bld-back.mjs  (BASE=주소 로 바꿀 수 있음)
import { createRequire } from 'node:module';
const { chromium } = await import('playwright').catch(() => createRequire(import.meta.url)(createRequire(import.meta.url).resolve('playwright', { paths: (process.env.NODE_PATH ?? '').split(':') })));

const BASE = process.env.BASE ?? 'http://localhost:4321';
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
await p.goto(`${BASE}/rent/seoul/mapo-gu/${encodeURIComponent('망원동')}/`, { waitUntil: 'networkidle' });
await p.waitForTimeout(3000);
const view = () => p.evaluate(() => { const m = window.kkMap; const c = m.getCenter(); return { lat: +c.lat.toFixed(5), lng: +c.lng.toFixed(5), z: m.getZoom() }; });
await p.evaluate(() => { window.kkMap.setView([37.556, 126.905], 15, { animate: false }); });
await p.waitForTimeout(1500);
const before = await view();
await p.evaluate(() => { document.querySelector('[role="tab"][aria-controls="tab-bld"]')?.click(); });
await p.waitForTimeout(600);
await p.evaluate(() => { document.querySelector('#tab-bld [data-bid] button')?.click(); });
await p.waitForTimeout(1500);
if (!(await p.evaluate(() => location.hash.startsWith('#bld=')))) { console.error('건물 상세가 열리지 않았어요'); process.exit(1); }
await p.goBack();
const seen = [];
for (let i = 0; i < 16; i++) { await p.waitForTimeout(125); seen.push(await view()); }
await b.close();
const same = (v) => Math.abs(v.lat - before.lat) < 1e-4 && Math.abs(v.lng - before.lng) < 1e-4 && v.z === before.z;
const bad = seen.filter((v) => !same(v));
console.log('열기 전', JSON.stringify(before), '돌아온 뒤', JSON.stringify(seen.at(-1)));
if (bad.length) { console.error(`뒤로 한 뒤 지도가 다른 자리로 움직였어요 (${bad.length}/${seen.length}): ${JSON.stringify(bad[0])}`); process.exit(1); }
console.log('통과: 뒤로 하면 보던 자리 그대로');
