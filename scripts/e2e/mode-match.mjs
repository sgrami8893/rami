// 고른 모드(전세·월세·매매·재계약)와 집 종류 칩에 화면 숫자가 모두 맞는지(2026-12-04 사용자 "매매를 보고 있는데 월세·전세 정보가 나오거나 그런 것도 점검 대상인가?").
// 지도 핀 · 답 카드 · 제목 · 건물 목록 줄을 칩을 바꿀 때마다 보고, 바꾼 뒤 남은 숫자(앞 모드 값)도 잡는다. 다른 동으로 옮겨 가도 모드가 이어지는지,
// 동 화면 '사면 보통' 링크로 들어오면 매매로 열리는지도 본다. 전체 점검표 C-5.
// 쓰는 법: npm run build && npm run preview(다른 창) → NODE_PATH=$(npm root -g) node scripts/e2e/mode-match.mjs  (BASE=주소 로 바꿀 수 있음)
import { createRequire } from 'node:module';
import { pickClick } from './pick.mjs';
const { chromium } = await import('playwright').catch(() => createRequire(import.meta.url)(createRequire(import.meta.url).resolve('playwright', { paths: (process.env.NODE_PATH ?? '').split(':') })));

const BASE = process.env.BASE ?? 'http://localhost:4321';
const TYPE = { a: '아파트', v: '빌라', o: '오피스텔', h: '원룸' };
const bad = [];
const b = await chromium.launch();

const read = (p) => p.evaluate(() => {
  const shown = (e) => { const r = e.getBoundingClientRect(); if (!(r.width > 0 && r.height > 0)) return false; const d = e.closest('details:not([open])'); return !d || e.closest('summary')?.parentElement === d; };
  const html = document.documentElement.dataset;
  const pins = [...document.querySelectorAll('.leaflet-marker-pane .leaflet-marker-icon')].map((e) => e.querySelector('b')?.textContent.trim() ?? '').filter(Boolean);
  const ans = [...document.querySelectorAll('.dong-top .v-ans .k, .dong-top .v-ans-row .k, .dong-top .sv .k, .dong-top .pv .k')].filter(shown).map((e) => e.textContent.trim());
  const rows = [...document.querySelectorAll('#rent-bld [data-bid] .val')].filter(shown).slice(0, 8).map((e) => e.firstChild?.textContent.trim() ?? '');
  const rowsT = [...document.querySelectorAll('#rent-bld [data-bid] .s')].filter(shown).slice(0, 8).map((e) => e.textContent.trim());
  const count = document.querySelector('#rent-bld .bld-count')?.textContent.trim() ?? '';
  return { rt: html.rt, rk: html.rk, rs: html.rs === '1', rr: html.rr === '1', h1: document.querySelector('#main h1')?.innerText.replace(/\s+/g, ' ').trim() ?? '', pins, ans, rows, rowsT, count };
});

const check = (tag, s, want) => {
  const say = (m) => bad.push(`${tag}: ${m}`);
  const type = TYPE[want.t];
  if (s.rt !== want.t) say(`종류 칩은 ${type}인데 화면 상태는 ${TYPE[s.rt]}`);
  if (s.h1 && !s.h1.includes(type)) say(`제목에 '${type}'이 없음: ${s.h1}`);
  if (s.count && !s.count.replace(/^지도에 보이는 /, '').startsWith(type)) say(`목록 머리가 다른 종류: ${s.count}`);
  for (const t of s.rowsT) if (!t.includes(type) && !/원룸|다가구/.test(t + type)) { say(`목록 줄 종류가 다름: ${t}`); break; }
  if (want.mode === 's') {
    if (!s.rs) say('매매 칩을 눌렀는데 매매 상태가 아님');
    if (s.h1 && !s.h1.includes('매매')) say(`제목이 매매가 아님: ${s.h1}`);
    if (s.ans.some((k) => /월세 시세|전세 시세|재계약/.test(k))) say(`매매인데 전월세 답이 보임: ${s.ans.join(' | ')}`);
    if (s.pins.some((x) => x.includes('/'))) say(`매매인데 월세 모양 핀(보증금/월세): ${s.pins.find((x) => x.includes('/'))}`);
    if (s.rows.some((x) => /^(월세|전세)/.test(x))) say(`매매인데 목록에 전월세 값: ${s.rows.find((x) => /^(월세|전세)/.test(x))}`);
  } else {
    if (s.rs) say('매매 상태가 남아 있음');
    if (s.h1.includes('매매')) say(`제목에 매매가 남음: ${s.h1}`);
    if (s.rows.some((x) => /^매매/.test(x))) say(`목록에 매매 값이 남음: ${s.rows.find((x) => /^매매/.test(x))}`);
  }
  if (want.mode === 'r') {
    if (!s.rr) say('재계약 칩을 눌렀는데 재계약 상태가 아님');
    if (s.pins.length && !s.pins.some((x) => x.includes('%'))) say(`재계약인데 핀에 % 없음: ${s.pins.slice(0, 3).join(', ')}`);
  } else if (s.rr) say('재계약 상태가 남아 있음');
  if (want.mode === 'j') {
    if (s.rk !== 'j') say('전세 칩인데 상태가 전세 아님');
    if (s.pins.some((x) => x.includes('/'))) say(`전세인데 월세 모양 핀: ${s.pins.find((x) => x.includes('/'))}`);
    if (s.rows.some((x) => /^월세/.test(x))) say(`전세인데 목록에 월세 값: ${s.rows.find((x) => /^월세/.test(x))}`);
  }
  if (want.mode === 'w') {
    if (s.rk !== 'w') say('월세 칩인데 상태가 월세 아님');
    if (s.pins.length && !s.pins.some((x) => x.includes('/'))) say(`월세인데 핀에 보증금/월세 모양이 없음: ${s.pins.slice(0, 3).join(', ')}`);
    if (s.rows.some((x) => /^전세/.test(x))) say(`월세인데 목록에 전세 값: ${s.rows.find((x) => /^전세/.test(x))}`);
  }
  console.log(`${bad.length ? '·' : '✓'} ${tag} — ${s.h1} | 핀 ${s.pins.slice(0, 2).join(', ')} | 목록 ${s.rows.slice(0, 2).join(', ')}`);
};

for (const vp of [{ width: 1440, height: 900 }, { width: 390, height: 844, isMobile: true, hasTouch: true }]) {
  const ctx = await b.newContext({ viewport: { width: vp.width, height: vp.height }, isMobile: !!vp.isMobile, hasTouch: !!vp.hasTouch });
  const p = await ctx.newPage();
  const pc = vp.width > 1000 ? 'PC' : '폰'; // 폰은 지도 화면에서 제목이 시트 안에 숨어 있어 제목 검사는 보일 때만
  await p.goto(`${BASE}/rent/seoul/mapo-gu/${encodeURIComponent('망원동')}/`, { waitUntil: 'networkidle' });
  await p.waitForTimeout(2500);
  // 목록이 보이게(폰은 목록 버튼, PC는 건물별 거래 탭)
  await p.evaluate(() => document.querySelector('[role="tab"][aria-controls="tab-bld"]')?.click());
  const tap = async (sel) => { await p.evaluate((s) => document.querySelector(s)?.click(), sel); await p.waitForTimeout(1500); };
  const steps = [
    ['[data-rm-t="v"]', { t: 'v', mode: 'w' }, '빌라'],
    ['[data-rm-k="j"]', { t: 'v', mode: 'j' }, '빌라 전세'],
    ['[data-rm-s]', { t: 'v', mode: 's' }, '빌라 매매'],
    ['[data-rm-t="o"]', { t: 'o', mode: 's' }, '매매 켠 채 오피스텔'],
    ['[data-rm-t="a"]', { t: 'a', mode: 's' }, '매매 켠 채 아파트'],
    ['[data-rm-k="w"]', { t: 'a', mode: 'w' }, '매매 → 월세'],
    ['[data-rm-r="1"]', { t: 'a', mode: 'r' }, '재계약'],
    ['[data-rm-s]', { t: 'a', mode: 's' }, '재계약 → 매매'],
    ['[data-rm-k="j"]', { t: 'a', mode: 'j' }, '매매 → 전세'],
  ];
  for (const [sel, want, tag] of steps) { await tap(sel); check(`${pc} ${tag}`, await read(p), want); }
  // 매매 켠 채 다른 동으로(같은 지도 안 화면 바꾸기)
  await tap('[data-rm-t="v"]'); await tap('[data-rm-s]');
  await p.evaluate(() => { const a = [...document.querySelectorAll('a[href*="/rent/seoul/mapo-gu/"]')].find((x) => /합정동|서교동|연남동/.test(decodeURIComponent(x.getAttribute('href')))); a?.click(); });
  await p.waitForTimeout(3000);
  check(`${pc} 매매 켠 채 다른 동으로`, await read(p), { t: 'v', mode: 's' });
  await ctx.close();
}

// 동 화면 '사면 보통' → 집값 동 화면이 그 종류 매매로 열리나
{
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await p.goto(`${BASE}/kok/seoul/mapo-gu/${encodeURIComponent('망원동')}/`, { waitUntil: 'networkidle' });
  const href = await p.evaluate(() => [...document.querySelectorAll('a[href*="s=1"]')].find((e) => e.getClientRects().length)?.getAttribute('href'));
  if (!href) bad.push('동 화면에 매매(s=1) 링크가 없음');
  else {
    const t = new URL(href, 'http://x').searchParams.get('t');
    await p.goto(new URL(href, BASE).href, { waitUntil: 'networkidle' }); await p.waitForTimeout(2500);
    check('동 화면 사면 보통 → 집값', await read(p), { t: { villa: 'v', officetel: 'o', apt: 'a', house: 'h' }[t] ?? t, mode: 's' });
  }
  await p.close();
}
// 동 화면 집값 숫자가 모두 지도 종류 칩 하나를 따르나(2026-12-07 사용자 전체 점검 결정 1번): 재계약·사면·한 달 집값·옆 동네 막대 제목
for (const [path, vp] of [['/kok/incheon/bupyeong-gu/부평동/', { width: 1280, height: 800 }], ['/kok/gyeonggi/seongnam-si/정자동/', { width: 1280, height: 800 }]]) {
  const p = await b.newPage({ viewport: vp });
  await p.goto(`${BASE}${encodeURI(path)}`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
  const kokRead = () => p.evaluate(() => {
    const vis = (e) => e.getClientRects().length > 0;
    const t = (s) => [...document.querySelectorAll(s)].filter(vis).map((e) => e.innerText.replace(/\s+/g, ' ').trim());
    return { rt: document.documentElement.dataset.rt, rk: document.documentElement.dataset.rk, chip: t('.kd-pk > .kk-pick, .kd-pk:not([data-pick]) > button').join(' '), ren: t('#kokd a.rrt-b:not(.rrt-s), #kokd p.rrt-b:not(.rrt-s)'), buy: t('#kokd .rrt-s'), mon: t('.dday li').filter((x) => /집값/.test(x)), y2: t('.dday li').filter((x) => /재계약/.test(x)), nb: t('#kokd-nb') };
  });
  const kokCheck = (tag, s) => {
    const type = { a: '아파트', v: '빌라', o: '오피스텔', h: '원룸·다가구' }[s.rt], k = s.rk === 'j' ? '전세' : '월세';
    const say = (m) => bad.push(`${tag}: ${m}`);
    if (!s.chip.includes(`${type} ${k}`)) say(`지도 종류 칩이 '${type} ${k}'가 아님: ${s.chip}`);
    if (s.ren.length !== 1 || !s.ren[0].includes(`${type} ${k}`)) say(`재계약 줄이 하나가 아니거나 종류가 다름: ${s.ren.join(' / ')}`);
    if (s.buy.length > 1 || (s.buy[0] && !s.buy[0].includes(type))) say(`사면 줄 종류가 다름: ${s.buy.join(' / ')}`);
    if (s.mon.length > 1 || (s.mon[0] && !s.mon[0].includes(`${type} ${k}`))) say(`하루 카드 집값 줄 종류가 다름: ${s.mon.join(' / ')}`);
    if (s.y2.length) say(`하루 카드에 재계약 숫자가 또 있음: ${s.y2.join(' / ')}`);
    if (s.nb[0] && !s.nb[0].includes(`${type} ${k}`)) say(`옆 동네 막대 제목 종류가 다름: ${s.nb[0]}`);
  };
  kokCheck(`${path} 처음`, await kokRead());
  for (const [kt, kk] of [['v', 'j'], ['o', 'w'], ['a', 'w']]) {
    if (!(await p.locator('.kd-pk[data-pk="kk"] > .kk-pick').isVisible())) { bad.push(`${path}: 지도 종류 알약이 안 보임`); break; }
    // 칩 줄의 '고르는 알약'(설계도 3-4)을 열어 메뉴에서 고른다. 이 동에 없는 종류는 건너뛴다
    if (await p.locator(`.kd-pk > [data-kt="${kt}"]`).count()) await pickClick(p, `.kd-pk > [data-kt="${kt}"]`, undefined, 5000).catch(() => {});
    await pickClick(p, `.kd-pk > [data-kk="${kk}"]`, undefined, 5000).catch(() => {});
    await p.waitForTimeout(300);
    kokCheck(`${path} ${kt}${kk}`, await kokRead());
  }
  await p.close();
}
await b.close();
if (bad.length) { console.error(`\n모드 섞임 ${bad.length}건\n- ` + bad.join('\n- ')); process.exit(1); }
console.log('\n통과: 고른 모드·종류와 핀·답·제목·목록이 모두 맞아요');
