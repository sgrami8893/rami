// 지도 핀·카드 모양 한눈에 보기(2026-12-04 사용자 '지도 핀들 전부 우리 사이트에 맞게 통일감 있지? 팝업도 포함', '테스트가 최고지').
// 화면마다 핀 하나를 눌러, 누르기 전 핀과 누른 뒤 카드를 PC·폰으로 찍고 한 장(out/pin-look/sheet.png)에 모은다.
// 같이 재는 것: 핀 모서리 모양·배경·글꼴, 카드 모서리·배경·제목 글자 크기. 값이 화면마다 다르면 '다름'으로 적는다.
// 쓰는 법: npm run build && npx astro preview --port 4321(다른 창) → NODE_PATH=$(npm root -g) node scripts/e2e/pin-look.mjs
// 전체 점검(docs/full-check.md B-1)에서 매주 돌리고, sheet.png를 지난주 것과 나란히 본다.
import { createRequire } from 'node:module';
const { chromium } = await import('playwright').catch(() => createRequire(import.meta.url)(createRequire(import.meta.url).resolve('playwright', { paths: (process.env.NODE_PATH ?? '').split(':') })));
import { mkdirSync, writeFileSync } from 'node:fs';

const BASE = process.env.BASE ?? 'http://localhost:4321';
const OUT = 'scripts/e2e/out/pin-look';
mkdirSync(OUT, { recursive: true });
// [이름, 주소, 누르기 전 할 일(선택), 누를 핀 선택자들(앞에서부터 보이는 첫 것), 카드 선택자들]
const CASES = [
  ['첫 화면 동 이름표', '/', null, ['.ex-lbl:not(.is-soft)'], ['.ex-card:not([hidden])']],
  // PC는 건물 핀을 누르면 판에 건물 이력이 열려요(설계도 2-2 '건물 이력 | 판 카드'), 폰은 카드 → 2026-12-07 점검에서 PC '카드 안 보임' 잘못 알림 고침
  ['전월세 건물 핀', '/rent/seoul/mapo-gu/망원동/', null, ['.kk-lf'], ['.mv-card:not([hidden])', '.leaflet-popup', '#rent-bld .bld-hist:not([hidden])', '.bld-hist:not([hidden])']],
  ['약국 핀', '/pharmacy/seoul/mapo-gu/', null, ['.kk-pl:not(.kk-plg)'], ['.mv-card:not([hidden])', '.leaflet-popup']],
  ['화장실 핀', '/toilet/seoul/mapo-gu/', null, ['.kk-pl:not(.kk-plg)'], ['.mv-card:not([hidden])', '.leaflet-popup']],
  ['공영주차장 핀', '/parking/seoul/mapo-gu/', null, ['.kk-pl:not(.kk-plg)'], ['.mv-card:not([hidden])', '.leaflet-popup']],
  ['임대·청약 핀', '/apply/', null, ['.ap-wrap .kk-lf'], ['.mv-card:not([hidden])', '.leaflet-popup']],
  ['동 화면 생활 가게 핀', '/kok/seoul/mapo-gu/망원동/', '생활 가게', ['.tp'], ['.tp-pop', '.leaflet-popup']],
  // 천·공원은 2026-12-07 합친 동네 지도부터 묶음 칩 '산책·운동' › 산책길(옛 '천·공원·볼거리' 칸은 없어져 늘 '보이는 핀 없음'이었음)
  ['동 화면 천·공원 핀', '/kok/seoul/mapo-gu/망원동/', '산책·운동', ['.tp-water', '.tp-park', '.tp'], ['.tp-pop', '.leaflet-popup']],
];
const SIZES = [{ n: 'pc', width: 1280, height: 800 }, { n: 'phone', width: 390, height: 844, isMobile: true, hasTouch: true }];
const STYLE = (el) => { const s = getComputedStyle(el); return { radius: s.borderRadius, bg: s.backgroundColor, font: s.fontFamily.split(',')[0], size: s.fontSize, shadow: s.boxShadow !== 'none' || s.filter !== 'none' }; };

const rows = [];
const b = await chromium.launch();
for (const sz of SIZES) {
  const ctx = await b.newContext({ viewport: { width: sz.width, height: sz.height }, isMobile: !!sz.isMobile, hasTouch: !!sz.hasTouch, deviceScaleFactor: 1 });
  for (const [name, path, pre, pins, cards] of CASES) {
    const p = await ctx.newPage();
    const row = { name, size: sz.n, path, ok: false };
    try {
      await p.goto(BASE + encodeURI(path), { waitUntil: 'networkidle', timeout: 120000 });
      await p.waitForTimeout(1500);
      // 누르기 전 할 일: 보이는 단추 글자로(지도 위 칩과 본문 칩 중 보이는 것)
      if (pre) { const l = p.getByRole('button', { name: pre }); const n = await l.count(); for (let i = 0; i < n; i++) if (await l.nth(i).isVisible().catch(() => false)) { await l.nth(i).click(); break; } await p.waitForTimeout(1800); }
      // 폰에서 목록 화면이면 지도 화면으로
      if (sz.n === 'phone') { const t = p.locator('#sh-toggle'); if (await t.isVisible().catch(() => false) && /지도/.test(await t.innerText().catch(() => '') + (await t.getAttribute('aria-label').catch(() => '') ?? ''))) { await t.click(); await p.waitForTimeout(800); } }
      let pin = null;
      // 묶음 핀이 아니라 낱개 핀이 보이게 확대(건물·장소 화면). 시·군·구 가운데에 핀이 없을 수 있어(폰 화장실·주차장이 늘 '보이는 핀 없음'이었음, 2026-12-07)
      // 화면 가운데에 가장 가까운 묶음 핀 자리로 가서 확대한다. 낱개 핀이 보일 때까지 몇 번
      if (!pre && path !== '/' && !path.startsWith('/apply/')) for (let k = 0; k < 5; k++) { // 임대·청약은 처음부터 낱개 핀(확대하면 핀이 화면 밖으로 나감)
        const more = await p.evaluate((sels) => { const m = (window).kkMap; if (!m) return false; const box = m.getContainer().getBoundingClientRect();
          const at = (e) => { const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, ok: r.width > 0 && r.x + r.width / 2 > box.left + 10 && r.x + r.width / 2 < box.right - 10 && r.y + r.height / 2 > box.top + 60 && r.y + r.height / 2 < box.bottom - 10 }; };
          if (m.getZoom() >= 17 && sels.some((s) => [...document.querySelectorAll(s)].some((e) => at(e).ok))) return false;
          const mid = { x: (box.left + box.right) / 2, y: (box.top + box.bottom) / 2 };
          const g = [...document.querySelectorAll('.kk-plg')].map(at).filter((c) => c.ok).sort((a, b) => Math.hypot(a.x - mid.x, a.y - mid.y) - Math.hypot(b.x - mid.x, b.y - mid.y))[0];
          if (g) { m.setView(m.containerPointToLatLng([g.x - box.left, g.y - box.top]), Math.min(19, Math.max(17, m.getZoom() + 1)), { animate: false }); return true; }
          if (m.getZoom() < 17) { m.setZoom(17, { animate: false }); return true; }
          return false; }, pins).catch(() => false);
        await p.waitForTimeout(1500);
        if (!more) break;
      }
      // 지도 칸 안에 실제로 보이는 핀(화면 밖·숨김 빼고, 위에 다른 것이 덮지 않은 것)
      for (const s of pins) {
        const i = await p.evaluate((sel) => { const m = document.getElementById('map-pane') ?? document.querySelector('.leaflet-container'); const mr = m?.getBoundingClientRect(); const xs = [...document.querySelectorAll(sel)];
          return xs.findIndex((e) => { const r = e.getBoundingClientRect(); if (!r.width || getComputedStyle(e).visibility === 'hidden' || (e.parentElement && getComputedStyle(e.parentElement).visibility === 'hidden')) return false; const cx = r.x + r.width / 2, cy = r.y + r.height / 2; if (mr && (cx < mr.left + 10 || cx > mr.right - 10 || cy < mr.top + 60 || cy > mr.bottom - 10)) return false; const t = document.elementFromPoint(cx, cy); return !!t && (e.contains(t) || t.contains(e)); }); }, s);
        if (i >= 0) { pin = p.locator(s).nth(i); break; }
      }
      if (!pin) { row.err = '보이는 핀 없음'; rows.push(row); await p.close(); continue; }
      const f = `${OUT}/${sz.n}-${rows.length}`;
      row.pin = await pin.evaluate(STYLE);
      await pin.screenshot({ path: `${f}-pin.png` }).catch(() => {});
      await pin.click({ timeout: 5000 });
      await p.waitForTimeout(1200);
      row.newTabs = ctx.pages().length - 1; // 누르자마자 새 창이 열리면 1 이상
      row.left = !p.url().startsWith(BASE + encodeURI(path).split('#')[0]) ? p.url() : null;
      let card = null;
      for (const s of cards) { const l = p.locator(s).first(); if (await l.isVisible().catch(() => false)) { card = l; break; } }
      if (card) { row.card = await card.evaluate(STYLE); const t = await card.evaluate((c) => { const e = c.querySelector('.mv-card-title') ?? c.querySelector('b, h2, h3, .tpc-n, strong'); return e ? getComputedStyle(e).fontSize : null; }).catch(() => null); /* 카드 제목 칸(.mv-card-title)을 먼저: 본문 굵은 글자(접수 날짜 등)를 제목으로 잘못 쟀음 */ row.card.title = t; await card.screenshot({ path: `${f}-card.png` }).catch(() => {}); }
      else row.err = '카드 안 보임';
      await p.screenshot({ path: `${f}-view.png` });
      row.img = f.slice(OUT.length + 1); row.ok = !!card && !row.left && !row.newTabs;
    } catch (e) { row.err = String(e).slice(0, 120); }
    rows.push(row);
    await p.close();
    for (const x of ctx.pages()) await x.close();
  }
  await ctx.close();
}
// 다른 값 찾기: 핀 글꼴·카드 모서리·카드 배경이 화면마다 같은지
const diff = (k, f) => { const v = new Set(rows.filter((r) => r[k]).map((r) => f(r[k]))); return v.size > 1 ? [...v] : null; };
const notes = [
  ['핀 글꼴', diff('pin', (s) => s.font)], ['카드 글꼴', diff('card', (s) => s.font)],
  ['카드 모서리', diff('card', (s) => s.radius)], ['카드 배경', diff('card', (s) => s.bg)], ['카드 제목 크기', diff('card', (s) => s.title)],
].filter(([, v]) => v);
const html = `<!doctype html><meta charset="utf-8"><style>body{font:13px system-ui;margin:16px;background:#f4f6f5}h1{font-size:18px}table{border-collapse:collapse;background:#fff}td,th{border:1px solid #dde;padding:6px;vertical-align:top}img{max-width:260px;max-height:200px;display:block}.bad{color:#b42318;font-weight:700}</style>
<h1>지도 핀·카드 모양 (${new Date().toISOString().slice(0, 10)})</h1>
${notes.length ? `<p class="bad">화면마다 다른 것: ${notes.map(([k, v]) => `${k} → ${v.join(' / ')}`).join(' · ')}</p>` : '<p>핀·카드 글꼴·모서리·배경이 모두 같아요.</p>'}
<table><tr><th>화면</th><th>크기</th><th>핀</th><th>카드</th><th>값</th></tr>${rows.map((r) => `<tr><td>${r.name}<br><small>${r.path}</small></td><td>${r.size}</td><td>${r.img ? `<img src="${r.img}-pin.png">` : ''}</td><td>${r.img ? `<img src="${r.img}-card.png">` : ''}</td><td>${r.err ? `<span class="bad">${r.err}</span><br>` : ''}${r.left ? `<span class="bad">다른 주소로 넘어감: ${r.left}</span><br>` : ''}${r.newTabs ? '<span class="bad">새 창 열림</span><br>' : ''}<small>${JSON.stringify({ pin: r.pin, card: r.card })}</small></td></tr>`).join('')}</table>`;
writeFileSync(`${OUT}/index.html`, html);
const sp = await (await b.newContext({ viewport: { width: 1200, height: 800 } })).newPage();
await sp.goto('file://' + process.cwd() + `/${OUT}/index.html`);
await sp.screenshot({ path: `${OUT}/sheet.png`, fullPage: true });
await b.close();
writeFileSync(`${OUT}/report.json`, JSON.stringify({ notes, rows }, null, 1));
// '보이는 핀 없음'은 그 자리에 핀이 없거나 화면이 목록으로 열린 것이라 알림만(실패로 세지 않음)
const bad = rows.filter((r) => !r.ok && r.err !== '보이는 핀 없음');
for (const r of rows.filter((r) => r.err === '보이는 핀 없음')) console.log(` △ ${r.size} ${r.name}: 보이는 핀 없음(건너뜀 — 확인 못 한 곳)`);
console.log(`핀·카드 ${rows.length}곳: 확인 ${rows.filter((r) => r.ok).length}곳, 문제 ${bad.length}곳, 건너뜀 ${rows.filter((r) => r.err === '보이는 핀 없음').length}곳${notes.length ? `, 다른 것 ${notes.map(([k]) => k).join('·')}` : ''}`);
for (const r of bad) console.log(` ✗ ${r.size} ${r.name}: ${r.err ?? ''}${r.left ? ` 넘어감 ${r.left}` : ''}${r.newTabs ? ' 새 창' : ''}`);
for (const [k, v] of notes) console.log(` △ ${k}: ${v.join(' / ')}`);
console.log(`한 장 보기: ${OUT}/sheet.png`);
process.exit(bad.length ? 1 : 0);
