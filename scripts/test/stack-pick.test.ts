// 같은 자리 묶음 펼치기(2026-12-07 사용자 "같은자리 두곳은 내가 지도에서도 선택하게") — 펼친 핀 이름 줄이기 규칙
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shortNames } from '../../src/scripts/map/stack-pick.ts';

test('앞부분이 같은 긴 이름은 서로 다른 뒷부분만', () => {
  assert.deepEqual(shortNames(['옥수파크힐스101동~116동', '옥수파크힐스117동~125동']), ['101동~116동', '117동~125동']);
  assert.deepEqual(shortNames(['북서울자이폴라리스', '북서울자이폴라리스(2단지)', '북서울자이폴라리스(3단지)']), ['북서울자이폴라리스', '2단지', '3단지']);
});
test('짧은 이름은 그대로, 다른 긴 이름은 10자에서 …', () => {
  assert.deepEqual(shortNames(['중앙하이츠104동', '중앙하이츠101동']), ['중앙하이츠104동', '중앙하이츠101동']);
  assert.deepEqual(shortNames(['신내역 프라디움 더 테라스', '다른건물']), ['신내역 프라디움 …', '다른건물']);
});
test('지도 파일에서 같은 자리 묶음은 목록으로 넘기지 않고 펼친다', async () => {
  const { readFileSync } = await import('node:fs');
  const rent = readFileSync(new URL('../../src/scripts/map/rent.ts', import.meta.url), 'utf8');
  assert.ok(rent.includes('if (!one) { pickStack(g.items, m); return; }'), 'rent.ts 같은 자리 묶음 누름이 펼치기로 가지 않음');
  assert.ok(!/sendBld\(g\.items, false\)/.test(rent), 'rent.ts가 같은 자리 묶음을 다시 목록으로 보냄');
  const pub = readFileSync(new URL('../../src/scripts/map/pubrent.ts', import.meta.url), 'utf8');
  assert.ok(pub.includes('openStack('), 'pubrent.ts 같은 자리 단지 펼치기 없음');
  const ap = readFileSync(new URL('../../src/scripts/map/apply.ts', import.meta.url), 'utf8');
  assert.ok(ap.includes('openStack('), 'apply.ts 같은 자리 공고 펼치기 없음');
  assert.ok(!/0\.0012 \* n/.test(ap), 'apply.ts가 같은 자리 핀을 다시 옆으로 벌림(실제와 다른 자리)');
});
