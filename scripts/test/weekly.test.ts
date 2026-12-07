// 매주 월요일 숫자(scripts/lib/weekly.ts): 주 경계(한국 날짜)와 한 줄 글
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lastWeeks, kstStartIso, sumKok, sumKokSteps, report, delta, perDay } from '../lib/weekly.ts';

test('월요일 아침(한국)에 돌리면 지난주 월~일과 그 전 주를 고른다', () => {
  const t = Date.parse('2026-12-07T00:13:00Z'); // 12/7(월) 09:13 KST
  assert.deepEqual(lastWeeks(t), { last: { from: '2026-11-30', to: '2026-12-06' }, prev: { from: '2026-11-23', to: '2026-11-29' } });
  // 일요일 밤 UTC = 월요일 새벽 KST
  assert.deepEqual(lastWeeks(Date.parse('2026-12-06T22:13:00Z')).last, { from: '2026-11-30', to: '2026-12-06' });
  assert.equal(kstStartIso('2026-11-30'), '2026-11-29T15:00:00.000Z');
});

test('동네 찾기 날짜별 개수를 주마다 더한다', () => {
  const days = [{ day: '2026-12-06', n: { open: 4, list: 2 } }, { day: '2026-11-30', n: { open: 1, list: 0 } }, { day: '2026-11-29', n: { open: 3, list: 1 } }, { day: '2026-12-07', n: { open: 9, list: 9 } }];
  assert.deepEqual(sumKok(days, { from: '2026-11-30', to: '2026-12-06' }), { open: 5, list: 2 });
  assert.deepEqual(sumKok(days, { from: '2026-11-23', to: '2026-11-29' }), { open: 3, list: 1 });
  const st = sumKokSteps(days, { from: '2026-11-30', to: '2026-12-06' });
  assert.equal(st.open, 5); assert.equal(st.list, 2); assert.equal(st.cand, 0);
});

test('한 줄 요약: 있는 숫자는 전주와 비교, 없는 건 연결 전 + 볼 곳 링크', () => {
  const weeks = lastWeeks(Date.parse('2026-12-07T00:13:00Z'));
  const r = report({ weeks, visits: { last: { visits: 70, views: 200 }, prev: { visits: 35, views: 90 } }, google: { last: null, prev: null, note: '구글 키 없음' }, kok: { last: { open: 10, list: 4 }, prev: { open: 6, list: 2 } }, index: { submitted: 3000, checked: 200, indexed: 50 } });
  assert.equal(r.line, '지난주(11/30~12/6) 하루 방문 10번 (전주 5번) · 구글 검색 연결 전 · 구글 색인 약 25% · 동네 찾기 끝까지 4번 (전주 2번)');
  assert.match(r.md, /search-console/); assert.match(r.md, /searchadvisor/); assert.match(r.md, /40%/);
  assert.equal(delta(5, 3), '▲2'); assert.equal(delta(3, 5), '▼2'); assert.equal(delta(3, 3), '같음'); assert.equal(delta(3, null), '');
  assert.equal(perDay(10), '1.4');
});

test('손님 화면 오류: 주마다 더해 한 줄(많은 것 셋), 없으면 연결 전', async () => {
  const { sumErrs, report: rep } = await import('../lib/weekly.ts');
  const wk = { last: { from: '2026-11-30', to: '2026-12-06' }, prev: { from: '2026-11-23', to: '2026-11-29' } };
  const days = [{ day: '2026-12-01', n: { 'TypeError.rent.ours': 3, 'other.home.outside': 1 } }, { day: '2026-12-05', n: { 'TypeError.rent.ours': 2 } }, { day: '2026-11-25', n: { 'load.kok.ours': 1 } }];
  const a = sumErrs(days, wk.last);
  assert.equal(a.total, 6);
  assert.deepEqual(a.top[0], ['TypeError.rent.ours', 5]);
  const base = { weeks: wk, visits: { last: null, prev: null }, google: { last: null, prev: null }, kok: { last: null, prev: null } };
  const md = rep({ ...base, errs: { last: a, prev: sumErrs(days, wk.prev) } }).md;
  assert.match(md, /화면 오류.*6번.*TypeError · 집값 · 우리 코드 5/);
  assert.match(rep({ ...base, errs: { last: null, prev: null, note: '운영자 키 없음' } }).md, /화면 오류.*연결 전|화면 오류.*못 가져와요/);
});
