import { test } from 'node:test';
import assert from 'node:assert/strict';
import { naverLand, isPhoneUA } from '../../src/lib/naver-land.ts';

test('폰은 m.land 모바일 주소, PC는 new.land', () => {
  assert.equal(naverLand(0, 37.556, 126.905, true), 'https://m.land.naver.com/map/37.55600:126.90500:18/VL/B1:B2');
  assert.equal(naverLand(1, 37.556, 126.905, true), 'https://m.land.naver.com/map/37.55600:126.90500:18/OPST/B1:B2');
  assert.equal(naverLand(2, 37.556, 126.905, false), 'https://new.land.naver.com/complexes?ms=37.55600,126.90500,18&a=APT&e=RETAIL');
});
test('폰 판별', () => {
  assert.ok(isPhoneUA('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)', 5));
  assert.ok(isPhoneUA('Mozilla/5.0 (Linux; Android 14; SM-S918N) Mobile', 5));
  assert.ok(isPhoneUA('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5));
  assert.ok(!isPhoneUA('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130', 0));
  assert.ok(!isPhoneUA('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 0));
});
