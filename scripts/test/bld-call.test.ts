// 건물 정보 받기 되풀이·쉬기(2026-12-07 전체 점검: 빈 응답 4번이면 매일 빨간불이던 일)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { callApi, Quota, THROTTLE_WAIT, MAX_DELAY, type CallState, type CallDeps } from '../lib/bld-call.ts';
import { parsePage } from '../lib/parking-api.ts';

const OK = JSON.stringify({ response: { header: { resultCode: '00' }, body: { items: { item: [{ a: 1 }] }, totalCount: 1 } } });
const mk = (bodies: (string | [number, string])[]) => {
  const waits: number[] = [];
  let i = 0;
  const d: CallDeps = {
    fetch: async () => { const b = bodies[Math.min(i++, bodies.length - 1)]; const [status, text] = Array.isArray(b) ? b : [200, b]; return { status, text: async () => text }; },
    sleep: async (ms) => { waits.push(ms); },
    parse: parsePage,
  };
  const st: CallState = { calls: 0, maxCalls: 19000, delay: 120, throttled: 0 };
  return { d, st, waits };
};

test('빈 응답이 계속되면 30·60·120초 쉬고, 빨간불(Error)이 아니라 Quota로 끝난다', async () => {
  const { d, st, waits } = mk(['', '', '', '']);
  await assert.rejects(callApi('getBrTitleInfo', 'u', st, d), (e) => e instanceof Quota && /빈 응답 4번/.test((e as Error).message));
  assert.deepEqual(waits, THROTTLE_WAIT);
  assert.equal(st.calls, 4);
  assert.equal(st.throttled, 4);
  assert.ok(st.delay > 120 && st.delay <= MAX_DELAY, '남은 호출 간격을 늘림');
});

test('JSON 아닌 응답도 같은 길로(길게 쉼), 다시 되면 값을 돌려주고 간격은 늘어 있다', async () => {
  const { d, st, waits } = mk(['Unexpected errors', OK]);
  const p = await callApi('getBrTitleInfo', 'u', st, d);
  assert.equal(p.items.length, 1);
  assert.deepEqual(waits, [30_000]);
  assert.equal(st.delay, 1000);
});

test('HTTP 500은 예전처럼 짧게 쉬고 4번이면 오류', async () => {
  const { d, st, waits } = mk([[500, 'x']]);
  await assert.rejects(callApi('op', 'u', st, d), (e) => !(e instanceof Quota) && /4번 실패: HTTP 500/.test((e as Error).message));
  assert.deepEqual(waits, [2000, 4000, 8000]);
});

test('HTTP 429 4번, 한도 초과(22), 호출 상한은 Quota', async () => {
  { const { d, st } = mk([[429, '']]); await assert.rejects(callApi('op', 'u', st, d), Quota); }
  { const { d, st } = mk([JSON.stringify({ response: { header: { resultCode: '22', resultMsg: 'LIMITED_NUMBER_OF_SERVICE_REQUESTS_EXCEEDS_ERROR' } } })]); await assert.rejects(callApi('op', 'u', st, d), /한도 초과/); }
  { const { d, st } = mk([OK]); st.calls = st.maxCalls; await assert.rejects(callApi('op', 'u', st, d), /호출 상한/); }
});
