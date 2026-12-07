// '내 집값, 이 동에서 어디쯤?' 셈(src/lib/rank-core.ts)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rankOf, histOf, monthOf, bandIdx, RANK_MIN } from '../../src/lib/rank-core.ts';

test('rankOf: 낮은·같은·높은 건수를 더하면 전체', () => {
  const xs = [10, 20, 20, 30, 40, 50, 60, 70, 80, 90, 100];
  const r = rankOf(xs, 20)!;
  assert.deepEqual([r.below, r.same, r.above, r.n], [1, 2, 8, 11]);
  assert.equal(r.at, 2);
  const hi = rankOf(xs, 999)!; assert.deepEqual([hi.below, hi.same, hi.above, hi.at, hi.per], [11, 0, 0, 11, 100]);
  const lo = rankOf(xs, 1)!; assert.deepEqual([lo.below, lo.same, lo.above, lo.at, lo.per], [0, 0, 11, 1, 1]);
  const mid = rankOf(xs, 45)!; assert.deepEqual([mid.below, mid.same, mid.above, mid.at], [5, 0, 6, 6]);
});
test('rankOf: 계약이 적으면 자리를 말하지 않는다', () => {
  assert.equal(rankOf(Array.from({ length: RANK_MIN - 1 }, (_, i) => i), 3), null);
  assert.ok(rankOf(Array.from({ length: RANK_MIN }, (_, i) => i), 3));
});
test('histOf: 칸 합은 전체, 내 칸은 범위 안', () => {
  const xs = Array.from({ length: 200 }, (_, i) => 30 + (i % 50)).sort((a, b) => a - b);
  for (const v of [0, 30, 55, 79, 500]) {
    const h = histOf(xs, v);
    assert.equal(h.bins.reduce((a, b) => a + b, 0), xs.length);
    assert.ok(h.me >= 0 && h.me < h.bins.length);
  }
  assert.equal(histOf(xs, 0).me, 0);
  assert.equal(histOf(xs, 500).me, 13);
  assert.doesNotThrow(() => histOf(Array.from({ length: 12 }, () => 50), 50)); // 모두 같은 값
});
test('monthOf·bandIdx', () => {
  assert.equal(monthOf(1000, 60, 5.25), 64);
  assert.equal(monthOf(0, 45, 5.25), 45);
  assert.deepEqual([20, 20.1, 40, 59.9, 85, 85.1].map(bandIdx), [0, 1, 1, 2, 3, 4]);
});
