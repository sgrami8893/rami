// 넓이는 평 먼저(2026-12-05 사용자 '면적도 m2 보다는 평을 우선으로 쓰고싶어', 설계도 3-7).
// 글자 모양은 src/lib/pyeong.ts 한 곳에서만 만든다: 3.3058을 다른 파일에 쓰거나 옛 꼴('59㎡·18평')이 다시 들어오면 막는다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { py, m2Of, m2py, m2pyHtml, m2pySay, rangePy, decadePy, bigPy, bandPy, bandPyShort, AREA_BAND_PY } from '../../src/lib/pyeong.ts';

test('평 먼저 글자', () => {
  assert.equal(py(59), 18); assert.equal(py(84), 25); assert.equal(m2Of(18), 60);
  assert.equal(m2py(59), '18평(59㎡)');
  assert.equal(m2py(1234), '373평(1,234㎡)');
  assert.equal(m2pyHtml(59), '18평<small class="kk-m2">(59㎡)</small>');
  assert.equal(m2pySay(59), '약 18평, 59제곱미터');
  assert.equal(rangePy(40, 60), '12~18평(40~60㎡)');
  assert.equal(rangePy(0, 20), '6평 이하(20㎡)');
  assert.equal(rangePy(85, null), '26평 넘게(85㎡)');
  assert.equal(decadePy(20), '6~9평(20㎡대)');
  assert.equal(decadePy(20, false), '6~9평');
  assert.equal(bigPy(12_000), '약 3,600평(1.2만㎡)');
  assert.equal(bandPy('40~60㎡'), '12~18평(40~60㎡)');
  assert.equal(bandPy('85㎡ 초과'), '26평 넘게(85㎡)');
  assert.equal(bandPy('그 밖'), '그 밖');
  assert.equal(bandPyShort('20㎡ 이하'), '6↓');
  assert.equal(bandPyShort('85㎡ 초과'), '26↑');
  assert.deepEqual(AREA_BAND_PY, ['6평 이하(20㎡)', '6~12평(20~40㎡)', '12~18평(40~60㎡)', '18~26평(60~85㎡)', '26평 넘게(85㎡)']);
});

const ROOT = join(import.meta.dirname, '..', '..');
const walk = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? (f === 'data' ? [] : walk(p)) : /\.(ts|astro|md)$/.test(f) ? [p] : []; });

test('3.3058과 옛 꼴은 pyeong.ts 밖에 없다', () => {
  const bad: string[] = [];
  for (const f of walk(join(ROOT, 'src'))) {
    if (f.endsWith(join('lib', 'pyeong.ts'))) continue;
    const s = readFileSync(f, 'utf8');
    if (/3\.305/.test(s)) bad.push(`${f}: 3.3058은 pyeong.ts 함수로`);
    if (/\d㎡·\d+평|㎡ · \d+(~\d+)?평/.test(s)) bad.push(`${f}: 옛 꼴 '59㎡·18평' → '18평(59㎡)'`);
    if (/㎡당/.test(s.replace(/\/\/.*$/gm, '').replace(/^\s*(\*|\/\*).*$/gm, ''))) bad.push(`${f}: '㎡당' → '평당'`);
  }
  assert.deepEqual(bad, []);
});
