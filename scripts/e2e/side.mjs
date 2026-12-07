// 화면끼리 나란히(전체 점검표 B-11, 2026-12-07 토대 주간 세 번째 바퀴).
// 폰 집값만 맨 위 모양이 달랐고 카드 모양이 섞였는데, 화면을 하나씩만 봐서 못 봤다. 지도 화면 전부의 맨 위 줄(판 머리말·지도 위 칩 줄)을
// 같은 크기로 잘라 한 장(OUT/sheet-폭.png)에 모으고, 칩 높이·모서리·글자 크기·굵기·판 제목 크기를 표로 견줘 화면마다 다르면 셉니다.
// 누른 뒤 카드는 pin-look.mjs가 같은 식으로 봐요.
// 쓰는 법: npm run build && npx astro preview --port 4321 → NODE_PATH=$(npm root -g) node scripts/e2e/side.mjs
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync } from 'node:fs';
const { chromium } = await import('playwright').catch(() => createRequire(import.meta.url)(createRequire(import.meta.url).resolve('playwright', { paths: (process.env.NODE_PATH ?? '').split(':') })));
const BASE = process.env.BASE ?? 'http://localhost:4321';
const OUT = process.env.OUT ?? 'scripts/e2e/out/side';
mkdirSync(OUT, { recursive: true });
const SCREENS = [['첫 화면', '/'], ['동 화면', '/kok/seoul/mapo-gu/망원동/'], ['집값', '/rent/seoul/mapo-gu/'], ['집값 동', '/rent/seoul/mapo-gu/망원동/'], ['임대·청약', '/apply/'], ['장소 층(체육관)', '/sports/seoul/mapo-gu/'], ['주차장', '/parking/seoul/mapo-gu/'], ['동네 찾기', '/kok/'], ['담은 곳', '/my/']];
const bad = [];
const b = await chromium.launch();
for (const [dev, vp, mob] of [['PC', { width: 1280, height: 800 }, false], ['폰', { width: 390, height: 844 }, true]]) {
  const c = await b.newContext({ viewport: vp, isMobile: mob, hasTouch: mob, deviceScaleFactor: 1 });
  await c.route(/map\.pstatic\.net|naver\.com|vworld|tile\.openstreetmap/, (r) => r.abort());
  const p = await c.newPage();
  const rows = [], shots = [];
  for (const [nm, path] of SCREENS) {
    await p.goto(BASE + encodeURI(path)).catch(() => {}); await p.waitForTimeout(2500);
    const m = await p.evaluate(() => {
      const vis = (e) => e && e.offsetParent && e.getBoundingClientRect().width > 0;
      // 왼쪽 위 칩 줄의 첫 칩(뒤로 '‹'·넘침 '›' 빼고). 오른쪽 위 지도·항공은 다른 부품이라 안 봄
      const chip = [...document.querySelectorAll('.map-pane .leaflet-top.leaflet-left :is(button, a, summary)')].find((e) => vis(e) && !e.closest('.kk-cmore, .kd-gback') && !e.classList.contains('kk-cmore') && !e.classList.contains('kd-gback') && !e.closest('.leaflet-control-zoom'));
      const h1 = [...document.querySelectorAll('main h1, #main h1, h1')].find(vis);
      const s = chip && getComputedStyle(chip), hs = h1 && getComputedStyle(h1);
      const r = chip?.getBoundingClientRect();
      return { chipH: r ? Math.round(r.height) : null, rad: s ? Math.round(parseFloat(s.borderTopLeftRadius)) : null, fs: s?.fontSize ?? null, fw: s?.fontWeight ?? null, bg: s?.backgroundColor ?? null, top: r ? Math.round(r.top) : null, h1: hs ? `${hs.fontSize}/${hs.fontWeight}` : null };
    }).catch(() => ({}));
    rows.push({ nm, ...m });
    const f = `${OUT}/${dev}-${rows.length}.png`;
    await p.screenshot({ path: f, clip: { x: 0, y: 0, width: vp.width, height: mob ? 200 : 140 } }).catch(() => {});
    shots.push([nm, f]);
  }
  // 한 장으로: 잘라 낸 그림을 이름과 함께 세로로 쌓아 찍는다(PIL엔 한글 글꼴이 없어 브라우저로 그림)
  const html = `<body style="margin:0;font:14px sans-serif;background:#ddd">${shots.map(([n, f]) => `<div style="padding:6px 8px;background:#333;color:#fff">${n}</div><img style="display:block" src="data:image/png;base64,${readFileSync(f).toString('base64')}">`).join('')}</body>`;
  const sp = await b.newPage({ viewport: { width: vp.width, height: 400 } }); await sp.setContent(html); await sp.screenshot({ path: `${OUT}/sheet-${dev}.png`, fullPage: true }); await sp.close();
  console.log(`\n${dev}\n| 화면 | 칩 높이 | 칩 모서리 | 칩 글자 | 칩 굵기 | 칩 위치(위) | 판 제목 |\n|---|---|---|---|---|---|---|`);
  for (const r of rows) console.log(`| ${r.nm} | ${r.chipH ?? '—'} | ${r.rad ?? '—'} | ${r.fs ?? '—'} | ${r.fw ?? '—'} | ${r.top ?? '—'} | ${r.h1 ?? '—'} |`);
  // 지도 위 칩이 있는 화면끼리 칩 높이·모서리·글자 크기가 같아야(설계도 3-4 칩 줄은 한 부품)
  for (const k of ['chipH', 'fs']) {
    const vals = rows.filter((r) => r[k] != null), cnt = {};
    for (const r of vals) cnt[r[k]] = (cnt[r[k]] ?? 0) + 1;
    const top = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0]?.[0];
    for (const r of vals) if (String(r[k]) !== top && Math.abs(parseFloat(r[k]) - parseFloat(top)) > 2) bad.push(`${dev} ${r.nm}: 칩 ${({ chipH: '높이', rad: '모서리', fs: '글자 크기' })[k]} ${r[k]} (다른 화면은 ${top})`);
  }
  await c.close();
}
await b.close();
console.log(`\n그림: ${OUT}/sheet-PC.png, ${OUT}/sheet-폰.png`);
if (bad.length) { console.log(`\n✗ ${bad.length}개\n- ${bad.join('\n- ')}`); process.exit(1); }
console.log('\n✓ 지도 화면끼리 칩 줄 모양이 같아요');
