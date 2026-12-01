// 처음 집 구하는 10걸음(src/lib/first-steps.ts): 칸 이름이 겹치지 않고, 칸마다 문제·출처가 있으며 생활 가이드 주소와 부딪히지 않는다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STEPS, GROUPS } from '../../src/lib/first-steps.ts';
import { LIFE_GUIDES } from '../../src/lib/guides-life.ts';

test('10칸, 이름이 겹치지 않고 모두 묶음에 속함', () => {
  assert.equal(STEPS.length, 10);
  assert.equal(new Set(STEPS.map((s) => s.slug)).size, STEPS.length);
  for (const s of STEPS) assert.ok(GROUPS.some((g) => g.key === s.group), s.slug);
  assert.ok(!LIFE_GUIDES.some((g) => g.slug === 'first'), '생활 가이드 글 주소 first와 겹침');
});

test('칸마다 O/X 하나와 출처가 있고, 판정 말이 없다', () => {
  for (const s of STEPS) {
    assert.ok(s.ox.q.endsWith('?'), s.slug);
    assert.ok(s.sources.length > 0, s.slug);
    const text = [s.title, s.lead, ...s.facts, s.ox.why].join(' ');
    assert.doesNotMatch(text, /위험(해요|한 동네)|안전(해요|한 집)|추천해요/, s.slug);
  }
});
