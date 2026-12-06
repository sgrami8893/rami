// 나라 전세대출 이자 계산(src/lib/loan.ts): 표 칸·한도·우대 상한·하한이 맞고, 판정 말이 없다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calcLoan, cellRate, cutSum, mainProduct, won, manWon, LOAN, cutsFor } from '../../src/lib/loan.ts';

test('금리표 모양: 소득 칸 × 보증금 칸, 하한 이상', () => {
  for (const p of LOAN.products) {
    assert.equal(p.rates.length, p.incomes.length, p.id);
    for (const r of p.rates) { assert.equal(r.length, p.deps.length, p.id); for (const v of r) assert.ok(v >= LOAN.floor && v < 10, `${p.id} ${v}`); }
    assert.ok(p.ratio > 0 && p.ratio <= 1 && p.limit > 0 && p.maxDep >= p.deps[p.deps.length - 1] - 1);
  }
});

test('청년 2천~4천, 보증금 1억 9천 → 2.5%, 1억 5천(한도), 한 달 약 31만', () => {
  const c = calcLoan(19000, 'y', 4000);
  assert.ok(c.ok);
  if (!c.ok) return;
  assert.equal(c.rate, 2.5); assert.equal(c.loan, 15000); assert.equal(c.own, 4000);
  assert.equal(manWon(c.monthly), '약 31만 원');
});

test('버팀목: 보증금 80% 아니라 70%, 한도 1억 2천', () => {
  const c = calcLoan(10000, 'o', 2000);
  assert.ok(c.ok && c.loan === 7000 && c.rate === 2.6);
  const big = calcLoan(25000, 'o', 4000);
  assert.ok(big.ok && big.loan === 12000 && big.rate === 2.9);
});

test('보증금 넘거나 소득 넘으면 숫자 대신 까닭', () => {
  assert.equal(calcLoan(35000, 'y', 2000).ok, false);
  assert.equal(calcLoan(19000, 'o', 7500).ok, false);
  assert.equal(calcLoan(19000, 'n', 7500).ok, true);
  assert.equal(calcLoan(19000, 'y', 6000).ok, true);
});

test('우대: 자녀는 하나만, 합계 0.5%p 상한(다자녀 0.7은 그대로), 하한 1%', () => {
  const y = mainProduct('y');
  const cs = cutsFor(y, '2026-12-01');
  assert.ok(cs.some((c) => c.id === 'ectr'));
  assert.ok(!cutsFor(y, '2027-01-01').some((c) => c.id === 'ectr'), '기한 지난 전자계약 우대는 빠짐');
  const pick = (...ids: string[]) => LOAN.cuts.filter((c) => ids.includes(c.id));
  assert.equal(cutSum(pick('sme', 'u25', 'ectr')), 0.5);
  assert.equal(cutSum(pick('kid1', 'kid3')), 0.7);
  const c = calcLoan(4000, 'y', 2000, ['sme', 'u25', 'kid3'], '2026-12-01');
  assert.ok(c.ok && c.rate === Math.max(LOAN.floor, Math.round((cellRate(y, 2000, 4000)! - 0.7) * 100) / 100));
});

test('금액 글', () => {
  assert.equal(won(15000), '1억 5,000만'); assert.equal(won(4000), '4,000만'); assert.equal(won(12000), '1억 2,000만'); assert.equal(won(30000), '3억'); assert.equal(won(3500), '3,500만');
});

test('은행 상품 이름·판정 말이 자료에 없다', () => {
  const s = JSON.stringify(LOAN);
  for (const w of ['추천', '유리', '불리', '최저 금리', '은행 순위']) assert.ok(!s.includes(w), w);
  assert.ok(LOAN.local.every((l) => l.url.startsWith('https://')));
});
