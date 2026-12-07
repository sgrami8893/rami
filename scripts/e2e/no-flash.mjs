// 화면을 옮겨도 지도는 그대로인지, 말풍선이 엉뚱한 자리에 남지 않는지(2026-12-07 사용자 "화면들 깜빡이는 게 너무 싫은데", "여기 위에 툴팁 뜰 때가 꽤 자주 있음").
// 1) 메뉴(PC 왼쪽 세로 메뉴·폰 아래 메뉴)와 칩 줄 링크로 지도 화면끼리 옮길 때 페이지를 통째로 다시 읽지 않고 지도(Leaflet)도 새로 만들지 않는다. 설계도 3-10 #13
// 2) 메뉴로 첫 화면에 돌아오면 이름표가 보인다(빈 지도 아님). 첫 화면 칩 줄이 다른 화면에 남지 않는다. 첫 화면·담은 곳 주소에 ?t= 가 붙지 않는다
// 3) 말풍선(ui/icon-tip.ts)은 붙을 요소가 사라졌거나 가려졌으면 뜨지 않고, 떠 있다가 요소가 사라지면 내려간다
// 쓰는 법: npm run build && npm run preview(다른 창) → NODE_PATH=$(npm root -g) node scripts/e2e/no-flash.mjs  (BASE=주소 로 바꿀 수 있음)
import { createRequire } from 'node:module';
const { chromium } = await import('playwright').catch(() => createRequire(import.meta.url)(createRequire(import.meta.url).resolve('playwright', { paths: (process.env.NODE_PATH ?? '').split(':') })));

const BASE = process.env.BASE ?? 'http://localhost:4321';
const WAIT = Number(process.env.WAIT ?? 3000);
const bad = [];
const b = await chromium.launch();
const hideDev = () => { const f = () => { const s = document.createElement('style'); s.textContent = 'astro-dev-toolbar{display:none!important}'; (document.head || document.documentElement).appendChild(s); }; if (document.documentElement) f(); else document.addEventListener('readystatechange', f, { once: true }); };

for (const mob of [false, true]) {
  const dev = mob ? '폰' : 'PC';
  const ctx = await b.newContext({ viewport: mob ? { width: 390, height: 844 } : { width: 1440, height: 900 }, isMobile: mob, hasTouch: mob });
  await ctx.addInitScript(hideDev);
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
  const nav = mob ? '.v-tab' : '.v-tools';
  await p.goto(`${BASE}/`, { waitUntil: 'load' }); await p.waitForFunction(() => !!window.kkMap, null, { timeout: 30000 }); await p.waitForTimeout(WAIT);
  const mark = () => p.evaluate(() => { window.__nf = 1; window.kkMap.__nf = 1; });
  const state = () => p.evaluate(() => ({ path: location.pathname, search: location.search, reload: !window.__nf, mapNew: !window.kkMap?.__nf, cur: document.querySelector('.v-tools a[aria-current], .v-tab a[aria-current]')?.getAttribute('href') ?? '',
    labels: document.querySelectorAll('#map-pane .ex-lbl').length, homeChips: [...document.querySelectorAll('#map-pane .ex-lay')].filter((e) => e.getBoundingClientRect().width > 0).length }));
  await mark();
  const hrefs = await p.evaluate((nav) => [...document.querySelectorAll(`${nav} a[href]`)].map((a) => a.getAttribute('href')), nav);
  // 메뉴 한 바퀴 + 첫 화면으로 되돌아오기를 섞는다
  const walk = [...hrefs.filter((h) => h !== '/'), '/', ...hrefs.filter((h) => h !== '/').reverse(), '/'];
  for (const h of walk) {
    await p.locator(`${nav} a[href="${h}"]`).first().click(); await p.waitForTimeout(WAIT);
    const s = await state(); const tag = `${dev} 메뉴 → ${h}`;
    if (s.path !== h) { bad.push(`${tag}: 주소가 ${s.path}`); continue; }
    if (s.reload) { bad.push(`${tag}: 페이지를 통째로 다시 읽음`); await mark(); continue; }
    if (s.mapNew) { bad.push(`${tag}: 지도를 새로 만듦`); await mark(); }
    if (s.cur !== h) bad.push(`${tag}: 메뉴 '지금' 표시가 ${s.cur || '없음'}`);
    if (h === '/' && !s.labels) bad.push(`${tag}: 첫 화면 지도에 이름표가 없음(빈 지도)`);
    if (h !== '/' && s.homeChips) bad.push(`${tag}: 첫 화면 칩 줄이 남아 있음`);
    if ((h === '/' || h === '/my/') && /[?&]t=/.test(s.search)) bad.push(`${tag}: 주소에 ${s.search} 가 붙음`);
  }
  // 칩 줄 링크(묶음 → 장소 층): 지도 그대로, 보던 자리 그대로
  const chip = p.locator('#map-pane .ex-lay a[href]:visible').first();
  if (await chip.count()) {
    const before = await p.evaluate(() => { const c = window.kkMap.getCenter(); return { lat: c.lat, lng: c.lng, z: window.kkMap.getZoom() }; });
    const to = await chip.getAttribute('href'); await chip.click(); await p.waitForTimeout(WAIT);
    const s = await state(); const after = await p.evaluate(() => { const c = window.kkMap.getCenter(); return { lat: c.lat, lng: c.lng, z: window.kkMap.getZoom() }; });
    if (s.reload) bad.push(`${dev} 칩 → ${to}: 페이지를 통째로 다시 읽음`);
    else if (s.mapNew) bad.push(`${dev} 칩 → ${to}: 지도를 새로 만듦`);
    else if (Math.abs(after.lat - before.lat) > 0.02 || Math.abs(after.lng - before.lng) > 0.02 || Math.abs(after.z - before.z) > 1) bad.push(`${dev} 칩 → ${to}: 보던 자리가 바뀜(줌 ${before.z} → ${after.z})`);
  } else bad.push(`${dev}: 첫 화면 칩 줄에 링크 칩이 없음(검사 못 함)`);
  for (const e of new Set(errs)) bad.push(`${dev} 오류: ${e}`);

  // 말풍선(PC 마우스)
  if (!mob) {
    await p.goto(`${BASE}/`, { waitUntil: 'load' }); await p.waitForFunction(() => document.querySelectorAll('#map-pane .ex-lbl').length > 0, null, { timeout: 30000 }); await p.waitForTimeout(1000);
    const tipOn = () => p.evaluate(() => { const t = document.querySelector('.kk-itip.is-on'); if (!t) return null; const r = t.getBoundingClientRect(); return { text: t.textContent, x: Math.round(r.left), y: Math.round(r.top) }; });
    // (가) 마우스를 올린 직후 이름표가 사라짐(지도를 움직이면 새로 그려짐)
    await p.evaluate(() => { const el = [...document.querySelectorAll('#map-pane [aria-label*="눌러서"]')].find((e) => (e.querySelector('.ex-lbl')?.getBoundingClientRect().width ?? 0) > 0); if (!el) throw new Error('이름표 없음'); el.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' })); el.remove(); });
    await p.waitForTimeout(400);
    let t = await tipOn(); if (t) bad.push(`말풍선: 사라진 이름표의 말풍선이 (${t.x},${t.y})에 뜸 — ${t.text}`);
    // (나) 떠 있는 동안 버튼이 사라짐
    await p.mouse.move(5, 5);
    const made = await p.evaluate(() => { const el = [...document.querySelectorAll('button[aria-label], a[aria-label]')].find((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.top > 60 && !e.textContent.trim(); }); if (!el) return false; el.dataset.nf = '1'; el.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' })); return true; });
    if (!made) bad.push('말풍선: 아이콘만 있는 버튼을 못 찾음(검사 못 함)');
    else {
      await p.waitForTimeout(300); t = await tipOn(); if (!t) bad.push('말풍선: 아이콘 버튼에 올려도 안 뜸');
      await p.evaluate(() => { document.querySelector('[data-nf]').style.display = 'none'; }); await p.waitForTimeout(600);
      t = await tipOn(); if (t) bad.push(`말풍선: 버튼이 사라졌는데 (${t.x},${t.y})에 남음 — ${t.text}`);
    }
  }
  // 핀 붙들기(PC): 칩 줄로 다른 층(약국)에 갈 때 핀이 하나도 안 보이는 순간이 0.2초를 넘지 않는다(map/base.ts holdPins)
  if (!mob) {
    await p.goto(`${BASE}/`, { waitUntil: 'load' }); await p.waitForFunction(() => !!window.kkMap, null, { timeout: 30000 }); await p.waitForTimeout(WAIT);
    const link = p.locator('#map-pane .kd-mseg a[data-tool="pharmacy"]').first();
    if (!(await link.count())) bad.push('핀 붙들기: 첫 화면 칩 줄에 약국(아플 때) 링크가 없음(검사 못 함)');
    else {
      await p.evaluate(() => { const S = window.__pg = { gap: 0, last: performance.now(), on: true, n0: 0 };
        const seen = () => { let n = 0; for (const q of ['.leaflet-marker-pane', '.kk-ghost']) { const pn = document.querySelector('#map-pane ' + q); if (!pn || +getComputedStyle(pn).opacity < 0.3) continue; for (const el of pn.children) if ((el.firstElementChild ?? el).getBoundingClientRect().width) n++; } return n; };
        S.n0 = seen(); const tick = () => { if (!S.on) return; const now = performance.now(); if (!seen()) S.gap += now - S.last; S.last = now; requestAnimationFrame(tick); }; requestAnimationFrame(tick); });
      await link.click(); await p.waitForTimeout(WAIT);
      const g = await p.evaluate(() => { const S = window.__pg; S.on = false; return S ? { gap: Math.round(S.gap), n0: S.n0 } : null; }).catch(() => null);
      if (!g) bad.push('핀 붙들기: 칩으로 옮기다 페이지를 통째로 다시 읽음');
      else if (g.n0 && g.gap > 200) bad.push(`핀 붙들기: 첫 화면 → 약국에서 핀이 ${g.gap}ms 동안 하나도 안 보임`);
    }
  }
  await ctx.close();
}
await b.close();
if (bad.length) { console.log(`어긋난 곳 ${bad.length}개`); for (const x of bad) console.log(' -', x); process.exit(1); }
console.log('화면 옮기기·말풍선: 문제 없음');
