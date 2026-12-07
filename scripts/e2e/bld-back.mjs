// 폰 건물 상세(전체 화면)·PC 판 건물 이력에서 '뒤로' 하면 열기 전 보던 지도 자리로 그대로 돌아오는지(2026-12-01 사용자 '돌아가면 보던 위치에서 다시 이상한 곳으로').
// 돌아온 뒤 2초 동안 지도 가운데·확대가 열기 전과 같아야 하고, 중간에 한 번도 다른 곳으로 움직이면 안 된다.
// 쓰는 법: npm run build && npm run preview(다른 창) → NODE_PATH=$(npm root -g) node scripts/e2e/bld-back.mjs  (BASE=주소 로 바꿀 수 있음)
import { createRequire } from 'node:module';
const { chromium } = await import('playwright').catch(() => createRequire(import.meta.url)(createRequire(import.meta.url).resolve('playwright', { paths: (process.env.NODE_PATH ?? '').split(':') })));

const BASE = process.env.BASE ?? 'http://localhost:4321';
const b = await chromium.launch();
// PC(판에 건물 이력)도 폰처럼 '뒤로'로 닫힘(2026-12-07 사용자 전체 점검 결정 5번, 설계도 3-10 #9). 다른 건물을 이어 열면 기록은 한 칸만
const bad = [];
for (const vp of [{ width: 390, height: 844, isMobile: true, hasTouch: true, tag: '폰' }, { width: 1280, height: 800, tag: 'PC' }]) {
  const ctx = await b.newContext({ viewport: { width: vp.width, height: vp.height }, isMobile: !!vp.isMobile, hasTouch: !!vp.hasTouch });
  const p = await ctx.newPage();
  await p.goto(`${BASE}/rent/seoul/mapo-gu/${encodeURIComponent('망원동')}/`, { waitUntil: 'networkidle' });
  await p.waitForTimeout(3000);
  const view = () => p.evaluate(() => { const m = window.kkMap; if (!m) return { lat: 0, lng: 0, z: -1 }; const c = m.getCenter(); return { lat: +c.lat.toFixed(5), lng: +c.lng.toFixed(5), z: m.getZoom() }; });
  await p.evaluate(() => { window.kkMap.setView([37.556, 126.905], 15, { animate: false }); });
  await p.waitForTimeout(1500);
  const before = await view();
  const path0 = await p.evaluate(() => location.pathname);
  const len0 = await p.evaluate(() => history.length);
  await p.evaluate(() => { document.querySelector('[role="tab"][aria-controls="tab-bld"]')?.click(); });
  await p.waitForTimeout(600);
  await p.evaluate(() => { document.querySelector('#tab-bld [data-bid] button')?.click(); });
  await p.waitForTimeout(1500);
  if (!(await p.evaluate(() => location.hash.startsWith('#bld=')))) { bad.push(`${vp.tag}: 건물 상세가 열리지 않았어요`); await ctx.close(); continue; }
  if (vp.tag === 'PC') {
    // 이력이 열린 채 다른 건물(목록 둘째 줄)을 열면 기록은 바꿔 끼운다
    await p.evaluate(() => { const r = [...document.querySelectorAll('#tab-bld [data-bid]')][1]; document.dispatchEvent(new CustomEvent('rent:bld-open', { detail: r?.getAttribute('data-bid') })); });
    await p.waitForTimeout(1200);
    const len = await p.evaluate(() => history.length);
    if (len - len0 !== 1) bad.push(`PC: 건물 둘을 이어 열었는데 기록이 ${len - len0}칸 쌓임(한 칸이어야)`);
  }
  await p.goBack();
  const seen = [];
  for (let i = 0; i < 16; i++) { await p.waitForTimeout(125); seen.push(await view()); }
  const st = await p.evaluate(() => ({ path: location.pathname, hash: location.hash, on: document.documentElement.classList.contains('bld-on') }));
  if (st.path !== path0) bad.push(`${vp.tag}: 뒤로 하니 화면을 떠남(${decodeURIComponent(st.path)})`);
  if (st.hash || st.on) bad.push(`${vp.tag}: 뒤로 했는데 건물 이력이 안 닫힘(${st.hash})`);
  const same = (v) => Math.abs(v.lat - before.lat) < 1e-4 && Math.abs(v.lng - before.lng) < 1e-4 && v.z === before.z;
  const moved = seen.filter((v) => !same(v));
  console.log(`${vp.tag} 열기 전`, JSON.stringify(before), '돌아온 뒤', JSON.stringify(seen.at(-1)));
  if (moved.length) bad.push(`${vp.tag}: 뒤로 한 뒤 지도가 다른 자리로 움직였어요 (${moved.length}/${seen.length}): ${JSON.stringify(moved[0])}`);
  await ctx.close();
}
await b.close();
if (bad.length) { console.error(bad.join('\n')); process.exit(1); }
console.log('통과: PC·폰 모두 뒤로 하면 건물 이력이 닫히고 보던 자리 그대로');
