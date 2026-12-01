// 사이트 지킴이 판정 규칙 테스트(네트워크 없이)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseLocs, isSitemapXml, internalLinks, checkPage, leakedValues, countJson, weeklySlice, judgeSpeed, fingerprint, reportMarkdown } from '../lib/site-health.ts';

test('sitemap parsing', () => {
  const xml = '<?xml version="1.0"?><urlset><url><loc>https://a.kr/rent/</loc></url><url><loc> https://a.kr/x?a=1&amp;b=2 </loc></url></urlset>';
  assert.deepEqual(parseLocs(xml), ['https://a.kr/rent/', 'https://a.kr/x?a=1&b=2']);
  assert.ok(isSitemapXml(xml, 'urlset'));
  assert.ok(!isSitemapXml('<html>404</html>', 'urlset'));
  assert.ok(!isSitemapXml('<?xml version="1.0"?><urlset><url>', 'urlset')); // 잘림
});

test('internal links: same site only, no hash, no inline script text', () => {
  const html = `<a href="/rent/#top">a</a><a href="https://other.kr/">b</a><a href="mailto:x@y">c</a><img src="/og.png">
    <link rel="preconnect" href="/x/"><script>const s = '<a href="/fake/">';</script><script src="/_astro/a.js"></script><a href='../up/'>d</a>`;
  assert.deepEqual(internalLinks(html, 'https://a.kr/guide/b/').sort(), ['https://a.kr/_astro/a.js', 'https://a.kr/guide/up/', 'https://a.kr/og.png', 'https://a.kr/rent/']);
});

test('page checks find empty and leaked values, not normal text', () => {
  const body = '<p>' + '전월세 실거래 시세를 동네별로 보여 줘요. '.repeat(10) + '</p>';
  assert.deepEqual(checkPage(`<title>t</title><h1>h</h1>${body}`, '/a/'), []);
  assert.equal(checkPage(`<title></title><h1>h</h1>${body}`, '/a/').length, 1);
  assert.match(checkPage('<title>t</title><h1>h</h1><p>짧음</p>', '/a/')[0], /거의 빈 화면/);
  assert.deepEqual(leakedValues('보증금 undefined원 · NaN㎡ · null건 · [object Object]'), ['undefined', 'NaN', 'null', '[object Object]']);
  assert.deepEqual(leakedValues('Nancy null 값 없음 undefinedness'), []);
  assert.match(checkPage(`<title>t</title><h1>h</h1>${body}<script>let a = undefined;</script>`, '/a/').join(), /^$/);
  assert.match(checkPage(`<title>t</title><h1>h</h1>${body}<a href="/rent/undefined/">x</a>`, '/a/')[0], /링크 주소/);
});

test('json counts', () => {
  assert.equal(countJson([1, 2, 3]), 3);
  assert.equal(countJson({ type: 'FeatureCollection', features: [{}, {}] }), 2);
  assert.equal(countJson({ low: 30, sgg: { a: ['x', 'y'], b: ['z'] } }), 4);
  assert.equal(countJson({}), 0);
});

test('weekly slice covers every url once over the cycle', () => {
  const urls = Array.from({ length: 25 }, (_, i) => `u${i}`);
  const seen = new Set<string>();
  const { weeks } = weeklySlice(urls, 10, 0);
  assert.equal(weeks, 3);
  for (let w = 0; w < weeks; w++) weeklySlice(urls, 10, w * 7 * 864e5).pick.forEach((u) => seen.add(u));
  assert.equal(seen.size, 25);
});

test('speed: one slow week is ignored, two in a row are reported, very slow is immediate', () => {
  const w1 = judgeSpeed('/', { ms: 400, kb: 200 });
  assert.equal(w1.problems.length, 0);
  const w2 = judgeSpeed('/', { ms: 1500, kb: 200 }, w1.state);
  assert.equal(w2.problems.length, 0);
  assert.equal(w2.state.baseMs, 400);
  const w3 = judgeSpeed('/', { ms: 1600, kb: 200 }, w2.state);
  assert.match(w3.problems[0].text, /2주째 느려요/);
  const back = judgeSpeed('/', { ms: 420, kb: 200 }, w3.state);
  assert.equal(back.problems.length, 0);
  assert.equal(back.state.slowWeeks, 0);
  assert.equal(judgeSpeed('/', { ms: 5000, kb: 200 }).problems.length, 1);
  assert.match(judgeSpeed('/', { ms: 400, kb: 600 }, w1.state).problems[0].text, /무거워졌어요/);
});

test('fingerprint ignores order and wording, report groups by kind', () => {
  const a = [{ key: 'x', kind: 'link' as const, text: '1' }, { key: 'y', kind: 'data' as const, text: '2' }];
  assert.equal(fingerprint(a), fingerprint([...a].reverse().map((p) => ({ ...p, text: '바뀐 문장' }))));
  assert.notEqual(fingerprint(a), fingerprint(a.slice(1)));
  const md = reportMarkdown({ site: 'https://a.kr', problems: a, notes: [], stats: [] });
  assert.match(md, /2가지 문제/);
  assert.match(md, /### 깨진 링크 \(1\)/);
  assert.match(reportMarkdown({ site: 's', problems: [], notes: [], stats: [] }), /문제 없어요/);
});
