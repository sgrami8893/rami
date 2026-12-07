// 같은 검색어는 어느 칸에서나(전체 점검표 C-10, 2026-12-07 토대 주간 세 번째 바퀴).
// '고터'가 머리말 찾기는 되고 동네 찾기 회사 칸은 안 됐다(#434). 검색어 10개를 입력칸 3곳에 똑같이 넣어
// 무엇이 나오는지 표로 내고, 머리말 찾기에서 나오는 동·역이 회사 칸에서 안 나오면 고칠 거리로 셉니다.
//   칸: ① 머리말 찾기(#v-q) ② 동네 찾기 회사·학교 칸(#kok-q, '같이 사는 사람'도 같은 칸) ③ 지역 고르기 판 동 칸(data-pop-q, 동·역 이름만)
// 주소·건물 검색(행안부)은 클라우드 빌드에 키가 없어 빼고 봅니다(PC에서 손으로).
// 쓰는 법: npm run build && npx astro preview --port 4321 → NODE_PATH=$(npm root -g) node scripts/e2e/search-table.mjs  (QS=고터,DMC)
import { createRequire } from 'node:module';
const { chromium } = await import('playwright').catch(() => createRequire(import.meta.url)(createRequire(import.meta.url).resolve('playwright', { paths: (process.env.NODE_PATH ?? '').split(':') })));
const BASE = process.env.BASE ?? 'http://localhost:4321';
const QS = (process.env.QS ?? '고터,DMC,강남역,합정,망원동,ㅁㅇ,신림,판교,수원역,홍대').split(',');
const b = await chromium.launch();
const c = await b.newContext({ viewport: { width: 1280, height: 800 } });
await c.route(/map\.pstatic\.net|naver\.com|vworld|tile\.openstreetmap/, (r) => r.abort());
const p = await c.newPage();
const bad = [];
p.on('pageerror', (e) => bad.push(`화면 오류 ${e.message.slice(0, 100)}`));
const first = (s) => s.map((x) => x.replace(/\s+/g, ' ').trim()).filter(Boolean).slice(0, 2).join(' / ') || '—';

// ① 머리말 찾기
await p.goto(BASE + '/'); await p.waitForTimeout(1500);
await p.locator('[data-sheet-open]').first().click();
await p.waitForFunction(() => !document.getElementById('v-s-msg')?.textContent?.includes('불러오는 중'), null, { timeout: 15000 }).catch(() => {});
const head = {};
for (const q of QS) {
  await p.fill('#v-q', ''); await p.fill('#v-q', q); await p.waitForTimeout(350);
  head[q] = await p.$$eval('#v-s-res .v-sres-row b, #v-s-res a b', (es) => es.map((e) => e.textContent ?? ''));
}
// ② 동네 찾기 회사 칸
await p.goto(BASE + '/kok/'); await p.waitForTimeout(2500);
const kok = {};
for (const q of QS) {
  kok[q] = await p.evaluate(async (q) => {
    const i = document.getElementById('kok-q'); if (!i) return null;
    i.value = q; i.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 300));
    return [...document.querySelectorAll('#kok-hits button[data-id] b')].map((e) => e.textContent ?? '');
  }, q);
}
// ③ 지역 고르기 판(동 단계)
await p.goto(BASE + '/rent/seoul/mapo-gu/'); await p.waitForTimeout(2000);
const pop = {};
for (const q of QS) {
  pop[q] = await p.evaluate(async (q) => {
    const i = [...document.querySelectorAll('.v-pick[data-level="2"] [data-pop-q], .v-pick [data-pop-q]')].pop(); if (!i) return null;
    i.value = q; i.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 200));
    return [...i.closest('.v-pick').querySelectorAll('[data-pop-grid] a')].filter((a) => a.offsetParent || !a.hidden && getComputedStyle(a).display !== 'none').map((a) => a.textContent ?? '');
  }, q);
}
await b.close();

console.log('| 검색어 | 머리말 찾기 | 동네 찾기 회사 칸 | 지역 고르기 판 |\n|---|---|---|---|');
for (const q of QS) {
  const h = head[q] ?? [], k = kok[q], o = pop[q];
  console.log(`| ${q} | ${first(h)} | ${k == null ? '(칸 없음)' : first(k)} | ${o == null ? '(칸 없음)' : `${o.length}곳`} |`);
  // 머리말에서 동·역이 나오면 회사 칸에서도 나와야 한다(회사 칸은 출퇴근 기준점이라 동·역은 다 받음)
  if (h.length && k && !k.length) bad.push(`'${q}': 머리말 찾기는 ${first(h)}, 동네 찾기 회사 칸은 없음`);
  if (!h.length && k?.length) bad.push(`'${q}': 동네 찾기 회사 칸은 ${first(k)}, 머리말 찾기는 없음`);
}
if (kok[QS[0]] == null) bad.push('동네 찾기 회사 칸(#kok-q)을 못 찾음');
if (bad.length) { console.log(`\n✗ ${bad.length}개\n- ${bad.join('\n- ')}`); process.exit(1); }
console.log('\n✓ 같은 검색어가 머리말 찾기와 동네 찾기 회사 칸에서 같이 나와요');
