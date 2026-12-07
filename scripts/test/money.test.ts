// 금액 글자 한 곳(2026-12-07 전체 점검: '만'·'천' 빠짐이 여러 파일의 따로 만든 함수에서 되풀이됐다).
// src/lib/money.ts 함수가 맞는지, 그리고 '만원 → 억·만' 함수를 다른 파일에 새로 만들지 않는지 지킨다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { won, wonOr, eok, easy, wol } from '../../src/lib/money.ts';

test('정확한 금액 won', () => {
  assert.equal(won(15000), '1억 5,000만');
  assert.equal(won(10500), '1억 500만'); // '1억 500'(만 빠짐)이 아니게
  assert.equal(won(30000), '3억');
  assert.equal(won(4000), '4,000만');
  assert.equal(won(500), '500만');
  assert.equal(won(0), '0만');
  assert.equal(won(77000), '7억 7,000만'); // '7억 7천' 아님
  assert.equal(won(12345.6), '1억 2,346만');
  assert.equal(wonOr(null), '–');
  assert.equal(wonOr(undefined, '-'), '-');
  assert.equal(wonOr(9500), '9,500만');
});

test('짧은 금액 eok · 쉬운 금액 easy · 월세 wol', () => {
  assert.equal(eok(15000), '1.5억');
  assert.equal(eok(17049), '1.7억');
  assert.equal(eok(9500), '9,500만');
  assert.equal(eok(10000), '1억');
  assert.equal(easy(18000), '1억 8천');
  assert.equal(easy(9000), '9천');
  assert.equal(easy(500), '500만');
  assert.equal(easy(20000), '2억');
  assert.equal(wol(5000, 70), '5,000/70만');
  assert.equal(wol(17000, 250), '1.7억/250만'); // 끝에 '만'
});

const ROOT = join(import.meta.dirname, '..', '..');
const walk = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? (f === 'data' ? [] : walk(p)) : /\.(ts|astro)$/.test(f) ? [p] : []; });

test("'만원 → 억·만' 글자 함수는 money.ts 밖에 새로 만들지 않는다", () => {
  const bad: string[] = [];
  // 억 단위를 직접 나누는 모양: Math.floor(v / 10000) … '억' 또는 Math.round(v / 1000) / 10 … '억'
  const re = /(Math\.floor\(\s*\w+\s*\/\s*10000\s*\)|Math\.round\(\s*\w+\s*\/\s*1000\s*\)\s*\/\s*10)[^\n]{0,80}억/;
  for (const f of walk(join(ROOT, 'src'))) {
    if (f.endsWith(join('lib', 'money.ts'))) continue;
    const s = readFileSync(f, 'utf8');
    for (const [i, line] of s.split('\n').entries()) if (re.test(line)) bad.push(`${f.slice(ROOT.length + 1)}:${i + 1}`);
  }
  assert.deepEqual(bad, [], '금액 글자는 src/lib/money.ts 함수(won·eok·easy·wol)로 만들어요');
});
