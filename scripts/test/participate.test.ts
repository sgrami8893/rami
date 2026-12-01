// 동네 한 표·정보 확인 저장 계산(functions/lib/participate.ts). D1 대신 node:sqlite로 같은 SQL을 돌린다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { addVote, readVotes, addCheck, readCheck, flagged, isDong, isPlace, VOTE_MIN, _resetForTest, type D1Like } from '../../functions/lib/participate.ts';

const fakeD1 = (): D1Like => {
  const db = new DatabaseSync(':memory:');
  return { prepare: (sql: string) => ({ bind: (...v: unknown[]) => ({
    run: async () => db.prepare(sql).run(...(v as never[])),
    all: async <T,>() => ({ results: db.prepare(sql).all(...(v as never[])) as T[] }),
  }) }) };
};

test('입력 검사: 동 8자리, 장소 id는 영문·숫자만', () => {
  assert.ok(isDong('11440123'));
  assert.ok(!isDong('1144012') && !isDong("11440123' OR 1=1") && !isDong(11440123));
  assert.ok(isPlace('C1100001') && isPlace('wc-123_a'));
  assert.ok(!isPlace('a b') && !isPlace('') && !isPlace('x'.repeat(41)) && !isPlace('<script>'));
});

test('동네 한 표: 10명 전에는 %를 감추고 인원만', async () => {
  _resetForTest(); const db = fakeD1();
  for (let i = 0; i < VOTE_MIN - 1; i++) await addVote(db, '11440123', 'quiet', i % 3 ? 'y' : 'n');
  let r = await readVotes(db, '11440123');
  assert.deepEqual(r.quiet, { n: VOTE_MIN - 1, yes: null });
  assert.deepEqual(r.hill, { n: 0, yes: null });
  await addVote(db, '11440123', 'quiet', 'y');
  r = await readVotes(db, '11440123');
  assert.equal(r.quiet.n, VOTE_MIN);
  assert.equal(r.quiet.yes, 70); // 9명 중 '아니에요' 3명(0,3,6) → 10명 중 7명 그래요
  assert.equal((await readVotes(db, '11440124')).quiet.n, 0); // 다른 동과 섞이지 않음
});

test('정보 확인: 다르다는 사람이 3명 이상이고 있어요보다 많으면 확인 필요', async () => {
  _resetForTest(); const db = fakeD1();
  const t = Date.UTC(2026, 11, 1, 3);
  await addCheck(db, 'C1', 'pharmacy', 'ok', t - 10 * 864e5);
  await addCheck(db, 'C1', 'pharmacy', 'gone', t);
  await addCheck(db, 'C1', 'pharmacy', 'closed', t);
  let s = await readCheck(db, 'C1', t);
  assert.deepEqual(s, { okN: 1, okLast: '2026-11-21', bad: 2, flag: false });
  await addCheck(db, 'C1', 'pharmacy', 'moved', t);
  s = await readCheck(db, 'C1', t);
  assert.equal(s.flag, true);
  assert.equal((await flagged(db, t)).length, 1);
  // 90일이 지난 확인은 세지 않음
  assert.equal((await readCheck(db, 'C1', t + 120 * 864e5)).bad, 0);
});
