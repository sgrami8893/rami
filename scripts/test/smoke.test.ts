// 배포 뒤 확인(스모크) 판정 규칙 테스트 — 브라우저 없이 결과만 넣어 본다
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SMOKE_PAGES, judge, stillBroken, smokeReport, type PageResult } from '../lib/smoke.ts';

const ok = (path: string, device: 'PC' | '폰' = 'PC', over: Partial<PageResult> = {}): PageResult => {
  const spec = SMOKE_PAGES.find((p) => p.path === path)!;
  return { path, device, status: 200, textLen: 900, errors: [], ms: 3000, map: spec.map ? { made: true, base: 'naver', marks: 12 } : undefined, ...over };
};
const all = () => SMOKE_PAGES.flatMap((p) => [ok(p.path, 'PC'), ok(p.path, '폰')]);

test('주요 화면 목록: 첫 화면·전월세·동 화면·임대·집 공부가 들어 있다', () => {
  const paths = SMOKE_PAGES.map((p) => p.path);
  for (const p of ['/', '/rent/', '/apply/', '/guide/']) assert.ok(paths.includes(p), p);
  assert.ok(paths.some((p) => p.startsWith('/kok/') && p.split('/').length > 4), '동 화면 하나');
});

test('모두 정상이면 깨진 것도 살펴볼 것도 없다', () => {
  const j = judge(all());
  assert.deepEqual(j.breaks, []);
  assert.deepEqual(j.warns, []);
});

test('안 열리는 화면·빈 화면·지도 없음·핀 없음은 깨짐(되돌릴 이유)', () => {
  const r = all();
  r[0] = ok('/', 'PC', { status: 500 });
  r[2] = ok('/rent/', 'PC', { textLen: 10 });
  r[3] = ok('/rent/', '폰', { map: { made: false, base: '', marks: 0 } });
  r[4] = ok(SMOKE_PAGES[2].path, 'PC', { map: { made: true, base: 'naver', marks: 0 } });
  const keys = judge(r).breaks.map((b) => b.key);
  assert.ok(keys.includes('status:/:PC'));
  assert.ok(keys.includes('empty:/rent/:PC'));
  assert.ok(keys.includes('nomap:/rent/:폰'));
  assert.ok(keys.includes(`nopins:${SMOKE_PAGES[2].path}:PC`));
});

test('핀이 없어도 되는 화면(담은 곳처럼 비어 시작)은 핀 0개가 문제 아님', () => {
  const free = SMOKE_PAGES.find((p) => p.map && !p.needMarks);
  if (!free) return;
  const r = all().map((x) => (x.path === free.path ? { ...x, map: { made: true, base: 'naver', marks: 0 } } : x));
  assert.deepEqual(judge(r).breaks, []);
});

test('네이버 대신 예비 지도·JS 오류·느림은 살펴볼 것(되돌리지 않음)', () => {
  const r = all();
  r[0] = ok('/', 'PC', { map: { made: true, base: 'backup', marks: 9 }, errors: ['TypeError: x is undefined'] });
  r[1] = ok('/', '폰', { ms: 40000 });
  const j = judge(r);
  assert.deepEqual(j.breaks, []);
  const keys = j.warns.map((w) => w.key);
  assert.ok(keys.includes('base:/:PC'));
  assert.ok(keys.includes('js:/:PC'));
  assert.ok(keys.includes('slow:/:폰'));
});

test('같은 JS 오류가 여러 화면에 나도 한 줄로 묶는다', () => {
  const r = all().map((x) => ({ ...x, errors: ['ReferenceError: kk is not defined'] }));
  const js = judge(r).warns.filter((w) => w.key.startsWith('js:'));
  assert.equal(js.length, 1);
  assert.match(js[0].text, /화면 \d+곳/);
});

test('되돌리기는 두 번 다 같은 곳이 깨졌을 때만(한 번 튀는 건 무시)', () => {
  const a = judge([ok('/', 'PC', { status: 502 }), ok('/rent/', 'PC', { textLen: 0 })]).breaks;
  const b = judge([ok('/', 'PC'), ok('/rent/', 'PC', { textLen: 0 })]).breaks;
  assert.deepEqual(stillBroken(a, b).map((x) => x.key), ['empty:/rent/:PC']);
  assert.deepEqual(stillBroken(a, []), []);
});

test('보고서는 쉬운 말 + 깨짐/살펴볼 것 나눠 적기', () => {
  const j = judge([ok('/', 'PC', { status: 404 }), ok('/rent/', '폰', { errors: ['Error: boom'] })]);
  const md = smokeReport({ site: 'https://dongnekokkok.kr', ...j, checked: 2 });
  assert.match(md, /깨진 곳 1/);
  assert.match(md, /살펴볼 것 1/);
  assert.match(md, /없는 페이지\(404\)/);
  assert.ok(!/undefined|NaN/.test(md));
});

test('확인할 화면이 코드에 다 있다(화면 주소를 바꾸면 SMOKE_PAGES도 같이 — 안 그러면 배포 뒤 404로 되돌림)', async () => {
  const { existsSync, readdirSync } = await import('node:fs');
  // Astro 주소 규칙: 고정 이름 > [이름] > [...이름](나머지 전부)
  const found = (dir: string, parts: string[]): boolean => {
    if (!existsSync(dir)) return false;
    const names = readdirSync(dir);
    if (names.some((n) => /^\[\.\.\..+\]\.astro$/.test(n))) return true;
    if (!parts.length) return names.includes('index.astro');
    const [h, ...rest] = parts;
    if (!rest.length && names.includes(`${h}.astro`)) return true;
    if (names.includes(h) && found(`${dir}/${h}`, rest)) return true;
    return names.filter((n) => /^\[[^.].*\]$/.test(n)).some((n) => found(`${dir}/${n}`, rest)) || (!rest.length && names.some((n) => /^\[[^.].*\]\.astro$/.test(n)));
  };
  for (const { path } of SMOKE_PAGES) assert.ok(found('src/pages', path.split('/').filter(Boolean)), `${path}: 화면 파일이 없어요`);
});
