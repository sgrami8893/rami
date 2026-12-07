// 어디나 있는 것 빼기(2026-12-07 사용자 전체 점검 결정 3번, 점검 C-9): 흔한 종류(src/lib/common.ts COMMON_NOW)가
// 하루 카드·담은 동네 나란히·동네 찾기 '중요한 것' 설명에 다시 들어오지 않게. 첫 화면 이름표·알고 보면은 scripts/check/spread.mjs가 실제 자료로 본다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { COMMON_NOW, isCommon } from '../../src/lib/common.ts';
import { PRI } from '../lib/kok-pri.ts';

const NAMES = Object.values(COMMON_NOW);
/** 주석 줄·줄 끝 주석을 뺀 코드 */
const code = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8').split('\n').filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l)).map((l) => l.replace(/\s\/\/ .*$/, '')).join('\n');

test('흔함 판정: 사람 75% 넘게가 10분 안이면 흔함', () => {
  assert.equal(isCommon([[3, 1000], [8, 1000], [12, 500]]), true);
  assert.equal(isCommon([[3, 1000], [14, 1000]]), false);
  assert.equal(isCommon([[null, 1000], [5, 100]]), false); // 사람 300명 안 되는 동은 안 셈
});

test('동네 찾기 중요한 것 설명에 흔한 종류 없음', () => {
  for (const p of PRI) for (const n of NAMES) assert.ok(!p.s.includes(n) && !p.n.includes(n), `${p.n}: ${p.s}에 ${n}`);
});

test('하루 카드에 생활 편의 줄 없음(흔한 종류 글자 없음)', () => {
  const s = code('src/lib/dong-day.ts');
  const rows = s.slice(s.indexOf('const rows: DayRow[]'), s.indexOf('].filter((x): x is DayRow'));
  assert.ok(rows.length > 100);
  assert.ok(!rows.includes("'pm'") && !rows.includes('생활 편의'));
  for (const n of NAMES) assert.ok(!rows.includes(n), `하루 카드 줄에 ${n}`);
  const seo = s.slice(s.indexOf('export function daySeo'));
  for (const n of NAMES) assert.ok(!seo.includes(n), `검색 소개 글에 ${n}`);
});

test('담은 동네 나란히에 흔한 종류·약국 지금 여는 곳 줄 없음', () => {
  const s = code('src/scripts/kok-page.ts');
  const L = s.slice(s.indexOf('const lines = (): Line[]'), s.indexOf('const plainT'));
  assert.ok(L.length > 500);
  for (const n of [...NAMES, '약국']) assert.ok(!new RegExp(`l: '${n}'`).test(L), `나란히 줄 ${n}`);
  assert.ok(!L.includes('지금 여는 곳'));
});

test('막차 시각은 밤 12:49 한 모양(0:47 꼴 없음)', () => {
  for (const p of ['src/lib/home-traits.ts', 'src/scripts/map/explore.ts', 'src/scripts/kok-page.ts', 'src/lib/dong-day.ts']) {
    const s = code(p);
    assert.ok(!/clock\([^)]*\)\.replace\(\/\^밤/.test(s), `${p}: '밤 ' 떼기`);
    assert.ok(!/% 24\}:\$\{String/.test(s), `${p}: 0:47 꼴`);
  }
});
