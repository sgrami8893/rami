// 손님 화면 오류 세기(2026-12-07 자동화 7): 화면 쪽 분류(src/scripts/err-count.ts)와 서버 저장(functions/lib/errs.ts, functions/api/err.ts)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { classify, pageGroup } from '../../src/scripts/err-count.ts';
import { ERR_KINDS, ERR_PAGES, ERR_SRC, isErrKey, addErr, readErrs, topErrs, _resetForTest } from '../../functions/lib/errs.ts';
import { onRequestPost, onRequestGet } from '../../functions/api/err.ts';
import type { D1Like } from '../../functions/lib/participate.ts';

const fakeD1 = (): D1Like => {
  const db = new DatabaseSync(':memory:');
  return { prepare: (sql: string) => ({ bind: (...v: unknown[]) => ({
    run: async () => db.prepare(sql).run(...(v as never[])),
    all: async <T,>() => ({ results: db.prepare(sql).all(...(v as never[])) as T[] }),
  }) }) };
};
const T = Date.UTC(2026, 11, 7, 3);
const O = 'https://dongnekokkok.kr';

test('주소는 첫 칸 묶음으로만(동 이름·건물 번호·# 뒤는 버림)', () => {
  assert.equal(pageGroup('/'), 'home');
  assert.equal(pageGroup('/kok/seoul/mapo-gu/망원동/'), 'kok');
  assert.equal(pageGroup('/rent/seoul/'), 'rent');
  assert.equal(pageGroup('/apply/'), 'apply');
  assert.equal(pageGroup('/guide/first/3/'), 'guide');
  assert.equal(pageGroup('/what/'), 'other');
});

test('오류 종류: 이름만, 메시지 글자는 버림', () => {
  const e = (error: unknown, filename = `${O}/_astro/a.js`, message = '') => ({ error, filename, message });
  assert.equal(classify(e(new TypeError('x of 37.55,126.9')), '/rent/', O), 'TypeError.rent.ours');
  assert.equal(classify(e(new ReferenceError('kk')), '/', O), 'ReferenceError.home.ours');
  assert.equal(classify(e(null, 'https://oapi.map.naver.com/maps.js', 'Script error.'), '/', O), 'other.home.outside');
  assert.equal(classify(e(new TypeError('Failed to fetch dynamically imported module: /_astro/x.js')), '/kok/', O), 'load.kok.ours');
  assert.equal(classify({ reason: new Error('boom') }, '/my/', O), 'promise.my.ours');
  class Weird extends Error { name = 'MyCustom'; }
  assert.equal(classify(e(new Weird('z')), '/apply/', O), 'other.apply.ours');
  for (const k of ['TypeError.rent.ours', 'other.home.outside', 'load.kok.ours', 'promise.my.ours']) assert.ok(isErrKey(k), k);
});

test('서버는 정해 둔 칸 조합만 받는다(위치·글자 못 들어옴)', () => {
  assert.equal(ERR_KINDS.length * ERR_PAGES.length * ERR_SRC.length > 0, true);
  assert.ok(!isErrKey('TypeError.rent.ours.extra'));
  assert.ok(!isErrKey('37.5.126.9'));
  assert.ok(!isErrKey("TypeError.rent.ours' OR 1=1"));
  assert.ok(!isErrKey(5));
});

test('날짜별로 세고 많이 난 순서', async () => {
  _resetForTest(); const db = fakeD1();
  for (let i = 0; i < 4; i++) await addErr(db, 'TypeError.rent.ours', T);
  await addErr(db, 'other.home.outside', T);
  await addErr(db, 'TypeError.rent.ours', T - 864e5);
  await addErr(db, 'TypeError.rent.ours', T - 40 * 864e5);
  const r = await readErrs(db, 30, T);
  assert.equal(r.total, 6);
  assert.equal(r.days.length, 2);
  assert.deepEqual(topErrs(r.byKey, 1), [['TypeError.rent.ours', 5]]);
});

test('API: 같은 사이트에서 온 정해진 칸만 받고, 보기는 운영자 키', async () => {
  _resetForTest(); const db = fakeD1();
  const env = { KK_DB: db, CHECK_ADMIN_KEY: 'k'.repeat(24) };
  const post = (body: string, origin = O) => onRequestPost({ request: new Request(`${O}/api/err`, { method: 'POST', body, headers: { origin } }), env });
  assert.equal((await post('{"k":"TypeError.rent.ours"}')).status, 204);
  assert.equal((await post('{"k":"lat=37.5"}')).status, 400);
  assert.equal((await post('{"k":"TypeError.rent.ours"}', 'https://evil.example')).status, 403);
  assert.equal((await onRequestPost({ request: new Request(`${O}/api/err`, { method: 'POST', body: '{}' }), env: {} })).status, 503);
  const get = (key?: string) => onRequestGet({ request: new Request(`${O}/api/err?days=7`, { headers: key ? { 'x-kk-key': key } : {} }), env });
  assert.equal((await get()).status, 403);
  const j = await (await get(env.CHECK_ADMIN_KEY)).json() as { total: number };
  assert.equal(j.total, 1);
});

test('화면 쪽: 정해 둔 곳으로 칸 이름 하나만 보내고, 한 번 들어와 다섯 번까지만', () => {
  const f = readFileSync('src/scripts/err-count.ts', 'utf8');
  assert.match(f, /sendBeacon\('\/api\/err', JSON\.stringify\(\{ k \}\)\)/);
  assert.ok(!/\.message\b[^;]*sendBeacon|stack/.test(f.replace(/\/\/.*$/gm, '')), '메시지·스택을 보내면 안 돼요');
  assert.match(f, /MAX = 5/);
});
