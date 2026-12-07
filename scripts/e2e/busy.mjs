// 난잡함·정보 과다 재기(전체 점검표 B-14, 2026-12-07 사용자 "난잡하게 정보가 많거나 그런 것도 정리하자").
// 화면마다 처음 보이는 한 화면(스크롤 전) 안에서 셉니다:
//   글자 수(지도 바탕 글씨 빼고) · 누를 것 수 · 상자 수(테두리나 바탕색이 있는 둥근 칸) · 상자 안 상자 깊이 · 글자 크기 가짓수 · 글자 색 가짓수 · 지도 위 핀·이름표 수
// 화면끼리 견줘 많은 쪽부터 줄 세우고, 기준을 넘는 칸에 ✗를 붙여요. 기준은 설계도 0장 '한 화면 한 가지 일'·3-6 '상자 한 겹'에서 잡았어요.
// 그림도 같이 찍어(OUT 폴더) 사람 눈으로 다시 봅니다. 숫자만으로 난잡하다고 정하지 않고, 시안 후보를 고르는 데 써요.
// 쓰는 법: npm run build && npx astro preview --port 4321 → NODE_PATH=$(npm root -g) node scripts/e2e/busy.mjs  (OUT=폴더, STRICT=1이면 ✗ 있을 때 실패)
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const { chromium } = await import('playwright').catch(() => createRequire(import.meta.url)(createRequire(import.meta.url).resolve('playwright', { paths: (process.env.NODE_PATH ?? '').split(':') })));
const BASE = process.env.BASE ?? 'http://localhost:4321';
const OUT = process.env.OUT ?? '';
if (OUT) mkdirSync(OUT, { recursive: true });
const PAGES = (process.env.PAGES ?? '/,/kok/seoul/mapo-gu/망원동/,/kok/gyeonggi/anyang-si/관양동/,/rent/,/rent/seoul/mapo-gu/,/rent/seoul/mapo-gu/망원동/,/apply/,/kok/,/my/,/sports/,/parking/seoul/mapo-gu/,/guide/,/guide/first/').split(',');
const SIZES = [['폰', { width: 390, height: 844 }, true], ['1024', { width: 1024, height: 768 }, false], ['PC', { width: 1280, height: 800 }, false]];
// 기준(넘으면 ✗): 폰은 한 화면이 작아 더 낮게
const LIM = { 폰: { txt: 420, act: 28, box: 14, depth: 3, fs: 6, col: 7, pins: 60 }, 1024: { txt: 700, act: 40, box: 18, depth: 3, fs: 6, col: 7, pins: 90 }, PC: { txt: 800, act: 45, box: 20, depth: 3, fs: 6, col: 7, pins: 110 } };
const b = await chromium.launch();
const rows = [];
for (const [dev, vp, mob] of SIZES) {
  const c = await b.newContext({ viewport: vp, isMobile: mob, hasTouch: mob });
  await c.route(/map\.pstatic\.net|naver\.com|vworld|tile\.openstreetmap/, (r) => r.abort());
  const p = await c.newPage();
  for (const path of PAGES) {
    await p.goto(BASE + encodeURI(path)).catch(() => {}); await p.waitForTimeout(2800);
    const m = await p.evaluate(() => {
      const W = innerWidth, H = innerHeight;
      const inView = (r) => r.width > 0 && r.height > 0 && r.right > 0 && r.bottom > 0 && r.left < W && r.top < H;
      const shown = (e) => { for (let x = e; x && x !== document.body; x = x.parentElement) { const s = getComputedStyle(x); if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) < 0.05) return false; } return true; };
      // 닫힌 접힘(details) 속은 크기가 잡혀도 안 보이니 뺌(지역 줄 고르기 목록 53개가 세어지던 것)
      const skip = (e) => e.closest('.kk-naver, .kk-naver-ghost, .leaflet-tile-pane, .leaflet-map-pane, [aria-hidden="true"], .sr-only, script, style, noscript') || (e.closest('details:not([open])') && !e.closest('summary'));
      let txt = 0; const fs = new Set(), col = new Set();
      const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let n = tw.nextNode(); n; n = tw.nextNode()) {
        const t = (n.textContent ?? '').replace(/\s+/g, ''); if (!t) continue;
        const e = n.parentElement; if (!e || skip(e)) continue;
        const r = e.getBoundingClientRect(); if (!inView(r) || !shown(e)) continue;
        txt += t.length; const s = getComputedStyle(e); fs.add(s.fontSize); col.add(s.color);
      }
      const act = [...document.querySelectorAll('a[href], button, input, select, summary, [role="button"], [tabindex="0"]')].filter((e) => !skip(e) && inView(e.getBoundingClientRect()) && shown(e)).length;
      const isBox = (e) => { const s = getComputedStyle(e); const bg = s.backgroundColor, bd = parseFloat(s.borderTopWidth) > 0 && s.borderTopStyle !== 'none' && !/rgba\(.*, 0\)/.test(s.borderTopColor); const r = e.getBoundingClientRect();
        return (bd || (bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent')) && parseFloat(s.borderTopLeftRadius) >= 6 && r.width >= 60 && r.height >= 28 && !e.matches('a, button, input, select, summary, .leaflet-marker-icon, .leaflet-marker-icon *'); };
      const boxes = [...document.querySelectorAll('body *')].filter((e) => !skip(e) && inView(e.getBoundingClientRect()) && shown(e) && isBox(e));
      const set = new Set(boxes); let depth = 0;
      for (const e of boxes) { let d = 1; for (let x = e.parentElement; x; x = x.parentElement) if (set.has(x)) d++; depth = Math.max(depth, d); }
      // 지도 위 핀·이름표는 글자·누를 것에서 빼고 따로 셈(판이 난잡한지와 지도가 빽빽한지를 나눠 보려고)
      const pins = [...document.querySelectorAll('.leaflet-map-pane .leaflet-marker-icon, .leaflet-map-pane .leaflet-tooltip')].filter((e) => inView(e.getBoundingClientRect()) && shown(e)).length;
      return { txt, act, box: boxes.length, depth, fs: fs.size, col: col.size, pins };
    }).catch(() => null);
    if (!m) continue;
    const L = LIM[dev]; const over = Object.keys(L).filter((k) => m[k] > L[k]);
    rows.push({ dev, path: decodeURI(path), ...m, over });
    if (OUT) await p.screenshot({ path: `${OUT}/${dev}-${decodeURI(path).replace(/\//g, '_') || 'home'}.png` }).catch(() => {});
    console.log(`  ${dev} ${decodeURI(path)} ${over.length ? '✗ ' + over.join(',') : ''}`);
  }
  await c.close();
}
await b.close();
const N = { txt: '글자', act: '누를 것', box: '상자', depth: '상자 깊이', fs: '글자 크기', col: '글자 색', pins: '핀·이름표' };
console.log('\n| 폭 | 화면 | 글자 | 누를 것 | 상자 | 깊이 | 글자 크기 | 글자 색 | 핀·이름표 | 넘은 것 |\n|---|---|---|---|---|---|---|---|---|---|');
for (const r of rows.sort((a, b) => b.over.length - a.over.length || b.txt - a.txt)) console.log(`| ${r.dev} | ${r.path} | ${r.txt} | ${r.act} | ${r.box} | ${r.depth} | ${r.fs} | ${r.col} | ${r.pins} | ${r.over.map((k) => N[k]).join(', ') || '—'} |`);
const n = rows.filter((r) => r.over.length).length;
console.log(n ? `\n✗ 기준 넘은 화면 ${n}곳 (그림으로 다시 보고 정리 시안 후보로)` : '\n✓ 기준 넘은 화면 없음');
if (process.env.STRICT && n) process.exit(1);
