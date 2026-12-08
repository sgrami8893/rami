// 지도 칩 줄은 늘 한 줄(2026-12-07 사용자 "메뉴 계속 증식하는데": PC에서 첫 화면을 떠날 때 칩 줄을 안 떼서, 돌아올 때마다 한 줄씩 쌓였다).
// 첫 화면 → 묶음 → 장소 층 → ‹ → 다시 … 그리고 메뉴(동네 찾기·집값·담은 곳)·동 화면·브라우저 뒤로를 오가며, 걸음마다 보이는 칩 줄이 1개 이하이고 숨은 옛 줄도 안 남는지 본다. 전체 점검표 B-9.
// 쓰는 법: npm run build && npm run preview(다른 창) → NODE_PATH=$(npm root -g) node scripts/e2e/chip-row.mjs  (BASE=주소 로 바꿀 수 있음)
import { createRequire } from 'node:module';
import { menuGo } from './nav.mjs';
const { chromium } = await import('playwright').catch(() => createRequire(import.meta.url)(createRequire(import.meta.url).resolve('playwright', { paths: (process.env.NODE_PATH ?? '').split(':') })));

const BASE = process.env.BASE ?? 'http://localhost:4321';
const DONG = process.env.DONG ?? '/kok/seoul/mapo-gu/' + encodeURIComponent('망원동') + '/';
const bad = [];
const b = await chromium.launch();

for (const [nm, vp] of [['PC', { width: 1280, height: 800 }], ['폰', { width: 390, height: 780 }]]) {
  const c = await b.newContext({ viewport: vp });
  const p = await c.newPage();
  p.on('pageerror', (e) => { if (/dynamically imported module/.test(e.message)) return; bad.push(`${nm}: 화면 오류 ${e.message}`); }); // 화면을 떠나는 순간 받던 조각이 끊긴 것은 뺀다(떠난 화면의 일)
  await p.route(/naver|vworld|openstreetmap|pstatic/, (r) => r.abort()); // 바탕 지도 그림은 필요 없다
  await p.addInitScript(() => document.addEventListener('DOMContentLoaded', () => document.head.insertAdjacentHTML('beforeend', '<style>astro-dev-toolbar{display:none!important}</style>'))); // dev 서버로 돌릴 때 도구 띠가 폰 메뉴를 가린다
  const rows = () => p.evaluate(() => {
    const all = [...document.querySelectorAll('.kd-mseg, .v-lchips')];
    return { seen: all.filter((e) => e.offsetParent).map((e) => e.innerText.replace(/\s+/g, ' ').slice(0, 30)), home: document.querySelectorAll('.kd-mseg.ex-lay').length, all: all.length, sw: [...document.querySelectorAll('[data-sw-host]')].filter((e) => e.offsetParent).length };
  });
  const step = async (name, fn) => {
    try { await fn(); } catch (e) { bad.push(`${nm} ${name}: 누를 곳을 못 찾음 (${String(e.message).split('\n')[0]})`); return; }
    await p.waitForTimeout(1800);
    const r = await rows();
    if (r.seen.length > 1) bad.push(`${nm} ${name}: 칩 줄이 ${r.seen.length}개 보임 — ${r.seen.join(' / ')}`);
    if (r.home > 1) bad.push(`${nm} ${name}: 첫 화면 칩 줄이 ${r.home}개 남음`);
    if (r.sw > 1) bad.push(`${nm} ${name}: 스위치 줄이 ${r.sw}개 보임`);
    if (r.all > 2) bad.push(`${nm} ${name}: 칩 줄이 문서에 ${r.all}개 남음(옛 줄을 안 뗌)`);
    console.log(`${r.seen.length > 1 || r.home > 1 || r.all > 2 ? '✗' : '✓'} ${nm} ${name} — ${r.seen.join(' / ') || '(칩 줄 없음)'}`);
  };
  const click = (sel, text) => p.locator(sel, text ? { hasText: text } : undefined).first().click({ timeout: 15000 });
  const menu = (href) => p.locator(`.v-tab a[href="${href}"], .v-tools a[href="${href}"]`).locator('visible=true').first().click({ timeout: 15000 });

  await p.goto(BASE + '/', { waitUntil: 'domcontentloaded', timeout: 240000 });
  await p.waitForSelector('.kd-mseg.ex-lay', { timeout: 240000 });
  await step('첫 화면', async () => {});
  // 합친 한 장 지도(설계도 0-3, 2026-12-08): 칩 줄 맨 앞은 어디서나 스위치 줄. 집값을 켜고 끄고, 장소 핀을 켜고, 옛 장소 화면을 오가도 줄은 늘 하나
  const sw = (sel) => p.locator(`[data-sw-host] ${sel}`).locator('visible=true').first().click({ timeout: 15000 });
  for (let i = 1; i <= 3; i++) {
    await step(`${i}번째 집값 켬`, () => menuGo(p, '/rent/'));
    await step(`${i}번째 지하철역 ${i % 2 ? '켬' : '끔'}`, () => sw('[data-sw-p="subway"]'));
    await step(`${i}번째 집값 끔`, () => sw('a[data-sw-n="rent"][aria-current]'));
  }
  await step('옛 주소 약국 화면', () => menuGo(p, '/pharmacy/'));
  await step('약국 화면에서 화장실 핀 켬', async () => { await sw('[data-sw-more]'); await p.locator('#kk-swm [data-sw-p="toilet"]').click({ timeout: 15000 }); await p.locator('#kk-swm [data-sw-close]').click({ timeout: 15000 }); });
  await step('약국 칩 끔', () => sw('a[data-sw-p="pharmacy"]'));
  await step('브라우저 뒤로', () => p.goBack());
  await step('브라우저 뒤로 2', () => p.goBack());
  // 동네 찾기는 메뉴 칸이 아니라 동네 화면 탭 [둘러보기 | 조건으로 찾기](2026-12-07 A안). 폰 첫 화면은 지도 위 '이사 갈 동네 찾기' 알약
  await step('첫 화면으로', () => menuGo(p, '/'));
  await step('탭 조건으로 찾기', () => p.locator('.kk-mode a[href="/kok/"], .ex-fk[href="/kok/"]').locator('visible=true').first().click({ timeout: 15000 }));
  for (const href of ['/rent/', '/apply/', '/my/', '/']) await step(`옮기기 ${href}`, () => menuGo(p, href));
  // 임대·청약 화면: 칩 [모두·임대·청약]을 바꾸고 다른 화면으로 가도 줄이 남지 않게
  await step('임대·청약 다시', () => menuGo(p, '/apply/'));
  await step('임대 칩', () => p.evaluate(() => { const b = document.querySelector('.ap-seg [data-apk="r"]'); if (!b) throw new Error('임대 칩 없음'); b.click(); })); // 폰은 지도가 목록 뒤에 있어 눌러 주기만
  await step('임대·청약 → 집값', () => menuGo(p, '/rent/'));
  await step('첫 화면 다시', () => menuGo(p, '/'));
  await step('더 보기 → 역까지', async () => { await sw('[data-sw-more]'); await p.locator('#kk-swm [data-sw-n="st"]').click({ timeout: 15000 }); });
  await step('동 화면으로', () => p.goto(BASE + DONG, { waitUntil: 'domcontentloaded', timeout: 240000 }));
  await step('동 화면 → 첫 화면', () => menuGo(p, '/'));
  await step('더 보기 → 병원 핀', async () => { await sw('[data-sw-more]'); await p.locator('#kk-swm [data-sw-p="clinic"]').click({ timeout: 15000 }); await p.locator('#kk-swm [data-sw-close]').click({ timeout: 15000 }); });
  // 왼쪽 판 '지도에 켠 것' 탭(설계도 0-3): 핀을 켜면 탭 줄이 생기고, 핀 칸을 골라도 지도 칩 줄은 그대로, 첫 칸으로 돌아오면 판이 다 돌아온다
  const tabs = () => p.evaluate(() => ({ n: document.querySelectorAll('#main .sw-tabs button').length, off: document.querySelectorAll('#main .sw-off').length, list: !!document.querySelector('#main .sw-list:not([hidden])') }));
  await step('판 탭: 병원 칸', async () => { const t = await tabs(); if (t.n < 2) throw new Error(`탭 줄이 없음(${t.n}칸)`); await p.evaluate(() => document.querySelector('#main .sw-tabs [data-sw-tab="clinic"]').click()); await p.waitForTimeout(300); const u = await tabs(); if (!u.list || !u.off) throw new Error('핀 칸을 골라도 목록으로 안 바뀜'); });
  await step('판 탭: 첫 칸', async () => { await p.evaluate(() => document.querySelector('#main .sw-tabs [data-sw-tab=""]').click()); await p.waitForTimeout(300); const u = await tabs(); if (u.list || u.off) throw new Error(`첫 칸으로 와도 판이 안 돌아옴(숨긴 것 ${u.off})`); });
  await step('병원 핀 끔 → 탭 줄 없음', async () => { await sw('[data-sw-p="clinic"]'); await p.waitForTimeout(400); const u = await tabs(); if (u.n) throw new Error('핀을 다 꺼도 탭 줄이 남음'); });
  await c.close();
}
await b.close();
if (bad.length) { console.error(`\n칩 줄 문제 ${bad.length}건`); for (const m of bad) console.error(' - ' + m); process.exit(1); }
console.log('\n칩 줄은 걸음마다 한 줄이에요.');
