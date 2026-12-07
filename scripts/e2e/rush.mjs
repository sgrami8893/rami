// 급한 사람 검사(전체 점검표 A-12·A-11, 2026-12-07 토대 주간).
// 사람은 천천히 차례대로 누르지 않아요: 첫 화면이 다 뜨기 전에 메뉴를 연달아 누르고, 같은 길을 왕복하고, 뒤로·앞으로를 연타해요.
// 2026-12-07 집 PC 점검: 첫 화면 로딩 중 집값→임대·청약→담은 곳→동네를 0.15초 간격으로 누르면 왼쪽 판이 두 벌, 핀이 같은 자리에 3~4겹(늦게 끝난 옛 화면이 덧그림).
// 그래서 ① 자료를 일부러 늦춘 채 연타 ② 왕복 5번 ③ 뒤로·앞으로 연타 뒤에, 남은 것을 셉니다:
//    같은 자리 핀 겹침(핀 수 > 자리 수), 판(.home-slot) 두 벌, 보이는 칩 줄 2줄 이상, 첫 화면이 아닌데 첫 화면 이름표, 지도 두 개, 화면 오류
// ④ 프레임 재기(A-11 자동판): 다 뜬 뒤 메뉴를 옮길 때 핀이 다 사라진 시간(가장 긴 구간)이 0.4초를 넘으면 어긋남.
//    바탕 지도 그림은 막아 두고(네이버 키는 우리 주소에서만) 핀·이름표만 봐요. 실제 바탕 번쩍임은 집 PC 점검에서 봐요.
// 쓰는 법: npm run build && npx astro preview --port 4321(다른 창) → NODE_PATH=$(npm root -g) node scripts/e2e/rush.mjs  (BASE=주소, DELAY=자료 늦추기 ms)
import { createRequire } from 'node:module';
const { chromium } = await import('playwright').catch(() => createRequire(import.meta.url)(createRequire(import.meta.url).resolve('playwright', { paths: (process.env.NODE_PATH ?? '').split(':') })));

const BASE = process.env.BASE ?? 'http://localhost:4321';
const DELAY = Number(process.env.DELAY ?? 2500);
const GAP_MAX = Number(process.env.GAP_MAX ?? 400);
const bad = [];
const b = await chromium.launch();

const count = (p, home) => p.evaluate((home) => {
  const ms = [...document.querySelectorAll('#map-pane .leaflet-marker-pane > *')].filter((m) => getComputedStyle(m).display !== 'none' && Number(getComputedStyle(m).opacity) > 0.05);
  const spots = new Set(ms.map((m) => `${m.style.transform}|${m.className.split(' ')[0]}`));
  return {
    path: location.pathname, pins: ms.length, spots: spots.size,
    slots: document.querySelectorAll('#main .home-slot').length,
    rows: [...document.querySelectorAll('.kd-mseg, .v-lchips')].filter((e) => e.offsetParent).length,
    homeLbl: home ? 0 : document.querySelectorAll('#map-pane .ex-lbl').length,
    maps: document.querySelectorAll('#map-pane .leaflet-container, #map-pane .map-canvas.leaflet-container').length,
  };
}, home);

const judge = (tag, s, want) => {
  const out = [];
  if (s.path !== want) out.push(`주소가 ${s.path}(바란 곳 ${want})`);
  if (s.pins > s.spots * 1.15 + 2) out.push(`핀이 겹쳐 쌓임(핀 ${s.pins}개, 자리 ${s.spots}곳)`);
  if (s.slots > 1) out.push(`왼쪽 판이 ${s.slots}벌`);
  if (s.rows > 1) out.push(`칩 줄이 ${s.rows}줄 보임`);
  if (s.homeLbl) out.push(`첫 화면 이름표 ${s.homeLbl}개가 남음`);
  if (s.maps > 1) out.push(`지도가 ${s.maps}개`);
  for (const o of out) bad.push(`${tag}: ${o}`);
  console.log(`${out.length ? '✗' : '✓'} ${tag} — 핀 ${s.pins}/${s.spots}곳, 판 ${s.slots}, 칩 줄 ${s.rows}`);
};

for (const [dev, vp] of [['PC', { width: 1440, height: 900 }], ['폰', { width: 390, height: 844 }]]) {
  const mob = dev === '폰';
  const nav = mob ? '.v-tab' : '.v-tools';
  const open = async (slow) => {
    const c = await b.newContext({ viewport: vp, isMobile: mob, hasTouch: mob });
    const p = await c.newPage();
    if (process.env.CPU) { const s = await c.newCDPSession(p); await s.send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.CPU) }); } // 느린 기계 흉내(GitHub 검사 기계는 집 PC보다 느리다)
    p.on('pageerror', (e) => { if (/dynamically imported module|Failed to fetch/.test(e.message)) return; bad.push(`${dev}: 화면 오류 ${e.message.slice(0, 120)} @ ${(e.stack ?? '').split('\n')[1]?.trim().slice(0, 120) ?? ''}`); });
    await p.route(/naver|vworld|openstreetmap|pstatic/, (r) => r.abort());
    if (slow) await p.route(/\/(geo|data)\/.*\.json/, async (r) => { await new Promise((s) => setTimeout(s, DELAY)); await r.continue().catch(() => {}); });
    return { c, p };
  };
  const tap = (p, h) => p.locator(`${nav} a[href="${h}"]`).first().click({ timeout: 8000 });

  // ① 자료가 늦는 동안 메뉴 연타(첫 화면 → 집값 → 임대·청약 → 담은 곳 → 동네)
  {
    const { c, p } = await open(true);
    await p.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
    await p.waitForSelector(`${nav} a[href="/rent/"]`);
    await p.waitForTimeout(400);
    for (const h of ['/rent/', '/apply/', '/my/', '/']) { await tap(p, h).catch(() => bad.push(`${dev} 연타: ${h} 메뉴를 못 누름`)); await p.waitForTimeout(150); }
    await p.waitForTimeout(DELAY * 2 + 4000);
    judge(`${dev} 로딩 중 메뉴 연타`, await count(p, true), '/');
    await c.close();
  }
  // ② 같은 길 왕복 5번(첫 화면 ↔ 집값, 0.3초 간격) ③ 뒤로·앞으로 연타
  {
    const { c, p } = await open(false);
    await p.goto(`${BASE}/`); await p.waitForFunction(() => !!window.kkMap, null, { timeout: 30000 }); await p.waitForTimeout(2500);
    for (let i = 0; i < 5; i++) { await tap(p, '/rent/'); await p.waitForTimeout(300); await tap(p, '/'); await p.waitForTimeout(300); }
    await p.waitForTimeout(4000);
    judge(`${dev} 왕복 5번`, await count(p, true), '/');
    await tap(p, '/apply/'); await p.waitForTimeout(1500); await tap(p, '/rent/'); await p.waitForTimeout(1500);
    for (let i = 0; i < 3; i++) { await p.goBack().catch(() => {}); await p.waitForTimeout(120); await p.goForward().catch(() => {}); await p.waitForTimeout(120); }
    await p.waitForTimeout(4000);
    const s = await count(p, false); judge(`${dev} 뒤로·앞으로 연타`, s, s.path); // 어디에 서든 그 화면 것만 남아야
    // ④ 프레임 재기: 메뉴를 옮길 때 핀이 하나도 안 보인 가장 긴 구간
    for (const h of ['/', '/rent/', '/apply/', '/']) {
      await p.evaluate(() => {
        const w = window; w.__gap = { max: 0, zeroAt: -1, seen: false };
        // 사람 눈에 보이는 핀: 지금 핀 칸 + 넘어가는 동안 남겨 둔 옛 핀 그림 칸(kk-ghost). 칸 자체가 투명(붙드는 동안 0)이면 그 안 핀은 안 보인다
        const op = (e) => Number(getComputedStyle(e).opacity);
        const vis = () => [...document.querySelectorAll('#map-pane .leaflet-marker-pane, #map-pane .kk-ghost')].some((pn) => op(pn) > 0.05 && [...pn.children].some((m) => op(m) > 0.05 && op(m.firstElementChild ?? m) > 0.05));
        const t0 = performance.now();
        const f = (t) => { const g = w.__gap; const on = vis(); if (on) { if (g.zeroAt >= 0 && g.seen) g.max = Math.max(g.max, t - g.zeroAt); g.zeroAt = -1; g.seen = true; } else if (g.zeroAt < 0) g.zeroAt = t; if (t - t0 < 3500) requestAnimationFrame(f); };
        requestAnimationFrame(f);
      });
      await tap(p, h); await p.waitForTimeout(3800);
      const g = await p.evaluate(() => window.__gap);
      const tag = `${dev} → ${h} 핀 빈 시간`;
      if (g.max > GAP_MAX) bad.push(`${tag}: ${Math.round(g.max)}ms(기준 ${GAP_MAX}ms)`);
      console.log(`${g.max > GAP_MAX ? '✗' : '✓'} ${tag} ${Math.round(g.max)}ms`);
    }
    await c.close();
  }
}
await b.close();
if (bad.length) { console.error(`\n급한 사람 검사 어긋남 ${bad.length}건`); for (const m of [...new Set(bad)]) console.error(' - ' + m); process.exit(1); }
console.log('\n급한 사람 검사 통과');
