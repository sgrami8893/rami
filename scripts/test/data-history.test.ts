import { test } from 'node:test';
import assert from 'node:assert/strict';
import { serialize, toWrite } from '../data-history.ts';

test('한 줄에 한 곳, 다시 읽으면 같은 값', () => {
  const sec = { cols: ['곳', 'n'], note: 'x', rows: [['a', 1], ['b', null]] };
  const t = serialize(sec);
  assert.equal(t.split('\n').length, 5);
  assert.deepEqual(JSON.parse(t), sec);
  const obj = { at: '2026-12-02', note: 'y', data: { 1: [[2, 3]], 2: [] } };
  assert.deepEqual(JSON.parse(serialize(obj)), obj);
});

test('같은 내용은 건너뛰고, 건물 요약은 달마다 한 번', () => {
  const idx = { about: '', dates: {}, sections: { rent: { last: '2026-12-06', hash: 'h1', note: '' }, bld: { last: '2026-12-06', hash: 'b1', note: '' } } };
  assert.deepEqual(toWrite(idx, '2026-12-13', { rent: 'h1', bld: 'b2', day: 'd1' }), ['day']);
  assert.deepEqual(toWrite(idx, '2026-12-13', { rent: 'h2', bld: 'b2' }), ['rent']);
  assert.deepEqual(toWrite(idx, '2027-01-03', { rent: 'h1', bld: 'b2' }), ['bld']);
});
