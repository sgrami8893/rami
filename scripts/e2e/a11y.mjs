// 웹 접근성 자동 점검(KWCAG 2.2, 2026-12-01 사용자 "웹접근성 고려해줘"). 항목별 상태는 docs/accessibility.md.
// 폰(375)·PC(1280)에서 대표 화면을 열고 사람 대신 확인한다:
//  ① axe-core(WCAG 2.2 A·AA 규칙) 위반 0(누르는 크기는 ⑤에서 KWCAG 기준으로 본다: axe는 접힌 시트 끝이 아래 메뉴 줄에 가린 것도 '작다'고 셈)  ← 1.1.1 대체 텍스트, 1.3.1 표, 1.4.3 명도 대비, 2.5.3 레이블과 네임, 3.3.2 레이블, 4.1.1 마크업 등
//  ② 기본 언어 lang="ko"(3.1.1), 제목이 있고 화면마다 다름(2.4.2)
//  ③ 첫 Tab이 '본문 바로가기'이고 #main으로 감(2.4.1)
//  ④ Tab으로 돌며 초점이 늘 보이고(테·그림자), 화면 밖·다른 요소 밑에 숨지 않음(2.1.1·2.1.2)
//  ⑤ 누르는 것 24×24px 이상(2.1.3, 글 속 링크 제외)
//  ⑥ 자동 재생 소리·움직임 없음, 자동 새로 고침 없음, 양수 tabindex·accesskey 없음(1.4.2·2.2.1·2.1.4·3.2.1)
// 쓰는 법: npm run build && npm run preview(다른 창) → node scripts/e2e/a11y.mjs  (BASE=주소, PAGES=쉼표 목록으로 바꿀 수 있음)
// 필요: playwright, axe-core. 저장소 의존성에는 넣지 않았다(PR 검사에서 --no-save로 설치). 결과: 콘솔 요약 + scripts/e2e/out/a11y.json, 문제 있으면 상태 코드 1.
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
const req = createRequire(import.meta.url);
const paths = [process.cwd(), ...(process.env.NODE_PATH ?? '').split(':').filter(Boolean)];
const { chromium } = req(req.resolve('playwright', { paths }));
const AXE = readFileSync(req.resolve('axe-core/axe.min.js', { paths }), 'utf8');

const BASE = process.env.BASE ?? 'http://localhost:4321';
const PAGES = (process.env.PAGES ?? [
  '/', '/rent/', '/rent/seoul/', '/rent/seoul/mapo-gu/', '/rent/seoul/mapo-gu/망원동/', '/rent/move/',
  '/kok/', '/kok/seoul/mapo-gu/망원동/', '/parking/', '/parking/seoul/mapo-gu/', '/muin/', '/muin/seoul/gangnam-gu/',
  '/pharmacy/', '/toilet/', '/guide/', '/muin/guide/', '/about/', '/privacy/', '/contact/', '/없는-페이지/',
].join(',')).split(',');
const SIZES = [{ name: '폰', width: 375, height: 780, isMobile: true, hasTouch: true }, { name: 'PC', width: 1280, height: 800 }];
const TABS = Number(process.env.TABS ?? 80);
const issues = [];
const add = (size, path, kind, detail) => issues.push({ size, path, kind, detail });
const titles = new Map();

const b = await chromium.launch();
for (const s of SIZES) {
  const ctx = await b.newContext({ viewport: { width: s.width, height: s.height }, isMobile: !!s.isMobile, hasTouch: !!s.hasTouch, locale: 'ko-KR', reducedMotion: 'no-preference' });
  for (const path of PAGES) {
    const page = await ctx.newPage();
    const r = await page.goto(BASE + encodeURI(path), { waitUntil: 'networkidle' }).catch((e) => { add(s.name, path, '열기 실패', String(e).slice(0, 120)); return null; });
    if (!r) { await page.close(); continue; }
    // 지도 화면은 처음 맞추는 움직임(확대·이동)이 끝날 때까지 기다린다
    await page.waitForTimeout(2500);
    await page.waitForFunction(() => !window.kkMap || !window.kkMap._animatingZoom && !window.kkMap._panAnim?._inProgress, null, { timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(400);

    // ① axe
    await page.addScriptTag({ content: AXE });
    const axe = await page.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] }, rules: { 'target-size': { enabled: false } } }))
      .violations.map((v) => `${v.id} ${v.nodes.length}곳: ${v.nodes[0].target.join(' ')} ${(v.nodes[0].failureSummary ?? '').split('\n')[1] ?? ''}`.slice(0, 220)));
    for (const v of axe) add(s.name, path, 'axe', v);

    // ②⑤⑥ 문서 전체
    const doc = await page.evaluate((phone) => {
      const o = { lang: document.documentElement.lang, title: document.title.trim(), small: [], bad: [] };
      if (document.querySelector('meta[http-equiv="refresh" i]')) o.bad.push('자동 새로 고침(meta refresh)');
      if (document.querySelector('audio[autoplay], video[autoplay]:not([muted]), marquee, blink')) o.bad.push('자동 재생 소리·움직임');
      if (document.querySelector('[accesskey]')) o.bad.push('accesskey(문자 단축키)');
      const pos = [...document.querySelectorAll('[tabindex]')].filter((e) => +e.getAttribute('tabindex') > 0);
      if (pos.length) o.bad.push(`양수 tabindex ${pos.length}곳`);
      const vp = document.querySelector('meta[name=viewport]')?.content ?? '';
      if (/user-scalable\s*=\s*(no|0)|maximum-scale\s*=\s*1(\.0)?\b/.test(vp)) o.bad.push('확대 막음(viewport)');
      const min = phone ? 24 : 17; // KWCAG 2.1.3: 폰 24×24, PC 17×17(대각선 6mm)
      for (const el of document.querySelectorAll('a[href], button, [role="button"], [role="tab"], input:not([type="hidden"]), select, summary')) {
        if (el.closest('[hidden], [inert], [aria-hidden="true"], details:not([open]) > :not(summary)') || el.matches('.sr-only')) continue;
        if (el.closest('.leaflet-container') && !el.closest('.leaflet-control')) continue; // 지도 위 가격·핀은 ④에서 본다
        const r = el.getBoundingClientRect(); const cs = getComputedStyle(el);
        if (!r.width || !r.height || cs.visibility === 'hidden' || r.bottom < 0 || r.top > innerHeight * 4) continue;
        if (el.type === 'radio' || el.type === 'checkbox') { const l = el.closest('label') ?? (el.id && document.querySelector(`label[for="${el.id}"]`)); if (l) continue; }
        if (el.tagName === 'A' && cs.display === 'inline') continue; // 문장 속 링크는 예외
        if (r.width < min || r.height < min) o.small.push(`${el.tagName.toLowerCase()}${el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/)[0] : ''} "${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 16)}" ${Math.round(r.width)}×${Math.round(r.height)}`);
      }
      o.small = [...new Set(o.small)].slice(0, 8);
      return o;
    }, !!s.isMobile);
    if (doc.lang !== 'ko') add(s.name, path, '언어', `lang="${doc.lang}"`);
    if (!doc.title) add(s.name, path, '제목', '제목 없음');
    else if (s.name === 'PC') { if (titles.has(doc.title)) add(s.name, path, '제목', `${titles.get(doc.title)}와 같음: ${doc.title}`); titles.set(doc.title, path); }
    for (const x of doc.bad) add(s.name, path, '금지', x);
    for (const x of doc.small) add(s.name, path, '누르는 크기', x);

    // ③④ 키보드
    await page.evaluate(() => { document.activeElement?.blur?.(); scrollTo(0, 0); });
    const seen = new Set();
    for (let i = 0; i < TABS; i++) {
      await page.keyboard.press('Tab');
      await page.waitForTimeout(i === 0 ? 50 : 20);
      const probe = () => page.evaluate(() => {
        const e = document.activeElement;
        if (!e || e === document.body || e === document.documentElement) return null;
        const kid = e.firstElementChild;
        let r = e.getBoundingClientRect();
        if ((!r.width || !r.height) && kid) r = kid.getBoundingClientRect();
        const has = (el) => { if (!el) return false; const c = getComputedStyle(el); return (c.outlineStyle !== 'none' && parseFloat(c.outlineWidth) > 0) || (c.boxShadow && c.boxShadow !== 'none'); };
        // 초점 표시: 자신, 첫 자식(지도 핀), 감싼 상자(:focus-within 링), 이어진 label
        let ring = has(e) || has(kid);
        for (let p = e.parentElement, n = 0; !ring && p && n < 3; p = p.parentElement, n++) ring = has(p);
        if (!ring && e.id) ring = has(document.querySelector(`label[for="${e.id}"]`));
        // 보이는 부분(화면과 겹친 칸)의 가운데로 본다: 화면보다 큰 요소도 일부가 보이면 된다
        const vl = Math.max(r.left, 0), vr = Math.min(r.right, innerWidth), vt = Math.max(r.top, 0), vb = Math.min(r.bottom, innerHeight);
        const inView = r.width > 0 && vr - vl > 2 && vb - vt > 2;
        const x = (vl + vr) / 2, y = (vt + vb) / 2;
        const hit = inView ? document.elementFromPoint(x, y) : null;
        const lab = e.id ? document.querySelector(`label[for="${e.id}"]`) : e.closest('label');
        const covered = inView && hit && !(e.contains(hit) || hit.contains(e) || (lab && (lab.contains(hit) || hit.contains(lab))));
        const nm = (e.getAttribute('aria-label') || e.textContent || e.getAttribute('placeholder') || e.tagName).trim().replace(/\s+/g, ' ').slice(0, 30);
        return { dbg: `ti=${e.getAttribute('tabindex')} r=${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.width)}x${Math.round(r.height)} vis=${getComputedStyle(kid ?? e).visibility} sheet=${document.documentElement.dataset.sheet} z=${window.kkMap?.getZoom()} sc=${window.kkMap?.getContainer().scrollLeft},${window.kkMap?.getContainer().scrollTop} mp=${document.querySelector(".leaflet-map-pane")?.style.transform}`, marker: e.classList.contains('leaflet-marker-icon'), key: e.tagName + '|' + nm + '|' + Math.round(r.left) + ',' + Math.round(r.top), nm, href: e.getAttribute('href'), ring, inView, covered: covered ? (hit.className?.baseVal ?? hit.className ?? hit.tagName).toString().slice(0, 40) : '' };
      });
      let f = await probe();
      // 시트가 접히거나 펼쳐지는 중(약 0.24초)이면 움직임이 끝난 뒤 다시 본다
      if (f && (!f.inView || f.covered)) { await page.waitForTimeout(400); f = await probe(); }
      // 지도가 지역을 따라 다시 그리는 중이면(처음 몇 초) 한 번 더 기다린다
      if (f && (!f.inView || f.covered) && f.marker) { await page.waitForTimeout(1200); f = await probe(); }
      if (!f) continue;
      if (i === 0 && !(f.nm === '본문 바로가기' && f.href === '#main')) add(s.name, path, '건너뛰기', `첫 Tab이 '${f.nm}'`);
      if (seen.has(f.key)) break; seen.add(f.key);
      if (f.marker) await page.waitForTimeout(250); // 핀에 초점이 가면 지도가 그쪽으로 조금 움직인다(Leaflet autoPanOnFocus) → 사람처럼 잠깐 쉬고 다음 Tab
      if (!f.ring) add(s.name, path, '초점 안 보임', f.nm);
      if (!f.inView) add(s.name, path, '초점 화면 밖', f.nm + (process.env.DEBUG ? ' ' + f.dbg : ''));
      else if (f.covered) add(s.name, path, '초점 가려짐', `${f.nm} ← ${f.covered}` + (process.env.DEBUG ? ' ' + f.dbg : ''));
    }
    await page.close();
  }
  await ctx.close();
}
await b.close();

mkdirSync('scripts/e2e/out', { recursive: true });
writeFileSync('scripts/e2e/out/a11y.json', JSON.stringify(issues, null, 1));
const by = Map.groupBy ? Map.groupBy(issues, (x) => x.kind) : new Map();
console.log(`접근성 점검: 화면 ${PAGES.length}개 × ${SIZES.length}크기, 문제 ${issues.length}건`);
for (const [k, xs] of by) { console.log(`\n■ ${k} ${xs.length}건`); for (const x of xs.slice(0, 12)) console.log(`  [${x.size}] ${x.path}  ${x.detail}`); }
if (process.env.GITHUB_STEP_SUMMARY) {
  const md = [`### 웹 접근성 점검(KWCAG 2.2): 문제 ${issues.length}건`, '', ...(issues.length ? ['| 크기 | 화면 | 종류 | 내용 |', '|---|---|---|---|', ...issues.slice(0, 80).map((x) => `| ${x.size} | ${x.path} | ${x.kind} | ${String(x.detail).replace(/\|/g, '\\|')} |`)] : ['모두 통과했어요.'])];
  writeFileSync(process.env.GITHUB_STEP_SUMMARY, md.join('\n') + '\n', { flag: 'a' });
}
process.exit(issues.length ? 1 : 0);
