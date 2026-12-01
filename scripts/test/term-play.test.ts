// ⓘ 만져 보기 막대 값(src/lib/term-play.ts): 한가운데 막대가 실제 시세(중위값)와 같아야 한다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { playPoints, PLAY_MAX } from '../../src/lib/term-play.ts';

const d = { n: 42, min: 15000, p10: 17000, p25: 20000, median: 24000, p75: 28000, p90: 33000, max: 42000 };

test('막대 수는 홀수이고 최대 15개, 가운데 = 중위값', () => {
  const p = playPoints(d)!;
  assert.equal(p.values.length, PLAY_MAX);
  assert.equal(p.values[(p.values.length - 1) / 2], d.median);
  assert.equal(p.values[0], d.min);
  assert.equal(p.values.at(-1), d.max);
  assert.ok(p.drawn);
  for (let i = 1; i < p.values.length; i++) assert.ok(p.values[i] >= p.values[i - 1]);
});

test('거래가 짝수 건이면 하나 줄여 홀수로, 거래가 적으면 만들지 않음', () => {
  const p = playPoints({ ...d, n: 8 })!;
  assert.equal(p.values.length, 7);
  assert.equal(p.drawn, true);
  assert.equal(playPoints({ ...d, n: 4 }), null);
  const q = playPoints({ ...d, n: 9, p10: undefined, p90: undefined })!;
  assert.equal(q.values.length, 9);
  assert.equal(q.drawn, false);
  assert.equal(q.values[4], d.median);
});
