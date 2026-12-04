// 설계도 같이 고치기 규칙: 화면 파일만 바꾸면 걸리고, 설계도를 같이 고치거나 [설계도 무관]이면 통과
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkBlueprint } from '../lib/blueprint-rule.ts';

test('화면 파일만 바꾸면 걸려요', () => {
  assert.equal(checkBlueprint(['src/components/v2/RentAnswer.astro'], '').ok, false);
  assert.equal(checkBlueprint(['src/scripts/rent-bld.ts', 'README.md'], null).ok, false);
});
test('설계도를 같이 고치면 통과', () => {
  assert.equal(checkBlueprint(['src/pages/index.astro', 'docs/blueprint.md'], '').ok, true);
});
test('[설계도 무관] 표시면 통과', () => {
  assert.equal(checkBlueprint(['src/styles/global.css'], '오타 고침 [설계도 무관]').ok, true);
});
test('화면 파일이 아니면 상관없어요', () => {
  assert.equal(checkBlueprint(['docs/full-check.md', 'src/data/x.json', 'scripts/fetch-rent.ts', '.github/workflows/a.yml'], '').ok, true);
});
