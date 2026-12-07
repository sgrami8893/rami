// 옛 주소·공유된 링크가 설계도로 바뀐 뒤에도 맞는 화면으로 열리는지(2026-12-04 전체 점검 E-4).
// 메뉴 이름이 바뀌어도(전월세 → 집값) 주소는 그대로 두는 게 원칙. 여기 적힌 주소는 바깥(검색·카톡 공유)에 이미 퍼진 것들이라 지우지 않는다.
// 주소를 옮겨야 하면 public/_redirects에 301을 먼저 넣고 아래 표를 고친다.
// 쓰는 법: BASE=https://dev.dongnekokkok.pages.dev NODE_PATH=$(npm root -g) node scripts/e2e/old-urls.mjs  (로컬 정적 서버는 _redirects를 모르니 미리보기로)
import { createRequire } from 'node:module';
const { chromium } = await import('playwright').catch(() => createRequire(import.meta.url)(createRequire(import.meta.url).resolve('playwright', { paths: (process.env.NODE_PATH ?? '').split(':') })));

const BASE = process.env.BASE ?? 'https://dev.dongnekokkok.pages.dev';
const D = (s) => encodeURIComponent(s);
// [옛 주소, 열린 뒤 주소가 이걸로 시작, 제목(h1)에 있어야 할 말, 화면 상태 확인]
const CASES = [
  ['/', '/', null],
  ['/rent/', '/rent/', null],
  ['/rent/?t=villa', '/rent/', null, (d) => d.rt === 'v'],
  ['/rent/?t=officetel', '/rent/', null, (d) => d.rt === 'o'],
  [`/rent/seoul/mapo-gu/${D('망원동')}/`, `/rent/seoul/mapo-gu/${D('망원동')}/`, '망원동'],
  [`/rent/seoul/mapo-gu/${D('망원동')}/?t=villa&s=1`, `/rent/seoul/mapo-gu/${D('망원동')}/`, '매매', (d) => d.rs === '1' && d.rt === 'v'],
  ['/rent/seoul/mapo-gu/', '/rent/seoul/mapo-gu/', '마포구'],
  ['/rent/move/', '/rent/move/', null],
  ['/rent/compare/', '/kok/', null], // 옛 동네 비교는 2026-12-01 동네 찾기로 합침(담은 동 ?d= 이어 받음)
  ['/kok/', '/kok/', null],
  [`/kok/seoul/mapo-gu/${D('망원동')}/`, `/kok/seoul/mapo-gu/${D('망원동')}/`, '망원동'],
  ['/guide/', '/guide/', null],
  ['/guide/first/', '/guide/first/', null],
  ['/guide/words/', '/guide/words/', null],
  ['/pharmacy/', '/pharmacy/', null],
  ['/toilet/', '/toilet/', null],
  ['/parking/', '/parking/', null],
  ['/my/', '/my/', null],
  ['/about/', '/about/', null],
  ['/muin/', '/', null], // 무인발급기는 2026-12-03 없앰 → 첫 화면으로 301
];
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
const bad = [];
for (const [from, to, word, ok] of CASES) {
  const r = await p.goto(BASE + from, { waitUntil: 'domcontentloaded' }).catch((e) => ({ status: () => 0, err: e }));
  await p.waitForTimeout(1200);
  const s = await p.evaluate(() => ({ path: location.pathname, h1: document.querySelector('h1')?.innerText ?? '', title: document.title, ds: { ...document.documentElement.dataset } }));
  const st = r?.status?.() ?? 0;
  const why = [];
  if (st >= 400 || st === 0) why.push(`응답 ${st}`);
  if (/찾을 수 없|404/.test(s.title)) why.push('404 화면');
  if (!decodeURI(s.path).startsWith(decodeURI(to))) why.push(`엉뚱한 곳: ${decodeURI(s.path)}`);
  if (word && !s.h1.includes(word)) why.push(`제목에 '${word}' 없음: ${s.h1}`);
  if (ok && !ok(s.ds)) why.push(`상태가 다름: ${JSON.stringify({ rt: s.ds.rt, rk: s.ds.rk, rs: s.ds.rs })}`);
  console.log(`${why.length ? '✗' : '✓'} ${decodeURI(from)}${why.length ? ' — ' + why.join(', ') : ''}`);
  if (why.length) bad.push(`${decodeURI(from)}: ${why.join(', ')}`);
}
// 매매로 연 주소는 새로고침해도 매매(2026-12-07 사용자 전체 점검 결정 5번, 설계도 3-10 #9): ?s=1이 주소에 남아야 한다. 칩을 바꿔도 기록이 쌓이지 않아야 한다
{
  await p.goto(`${BASE}/rent/seoul/mapo-gu/${D('망원동')}/?t=villa&s=1`, { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(2000);
  const len0 = await p.evaluate(() => history.length);
  await p.reload({ waitUntil: 'domcontentloaded' }); await p.waitForTimeout(2000);
  const s = await p.evaluate(() => ({ q: location.search, rs: document.documentElement.dataset.rs, rt: document.documentElement.dataset.rt }));
  const why = [];
  if (!/[?&]s=1/.test(s.q) || s.rs !== '1' || s.rt !== 'v') why.push(`새로고침하면 매매가 풀림: ${JSON.stringify(s)}`);
  // 칩 줄로 전세 → 재계약 → 매매: 주소만 바뀌고 기록 칸은 그대로
  for (const [sel, want] of [['[data-rm-k="j"]', /k=jeonse/], ['[data-rm-r="1"]', /r=1/], ['[data-rm-s]', /s=1/]]) {
    await p.evaluate((x) => document.querySelector(x)?.click(), sel); await p.waitForTimeout(800);
    const q = await p.evaluate(() => location.search);
    if (!want.test(q)) why.push(`${sel} 누른 뒤 주소에 칩 상태 없음: ${q}`);
  }
  const len1 = await p.evaluate(() => history.length);
  if (len1 !== len0) why.push(`칩을 바꿀 때 기록이 쌓임(${len0} → ${len1})`);
  await p.evaluate(() => document.querySelector('[data-rm-k="j"]')?.click()); await p.waitForTimeout(800);
  await p.reload({ waitUntil: 'domcontentloaded' }); await p.waitForTimeout(2000);
  const j = await p.evaluate(() => ({ rk: document.documentElement.dataset.rk, rs: document.documentElement.dataset.rs ?? '' }));
  if (j.rk !== 'j' || j.rs) why.push(`전세로 바꾼 뒤 새로고침하면 다름: ${JSON.stringify(j)}`);
  console.log(`${why.length ? '✗' : '✓'} 매매·전세 새로고침 유지${why.length ? ' — ' + why.join(', ') : ''}`);
  if (why.length) bad.push(`새로고침 유지: ${why.join(', ')}`);
}
await b.close();
if (bad.length) { console.error(`\n옛 주소 ${bad.length}곳이 맞게 안 열려요`); process.exit(1); }
console.log('\n통과: 옛 주소가 모두 맞는 화면으로 열려요');
