// 지도 위 모든 핀이 표준 잎 핀이고, 같은 종류 핀은 어느 화면에서나 같은 색인지(2026-12-04 사용자 "이런 지도 핀들도 옛날 거", "핀 색상도 의도야?").
// 화면마다 지도에 올라온 표시를 모두 모아 ① 첫 클래스가 표준(scripts/test/pin-std.test.ts STD)인지 ② 같은 종류(클래스 묶음)의 바탕·글자 색이 화면마다 같은지 본다.
// CSS를 쪽마다 묶는 순서가 달라 같은 핀이 첫 화면은 연초록·동네 찾기는 흰색이 된 적이 있어서, 색은 화면에서 잰다.
// 쓰는 법: npm run build && npm run preview(다른 창) → NODE_PATH=$(npm root -g) node scripts/e2e/pin-std.mjs  (BASE=주소)
import { createRequire } from 'node:module';
const { chromium } = await import('playwright').catch(() => createRequire(import.meta.url)(createRequire(import.meta.url).resolve('playwright', { paths: (process.env.NODE_PATH ?? '').split(':') })));

const BASE = process.env.BASE ?? 'http://localhost:4321';
const STD = ['kk-lf', 'kk-area', 'ex-lbl', 'kk-pl', 'lo-pin', 'tp', 'tp-rt', 'kk-night-d', 'rp', 'me-pin'];
const D = encodeURIComponent;
// [이름, 주소, 지도 줌(선택), 할 일(선택)]
const PAGES = [
  ['첫 화면 멀리', '/'],
  ['첫 화면 동', '/', 13],
  ['동네 찾기', '/kok/'],
  ['동네 찾기 동', '/kok/', 13],
  ['집값', '/rent/'],
  ['집값 동', `/rent/seoul/mapo-gu/${D('망원동')}/`],
  ['집값 건물', `/rent/seoul/mapo-gu/${D('망원동')}/`, 17],
  ['동 화면', `/kok/seoul/mapo-gu/${D('망원동')}/`],
  ['약국', '/pharmacy/seoul/mapo-gu/'],
  ['화장실', '/toilet/seoul/mapo-gu/'],
  ['주차장', '/parking/seoul/mapo-gu/'],
  ['임대·청약', '/apply/'],
  ['담은 곳', '/my/', null, 'seed'],
];
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1280, height: 860 } });
await ctx.addInitScript(() => { try { if (location.pathname.startsWith('/my')) localStorage.setItem('dnkk:kok:cand:v1', JSON.stringify(['11440125', '41271101'])); } catch {} });
const p = await ctx.newPage();
const seen = new Map(); // 종류 → { bg, fg, 화면 }
const bad = [];
for (const [name, path, zoom] of PAGES) {
  await p.goto(BASE + path, { waitUntil: 'networkidle' }).catch(() => {});
  await p.waitForTimeout(2500);
  if (zoom) { await p.evaluate((z) => { const m = window.kkMap; if (m) m.setZoom(z, { animate: false }); }, zoom); await p.waitForTimeout(2000); }
  const pins = await p.evaluate(() => [...document.querySelectorAll('.leaflet-marker-pane .leaflet-marker-icon')].map((w) => {
    const el = w.firstElementChild; if (!el) return null;
    const r = el.getBoundingClientRect(); if (!r.width || getComputedStyle(el).visibility === 'hidden') return null;
    const cs = getComputedStyle(el), b = el.querySelector('b'), bs = b ? getComputedStyle(b) : null;
    const kind = [...el.classList].filter((c) => !/^is-(hov|new)$/.test(c)).sort().join('.');
    return { first: el.classList[0], kind, bg: cs.backgroundColor, fg: bs?.color ?? cs.color, bbg: bs?.backgroundColor ?? '' };
  }).filter(Boolean));
  const kinds = new Set();
  for (const x of pins) {
    if (!STD.includes(x.first)) { bad.push(`${name}: 표준이 아닌 핀 '${x.kind}'`); continue; }
    kinds.add(x.kind);
    const prev = seen.get(x.kind);
    if (!prev) seen.set(x.kind, { ...x, at: name });
    else if (prev.bg !== x.bg || prev.fg !== x.fg || prev.bbg !== x.bbg) bad.push(`'${x.kind}' 색이 화면마다 다름: ${prev.at} ${prev.bg}/${prev.fg} ↔ ${name} ${x.bg}/${x.fg}`);
  }
  console.log(`${name}: 핀 ${pins.length}개 · ${[...kinds].join(', ') || '없음'}`);
}
await b.close();
const uniq = [...new Set(bad)];
if (uniq.length) { console.error(`\n핀 문제 ${uniq.length}건\n- ` + uniq.join('\n- ')); process.exit(1); }
console.log(`\n통과: 핀 종류 ${seen.size}가지 모두 표준, 같은 종류는 어느 화면에서나 같은 색`);
