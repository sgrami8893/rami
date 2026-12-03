import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { countOf, newDeals, mergeNew, toRow, KEEP_DAYS, type NewFile } from '../lib/rent-new.ts';
import type { Deal } from '../lib/rent.ts';

const deal = (o: Partial<Deal> = {}): Deal => ({ type: 'villa', code: '11440', dong: '망원동', ym: '2026-11', deposit: 1000, monthly: 62, area: 27.4, buildYear: 2010, renewal: 'new', usedRight: null, jibun: '1-1', bname: '가', ...o });

test('전날보다 늘어난 줄만 새 계약', () => {
  const a = deal(), b = deal({ deposit: 2000 });
  const prev = countOf([a, a]);
  assert.equal(newDeals(prev, [a, a]).length, 0);
  assert.deepEqual(newDeals(prev, [a, a, a, b]).map((d) => d.deposit), [1000, 2000]);
  assert.equal(newDeals(undefined, [a, b]).length, 2, '이 달을 처음 받으면 모두 새 계약');
  assert.equal(newDeals(prev, [a]).length, 0, '줄어든 건 무시');
});

test('줄에는 층·지번·계약일 없이 넓이는 10㎡ 단위', () => {
  const r = toRow(deal({ renewal: 'renew' }), '2026-12-03');
  assert.deepEqual(r, [261203, 0, 20, 1000, 62, 2611, 1]);
  assert.ok(!JSON.stringify(r).includes('1-1'));
});

test('8일 넘은 날은 버리고 오늘 줄을 앞에', () => {
  let f: NewFile | null = null;
  for (let i = 0; i < 10; i++) {
    const day = `2026-12-${String(i + 1).padStart(2, '0')}`;
    f = mergeNew(f, { 'seoul/mapo-gu/망원동': [toRow(deal(), day)] }, day, day, i === 0);
  }
  const rows = f!.d['seoul/mapo-gu/망원동'];
  assert.equal(rows.length, KEEP_DAYS);
  assert.equal(rows[0][0], 261210);
  assert.equal(f!.since, '2026-12-01');
  assert.equal(Object.keys(f!.days).length, KEEP_DAYS);
  // 같은 날 다시 돌리면 그날 새로 생긴 것만 이어 붙음
  const again = mergeNew(f, { 'seoul/mapo-gu/망원동': [toRow(deal({ deposit: 5 }), '2026-12-10')] }, '2026-12-10', 'x', false);
  assert.equal(again.d['seoul/mapo-gu/망원동'].length, KEEP_DAYS + 1);
  assert.equal(again.days['261210'], 2);
});

test('rent-new.json 모양(있으면)', () => {
  const p = 'src/data/rent-new.json';
  if (!existsSync(p)) return;
  const f = JSON.parse(readFileSync(p, 'utf8')) as NewFile;
  assert.equal(f.v, 1);
  for (const [k, rows] of Object.entries(f.d)) {
    assert.match(k, /^(seoul|gyeonggi|incheon)\/[a-z0-9-]+\/.+$/);
    for (const r of rows) { assert.equal(r.length, 7); assert.equal(r[2] % 10, 0); }
  }
});
