// 내 계약 만기 달력(src/lib/lease.ts): 6개월 전~2개월 전 날짜, 지금 단계, 달 끝 처리, .ics 모양
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addMonths, leasePlan, leaseIcs, isYmd, dot } from '../../src/lib/lease.ts';

test('달 끝: 5월 31일의 2·3·6개월 전', () => {
  assert.equal(addMonths('2027-05-31', -2), '2027-03-31');
  assert.equal(addMonths('2027-05-31', -3), '2027-02-28');
  assert.equal(addMonths('2028-05-31', -3), '2028-02-29');
  assert.equal(addMonths('2027-05-31', -6), '2026-11-30');
  assert.equal(addMonths('2026-12-15', 2), '2027-02-15');
});

test('단계: 전·기간 안·조용한 때·끝남', () => {
  const end = '2027-05-31';
  assert.equal(leasePlan(end, '2026-11-29').phase, 'before');
  assert.equal(leasePlan(end, '2026-11-30').phase, 'window');
  assert.equal(leasePlan(end, '2027-03-31').phase, 'window');
  assert.equal(leasePlan(end, '2027-04-01').phase, 'quiet');
  assert.equal(leasePlan(end, '2027-06-01').phase, 'ended');
  const p = leasePlan(end, '2026-12-04');
  assert.equal(p.open, '2026-11-30'); assert.equal(p.close, '2027-03-31'); assert.equal(p.monthsLeft, 6);
});

test('입력 검사와 표시', () => {
  assert.ok(isYmd('2027-02-28')); assert.ok(!isYmd('2027-02-30')); assert.ok(!isYmd('2027-5-1')); assert.ok(!isYmd(null));
  assert.equal(dot('2027-03-01'), '2027.3.1');
});

test('.ics: 일정 3개, CRLF, 하루짜리', () => {
  const s = leaseIcs(leasePlan('2027-05-31', '2026-12-04'), '20261204T000000Z');
  assert.equal(s.match(/BEGIN:VEVENT/g)?.length, 3);
  assert.ok(s.includes('\r\n')); assert.ok(!/[^\r]\n/.test(s));
  assert.ok(s.includes('DTSTART;VALUE=DATE:20261130') && s.includes('DTEND;VALUE=DATE:20261201'));
  assert.ok(s.includes('DTSTART;VALUE=DATE:20270531') && s.includes('DTEND;VALUE=DATE:20270601'));
});
