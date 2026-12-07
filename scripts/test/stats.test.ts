// 동네 찾기 단계 세기(functions/lib/stats.ts, functions/api/ev.ts). D1 대신 node:sqlite로 같은 SQL을 돌린다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { addEv, readFunnel, isEv, EV_KEYS, FUNNEL, _resetForTest } from '../../functions/lib/stats.ts';
import { EV_KEYS as SCREEN_KEYS } from '../../src/scripts/funnel.ts';
import { onRequestPost, onRequestGet } from '../../functions/api/ev.ts';
import type { D1Like } from '../../functions/lib/participate.ts';

const fakeD1 = (): D1Like => {
  const db = new DatabaseSync(':memory:');
  return { prepare: (sql: string) => ({ bind: (...v: unknown[]) => ({
    run: async () => db.prepare(sql).run(...(v as never[])),
    all: async <T,>() => ({ results: db.prepare(sql).all(...(v as never[])) as T[] }),
  }) }) };
};
const T = Date.UTC(2026, 11, 2, 3); // 2026-12-02 12:00 KST

test('화면과 서버의 단계 이름이 같다', () => {
  assert.deepEqual([...SCREEN_KEYS].sort(), [...EV_KEYS].sort());
  assert.ok(isEv('open') && isEv('list') && !isEv('x') && !isEv("open' OR 1=1") && !isEv(1));
});

test('날짜별로 세고, 시작한 사람 중 몇 %인지 낸다', async () => {
  _resetForTest(); const db = fakeD1();
  for (let i = 0; i < 10; i++) await addEv(db, 'open', T);
  for (let i = 0; i < 6; i++) await addEv(db, 'to', T);
  for (let i = 0; i < 3; i++) await addEv(db, 'list', T);
  await addEv(db, 'open', T - 864e5);
  await addEv(db, 'link', T);
  await addEv(db, 'open', T - 40 * 864e5); // 30일 밖
  const r = await readFunnel(db, 30, T);
  assert.equal(r.to, '2026-12-02');
  assert.equal(r.total.open, 11);
  assert.equal(r.total.link, 1);
  assert.equal(r.rate.list, 27.3); // 3/11
  assert.equal(r.rate.open, 100);
  assert.equal(r.days.length, 2);
  assert.equal(r.days[0].day, '2026-12-02');
  assert.equal(r.days[0].n.open, 10);
  assert.equal(FUNNEL[0].k, 'open');
});

test('아무것도 없으면 비율은 비워 둔다', async () => {
  _resetForTest();
  const r = await readFunnel(fakeD1(), 7, T);
  assert.equal(r.rate.list, null);
  assert.equal(r.days.length, 0);
});

test('받는 곳: 단계 이름만, 같은 사이트에서만, 운영자 키 없으면 숫자를 안 보여 준다', async () => {
  _resetForTest(); const db = fakeD1();
  const env = { KK_DB: db, CHECK_ADMIN_KEY: 'k'.repeat(20) };
  const post = (body: string, origin = 'https://a.pages.dev') => onRequestPost({ request: new Request('https://a.pages.dev/api/ev', { method: 'POST', body, headers: { origin, 'content-type': 'text/plain' } }), env });
  assert.equal((await post('{"e":"open"}')).status, 204);
  assert.equal((await post('{"e":"nope"}')).status, 400);
  assert.equal((await post('not json')).status, 400);
  assert.equal((await post('{"e":"open"}', 'https://evil.example')).status, 403);
  assert.equal((await onRequestPost({ request: new Request('https://a.pages.dev/api/ev', { method: 'POST', body: '{"e":"open"}' }), env: {} })).status, 503);
  const get = (key?: string) => onRequestGet({ request: new Request('https://a.pages.dev/api/ev?days=7', { headers: key ? { 'x-kk-key': key } : {} }), env });
  assert.equal((await get()).status, 403);
  assert.equal((await get('wrong')).status, 403);
  const ok = await get(env.CHECK_ADMIN_KEY);
  assert.equal(ok.status, 200);
  const j = await ok.json() as { total: Record<string, number> };
  assert.ok(j.total.open >= 1);
  const page = await onRequestGet({ request: new Request('https://a.pages.dev/api/ev'), env });
  assert.match(page.headers.get('x-robots-tag') ?? '', /noindex/);
  assert.doesNotMatch(await page.text(), /kkkkkkkk/); // 화면에 키가 박혀 있지 않음
});

test('동네 찾기 화면은 단계 이름 말고 고른 값을 보내지 않는다', () => {
  const src = readFileSync(new URL('../../src/scripts/funnel.ts', import.meta.url), 'utf8');
  assert.match(src, /JSON\.stringify\(\{ e \}\)/);
  // 쿠키·기기 저장소에 쓰지 않는다. 읽는 것은 운영자·점검 기기 표시(ME_KEY) 하나뿐(2026-12-07)
  assert.doesNotMatch(src, /document\.cookie|localStorage\.(setItem|removeItem|clear)|sessionStorage/);
  assert.deepEqual([...src.matchAll(/localStorage\.getItem\(([^)]*)\)/g)].map((m) => m[1]), ['ME_KEY']);
});
