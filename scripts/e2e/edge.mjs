// 화면 끝 잘림 검사(전체 점검표 A-13 보강, 2026-12-07 토대 주간 두 번째 바퀴).
// 사용자 폰 캡처(관양동 · 오가기 › 막차)에서 ① 칩 줄 끝 설명이 '›' 없이 화면 밖으로 잘리고 ② '관양동 가운데' 도장 핀이 왼쪽 밖으로 잘리고
// ③ 인덕원역 카드의 초록 머리 띠가 카드 폭보다 짧았다. 동 화면의 모든 묶음·층을 폰·PC로 차례로 눌러 보며 셉니다:
//   - 칩 줄이 화면 밖으로 나가는데 옆으로 밀 수도 없음(넘침 '›' 없음)
//   - 도장 핀(.rp)·둘러보기 핀(.tp)이 지도 칸 밖으로 반 넘게 나감(지도를 맞춰 놓은 직후라 처음부터 보여야 함)
//   - 둘러보기 핀 머리 띠(이름)가 카드 폭보다 4px 넘게 짧음
// 쓰는 법: npm run build && npx astro preview --port 4321 → NODE_PATH=$(npm root -g) node scripts/e2e/edge.mjs  (DONGS=경로,경로)
import { createRequire } from 'node:module';
const { chromium } = await import('playwright').catch(() => createRequire(import.meta.url)(createRequire(import.meta.url).resolve('playwright', { paths: (process.env.NODE_PATH ?? '').split(':') })));
const BASE = process.env.BASE ?? 'http://localhost:4321';
const DONGS = (process.env.DONGS ?? '/kok/gyeonggi/anyang-si/관양동/,/kok/seoul/mapo-gu/망원동/').split(',');
const bad = [];
const b = await chromium.launch();
const look = (p, tag) => p.evaluate((tag) => {
  const out = [], vw = innerWidth;
  for (const r of document.querySelectorAll('.map-pane .kd-mseg')) {
    if (!r.offsetParent) continue;
    const rb = r.getBoundingClientRect(), cs = getComputedStyle(r);
    const last = [...r.children].filter((e) => e.offsetParent && !e.classList.contains('kk-cmore')).pop();
    const lb = last?.getBoundingClientRect();
    if (lb && lb.right > vw + 1 && (cs.overflowX === 'visible' || rb.right > vw + 1)) out.push(`칩 줄이 화면 밖으로 ${Math.round(lb.right - vw)}px 나감(밀 수 없음): '${(last.textContent ?? '').trim().slice(0, 24)}'`);
    if (r.scrollWidth > r.clientWidth + 4 && cs.overflowX !== 'visible') { const m = r.querySelector(':scope > .kk-cmore'); const end = r.scrollLeft + r.clientWidth >= r.scrollWidth - 4; if (!end && (!m || m.hidden)) out.push('칩 줄이 넘치는데 \'›\'가 없음'); }
  }
  const mp = document.querySelector('#map-pane .leaflet-container')?.getBoundingClientRect();
  if (mp) for (const e of document.querySelectorAll('#map-pane .leaflet-marker-pane .rp, #map-pane .leaflet-marker-pane button.tp')) {
    const q = e.getBoundingClientRect(); if (!q.width || getComputedStyle(e).visibility === 'hidden') continue;
    const inW = Math.max(0, Math.min(q.right, mp.right) - Math.max(q.left, mp.left)), inH = Math.max(0, Math.min(q.bottom, mp.bottom) - Math.max(q.top, mp.top));
    if (inW * inH > 0 && inW * inH < q.width * q.height * 0.5) out.push(`핀이 지도 끝에 반 넘게 잘림: '${(e.textContent ?? '').trim().slice(0, 20)}'`);
    if (e.matches('button.tp')) { const h = e.querySelector('.tp-x b'); const hb = h?.getBoundingClientRect(); if (hb && hb.width && hb.height && q.width - hb.width > 4) out.push(`카드 머리 띠가 카드보다 ${Math.round(q.width - hb.width)}px 짧음: '${(h.textContent ?? '').trim()}'`); }
  }
  return [...new Set(out)].map((o) => `${tag}: ${o}`);
}, tag);
for (const [dev, vp] of [['폰', { width: 375, height: 667 }], ['PC', { width: 1280, height: 800 }]]) {
  const mob = dev !== 'PC';
  const c = await b.newContext({ viewport: vp, isMobile: mob, hasTouch: mob });
  await c.route(/map\.pstatic\.net|naver\.com|vworld|tile\.openstreetmap/, (r) => r.abort());
  const p = await c.newPage();
  p.on('pageerror', (e) => bad.push(`${dev}: 화면 오류 ${e.message.slice(0, 100)}`));
  for (const d of DONGS) {
    await p.goto(BASE + encodeURI(d)); await p.waitForTimeout(3000);
    const name = decodeURI(d).split('/').filter(Boolean).pop();
    const back = p.locator('.map-pane .kd-mseg .kd-gback').first();
    if (await back.count()) { await back.click(); await p.waitForTimeout(600); }
    const groups = await p.$$eval('.map-pane .kd-mseg > :is(button, a)', (es) => es.filter((e) => !e.classList.contains('kd-gback') && !e.classList.contains('kk-cmore') && e.tagName === 'BUTTON').map((e) => (e.textContent ?? '').trim()));
    for (const g of groups) {
      const gb = p.locator('.map-pane .kd-mseg > button').filter({ hasText: g }).first();
      if (!(await gb.count())) { const bk = p.locator('.map-pane .kd-mseg .kd-gback').first(); if (await bk.count()) { await bk.click(); await p.waitForTimeout(500); } }
      await p.locator('.map-pane .kd-mseg > button').filter({ hasText: g }).first().click({ timeout: 3000 }).catch(() => {});
      await p.waitForTimeout(1100);
      for (const o of await look(p, `${dev} ${name} ${g}`)) bad.push(o);
      console.log(`  ${dev} ${name} ${g}`);
      const lays = await p.$$eval('.map-pane .kd-mseg button[aria-pressed]:not(.kd-gback):not(.kk-pick)', (es) => es.filter((e) => e.getAttribute('aria-pressed') !== 'true').map((e) => (e.textContent ?? '').trim()).filter(Boolean));
      for (const l of lays.slice(0, 4)) {
        const lb = p.locator('.map-pane .kd-mseg button[aria-pressed]').filter({ hasText: l }).first();
        const ok = await lb.evaluate((e) => { e.click(); return true; }).catch(() => false); if (!ok) continue; // 접힌 알약 속 칩도 원래 칩을 누름(chip-pick)
        await p.waitForTimeout(1100);
        for (const o of await look(p, `${dev} ${name} ${g} › ${l}`)) bad.push(o);
      }
      const bk = p.locator('.map-pane .kd-mseg .kd-gback').first(); if (await bk.count()) { await bk.click().catch(() => {}); await p.waitForTimeout(500); }
    }
    // 폰: 넘치는 칩 줄을 손가락으로 밀면 실제로 밀리나(2026-12-07 사용자 "좌우 스크롤 안 됨", "손으로 끌기"). 터치 이벤트로 왼쪽으로 220px
    if (mob) {
      const at = await p.evaluate(() => { const r = [...document.querySelectorAll('.map-pane .kd-mseg')].find((e) => e.offsetParent && e.scrollWidth > e.clientWidth + 4); if (!r) return null; r.scrollLeft = 0; const q = r.getBoundingClientRect(); return { y: Math.round(q.top + q.height / 2), x: Math.round(Math.min(q.right - 30, innerWidth - 40)) }; });
      if (at) {
        const cdp = await c.newCDPSession(p);
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: at.x, y: at.y }] });
        for (let k = 1; k <= 10; k++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: at.x - 22 * k, y: at.y }] }); await p.waitForTimeout(16); }
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await p.waitForTimeout(500);
        const sl = await p.evaluate(() => [...document.querySelectorAll('.map-pane .kd-mseg')].find((e) => e.offsetParent && e.scrollWidth > e.clientWidth + 4)?.scrollLeft ?? 0);
        if (sl < 40) bad.push(`${dev} ${name}: 넘치는 칩 줄을 손가락으로 밀어도 안 밀림(${Math.round(sl)}px)`);
        await cdp.detach().catch(() => {});
      }
    }
    console.log(`… ${dev} ${name}: 묶음 ${groups.length}개 봄`);
  }
  await c.close();
}
await b.close();
const uniq = [...new Set(bad)];
if (uniq.length) { console.log(`화면 끝 잘림 ${uniq.length}건`); for (const x of uniq.slice(0, 60)) console.log(` - ${x}`); process.exit(1); }
console.log('통과: 칩 줄·도장 핀·둘러보기 핀이 화면 끝에서 잘리지 않아요');
