// 화면 글자 검사 규칙(scripts/lib/built-rules.ts): 오늘 찾은 버그 글자는 걸리고, 멀쩡한 글자는 안 걸리는지
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RULES, visibleText, listDups } from '../lib/built-rules.ts';

const hit = (id: string, s: string) => { const r = RULES.find((x) => x.id === id)!; return [...s.matchAll(r.re)].filter((m) => !r.skip?.(m, s)).length > 0; };

test('걸려야 하는 글자', () => {
  assert.ok(hit('js-word', '월세 NaN만'));
  assert.ok(hit('js-word', '역까지 undefined분'));
  assert.ok(hit('zero-min', '걸어서 0분'));
  assert.ok(hit('same-range', '자차 1~1분'));
  assert.ok(hit('same-range', '5~3분'));
  for (const s of ['25:00까지', '23:.00', '17:300', '09:5 열어요']) assert.ok(hit('bad-clock', s), s);
  assert.ok(hit('zero-hour', '~새벽 0시30분'));
  assert.ok(hit('empty-paren', '시세()'));
  assert.ok(hit('dot-dot', '역 5분 · · 빨래방'));
  assert.ok(hit('no-man', '보증금 3,000 / 월세 60'));
  assert.ok(hit('fact-judge', '알고 보면\n살기 좋은 동네예요\n수도권 동 3곳만 그래요'));
  assert.ok(hit('fact-judge', '알고 보면\n걸어서 5분 안에 카페가 88곳 있어요\n수도권 동 3곳만 그래요 옆 동 북수동 월세 50만 ›'));
  assert.ok(hit('rank-one', '수도권 1,281개 동 가운데 1번째로 많아요'));
});

test('멀쩡한 글자는 안 걸림', () => {
  for (const [id, s] of [['zero-min', '걸어서 10분 · 30분'], ['same-range', '자차 20~30분'], ['bad-clock', '09:00~18:30 · 2025.12'], ['bad-clock', '새벽 1:02'], ['zero-hour', '밤 12:42'], ['js-word', 'nullable 아님 annul'], ['no-man', '월세 60만 · 보증금 1억 · 월세 10% · 월세 3건'], ['dot-dot', '역 5분 · 빨래방 3분'], ['fact-judge', '알고 보면\n걸어서 5분 안에 카페가 88곳 있어요\n수도권 동 3곳만 그래요 옆 동 북수동 걸어서 5분 안에 카페가 47곳 있어요 ›\n망원동 구경\n내 월세와 견주기'], ['rank-one', '11번째로 많아요 · 21번째로']] as const) assert.equal(hit(id, s), false, `${id}: ${s}`);
});

test('보이는 글자만 뽑음', () => {
  const t = visibleText('<p>월세 <b>60</b>만</p><script>var x = undefined;</script><!-- NaN --><li>a</li>');
  assert.match(t, /월세 60\s*만/);
  assert.doesNotMatch(t, /undefined|NaN/);
});

test('같은 목록 중복 줄', () => {
  assert.deepEqual(listDups('<ul><li>서교동 공중화장실</li><li>서교동 공중화장실</li></ul>'), ['서교동 공중화장실']);
  assert.deepEqual(listDups('<ul><li>서교동 공중화장실</li><li>망원동 공중화장실</li></ul>'), []);
});
