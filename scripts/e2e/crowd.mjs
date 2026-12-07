// 빽빽한 곳·같은 자리(전체 점검표 B-12, 2026-12-07 토대 주간 세 번째 바퀴).
// 공공임대 핀이 겹쳐 하나만 보였고(#436), 같은 자리 건물 두 곳을 지도에서 고를 수 없었다(#446). 핀이 많은 곳을 일부러 열어
// 보이는 핀끼리 ±8px 안에 겹친 쌍을 셉니다. 겹친 쌍이 있으면 '외 N곳' 묶음이나 그 자리 펼치기(stack-pick)가 빠진 것.
// 핀끼리 15% 넘게 겹친 것도 셉니다(글자가 가려 못 읽음). 화면 핀의 5%(최소 2쌍)를 넘으면 고칠 거리.
// 쓰는 법: npm run build && npx astro preview --port 4321 → NODE_PATH=$(npm root -g) node scripts/e2e/crowd.mjs
import { createRequire } from 'node:module';
const { chromium } = await import('playwright').catch(() => createRequire(import.meta.url)(createRequire(import.meta.url).resolve('playwright', { paths: (process.env.NODE_PATH ?? '').split(':') })));
const BASE = process.env.BASE ?? 'http://localhost:4321';
// 빽빽한 곳: 강남역 오피스텔·신림동 빌라(줌 17), 공공임대·청약 수도권, 첫 화면 서울 전체
const SPOTS = [
  ['집값 강남역 줌 17', '/rent/#at=37.49795,127.02760,강남역'],
  ['집값 신림역 줌 17', '/rent/#at=37.48422,126.92969,신림역'],
  ['집값 망원동', '/rent/seoul/mapo-gu/망원동/'],
  ['임대·청약 수도권', '/apply/'],
  ['첫 화면', '/'],
  ['동 화면 망원동', '/kok/seoul/mapo-gu/망원동/'],
  ['주차장 마포구', '/parking/seoul/mapo-gu/'],
  ['주차장 강남구', '/parking/seoul/gangnam-gu/'],
];
const bad = [];
const b = await chromium.launch();
for (const [dev, vp, mob] of [['PC', { width: 1280, height: 800 }, false], ['1024', { width: 1024, height: 768 }, false], ['폰', { width: 390, height: 844 }, true]]) {
  const c = await b.newContext({ viewport: vp, isMobile: mob, hasTouch: mob });
  await c.route(/map\.pstatic\.net|naver\.com|vworld|tile\.openstreetmap/, (r) => r.abort());
  const p = await c.newPage();
  p.on('pageerror', (e) => bad.push(`${dev}: 화면 오류 ${e.message.slice(0, 100)}`));
  for (const [nm, path] of SPOTS) {
    await p.goto(BASE + encodeURI(path)).catch(() => {}); await p.waitForTimeout(4500);
    const r = await p.evaluate(() => {
      const mp = document.querySelector('#map-pane .leaflet-container')?.getBoundingClientRect(); if (!mp) return null;
      if (!mp.width || !mp.height) return null; // 폰 목록 먼저 화면: 지도가 접혀 있음
      const vis = (e) => { for (let x = e; x && x !== document.body; x = x.parentElement) { const s = getComputedStyle(x); if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) < 0.2) return false; } return true; };
      // 핀: 표식 칸의 바로 아래 아이. 실제 보이는 몸은 안쪽 첫 요소일 수 있어 둘 중 큰 상자를 씀
      // 겹쳐서 작은 잎 점으로 줄인 핀(.is-dot, 설계도 3-5 '겹치면 작은 잎 점')은 설계대로라 빼고 셉니다
      const pins = [...document.querySelectorAll('#map-pane .leaflet-marker-pane > *')].filter((e) => vis(e) && !e.querySelector('.is-dot')).map((e) => {
        // 핀 바깥 칸은 0×0일 때가 많아 안쪽 요소들 상자를 합친다
        let q = null;
        for (const x of [e, ...e.querySelectorAll('*')]) { const r = x.getBoundingClientRect(); if (!r.width || !r.height) continue; q = q ? { left: Math.min(q.left, r.left), top: Math.min(q.top, r.top), right: Math.max(q.right, r.right), bottom: Math.max(q.bottom, r.bottom) } : { left: r.left, top: r.top, right: r.right, bottom: r.bottom }; }
        q = q ? { ...q, width: q.right - q.left, height: q.bottom - q.top } : { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 };
        return { q, t: (e.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 16) };
      }).filter(({ q }) => q.width > 4 && q.height > 4 && q.right > mp.left && q.left < mp.right && q.bottom > mp.top && q.top < mp.bottom);
      let same = 0, lap = 0; const ex = [];
      for (let i = 0; i < pins.length; i++) for (let j = i + 1; j < pins.length; j++) {
        const a = pins[i].q, b = pins[j].q;
        const dx = Math.abs((a.left + a.right) / 2 - (b.left + b.right) / 2), dy = Math.abs((a.top + a.bottom) / 2 - (b.top + b.bottom) / 2);
        const ov = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
        if (dx <= 8 && dy <= 8) { same++; if (ex.length < 3) ex.push(`'${pins[i].t}'·'${pins[j].t}'`); }
        else if (ov > 0.15 * Math.min(a.width * a.height, b.width * b.height)) { lap++; if (ex.length < 3) ex.push(`'${pins[i].t}'⊃'${pins[j].t}'`); }
      }
      return { n: pins.length, same, lap, ex };
    }).catch(() => null);
    if (!r) { console.log(`  ${dev} ${nm}: 지도가 안 보임(목록 먼저)`); continue; }
    console.log(`  ${dev} ${nm}: 핀 ${r.n}개, 같은 자리 ${r.same}쌍, 15% 넘게 겹침 ${r.lap}쌍 ${r.ex.join(' ')}`);
    if (r.same) bad.push(`${dev} ${nm}: 같은 자리(±8px)에 핀 ${r.same}쌍 — 묶음이나 펼치기 없음 ${r.ex.join(' ')}`);
    if (r.lap > Math.max(2, r.n * 0.05)) bad.push(`${dev} ${nm}: 15% 넘게 겹친 핀 ${r.lap}쌍(핀 ${r.n}개) ${r.ex.join(' ')}`);
  }
  await c.close();
}
await b.close();
if (bad.length) { console.log(`\n✗ ${bad.length}개\n- ${bad.join('\n- ')}`); process.exit(1); }
console.log('\n✓ 빽빽한 곳에서도 핀이 같은 자리에 겹치지 않아요');
