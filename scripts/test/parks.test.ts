import { test } from 'node:test';
import assert from 'node:assert/strict';
import { keepPark, ringArea, nearPark, flatRing, type ParkRow } from '../lib/parks.ts';
import type { LL } from '../lib/streams.ts';

test('걷는 공원만', () => {
  assert.equal(keepPark('망원한강공원', 500000), true);
  assert.equal(keepPark('솔빛어린이공원', 5000), false);
  assert.equal(keepPark('작은공원', 1200), false);
  assert.equal(keepPark('', 90000), false);
});
test('넓이·가운데·경계 거리', () => {
  // 약 111m × 88m 네모(위도 37.5)
  const r: LL[] = [[37.5, 127], [37.5, 127.001], [37.501, 127.001], [37.501, 127], [37.5, 127]];
  const { a, c } = ringArea(r);
  assert.ok(a > 9000 && a < 10000, String(a));
  assert.ok(Math.abs(c[0] - 37.5005) < 1e-6 && Math.abs(c[1] - 127.0005) < 1e-6);
  const p: ParkRow = ['네모공원', c[0], c[1], a, flatRing(r, 1)];
  assert.equal(nearPark([37.5005, 127.0005], p).d, 0); // 안
  const out = nearPark([37.5005, 127.003], p); // 동쪽 약 177m
  assert.ok(out.d > 170 && out.d < 185, String(out.d));
});
