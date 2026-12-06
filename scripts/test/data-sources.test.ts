import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { SOURCES, judge, ownerOf, parseHolidays, daysBetween, type Ctx } from '../lib/data-sources.ts';

const ctx = (today: string, json: Record<string, any>, git: Record<string, string> = {}): Ctx => ({
  today, json: (p) => json[p] ?? null, gitDate: (p) => git[p] ?? null, exists: (p) => p in json || p in git,
});

test('등록표: id가 겹치지 않고, 파일이 두 항목에 동시에 속하지 않는다', () => {
  const ids = SOURCES.map((s) => s.id);
  assert.equal(new Set(ids).size, ids.length);
  const all = SOURCES.flatMap((s) => s.files);
  assert.equal(new Set(all).size, all.length);
  for (const s of SOURCES) assert.ok(s.how && s.origin && s.cycle, s.id);
});

test('지금 저장소의 src/data 파일은 모두 갱신 계획이 있다', () => {
  const walk = (d: string): string[] => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? walk(p) : [p]; });
  const r = judge(ctx('2026-12-01', {}), walk('src/data'));
  assert.deepEqual(r.unowned, []);
});

test('자동 자료가 기준보다 오래되면 알린다', () => {
  const c = ctx('2026-12-20', { 'src/data/rent.report.json': { fetchedAt: '2026-12-01T05:00:00Z', period: ['2025-12', '2026-11'] } });
  const f = judge(c, []).findings.filter((x) => x.id === 'rent');
  assert.equal(f.length, 1);
  assert.match(f[0].text, /19일/);
});

test('전월세 기간이 뒤처지거나 좌표 없는 건물이 많으면 알린다', () => {
  const c = ctx('2027-03-01', { 'src/data/rent.report.json': { fetchedAt: '2027-02-28', period: ['2025-12', '2026-11'], buildings: { buildings: 1000, located: 900 } } });
  const ids = judge(c, []).findings.map((x) => x.id);
  assert.ok(ids.includes('rent'));
  assert.ok(ids.includes('rent-coords'));
});

test('PC 자료는 보고서가 없으면 마지막 커밋 날짜로 잰다', () => {
  // 무인발급기는 2026-12-03 멈춤(maxAgeDays 없음) → 지하철 자료(PC, 200일)로 잰다
  const c = ctx('2027-07-01', {}, { 'src/data/subway.json': '2026-11-25' });
  const f = judge(c, []).findings.find((x) => x.id === 'subway');
  assert.ok(f && f.mode === 'pc');
  assert.equal(daysBetween('2026-11-25', '2027-04-01'), 127);
});

test('등록 안 된 파일·가짜 자료', () => {
  const r = judge(ctx('2026-12-01', {}), ['src/data/new-thing.json', 'src/data/parking.mock.json', 'src/data/rent-buildings.mock/seoul.json', 'src/data/rent-buildings/seoul-1.json']);
  assert.deepEqual(r.unowned, ['src/data/new-thing.json']);
  assert.equal(ownerOf('src/data/geo/emd/seoul__mapo-gu.json')?.id, 'boundaries');
});

test('키 만료와 내년 공휴일', () => {
  const ids = judge(ctx('2027-09-02', { 'src/data/holidays.json': { 2027: ['2027-12-25'] } }), []).findings.map((x) => x.id);
  assert.ok(ids.includes('key-juso') && ids.includes('key-vworld') && ids.includes('holidays'));
  const none = judge(ctx('2026-12-01', { 'src/data/holidays.json': { 2026: ['2026-12-25'], 2027: ['2027-01-01'] } }), []).findings.map((x) => x.id);
  assert.ok(!none.includes('key-juso') && !none.includes('holidays'));
});

test('특일 정보 API 응답 읽기', () => {
  const one = JSON.stringify({ response: { header: { resultCode: '00', resultMsg: 'NORMAL SERVICE.' }, body: { items: { item: { dateName: '신정', isHoliday: 'Y', locdate: 20270101 } } } } });
  assert.deepEqual(parseHolidays(one), ['2027-01-01']);
  const many = JSON.stringify({ response: { header: { resultCode: '00' }, body: { items: { item: [{ isHoliday: 'Y', locdate: 20270301 }, { isHoliday: 'N', locdate: 20270305 }] } } } });
  assert.deepEqual(parseHolidays(many), ['2027-03-01']);
  const empty = JSON.stringify({ response: { header: { resultCode: '00' }, body: { items: '' } } });
  assert.deepEqual(parseHolidays(empty), []);
  assert.throws(() => parseHolidays('{"OpenAPI_ServiceResponse":{"cmmMsgHeader":{"errMsg":"SERVICE_KEY_IS_NOT_REGISTERED_ERROR","returnReasonCode":"30"}}}'), /API 오류 30/);
  assert.throws(() => parseHolidays('<OpenAPI_ServiceResponse><cmmMsgHeader><returnReasonCode>30</returnReasonCode></cmmMsgHeader></OpenAPI_ServiceResponse>'), /JSON이 아니에요/);
});

test('건물 정보: 날짜는 새것이어도 받은 곳이 거의 없으면 알린다(2026-12-03~06 2.7%에서 멈춤)', () => {
  const stuck = { updated: '2026-12-06T18:22:17Z', targets: 189534, have: 5162, coverage: 0.0272, file: { at: '2026-12-01' }, lastRun: { calls: 61, got: 27, miss: 0, stopped: '' } };
  const f = judge(ctx('2026-12-07', { 'src/data/bld-reg.report.json': stuck }), []).findings.filter((x) => x.id === 'bld-reg');
  assert.equal(f.length, 1);
  assert.match(f[0].text, /27곳만/);
  const fine = { ...stuck, file: { at: '2026-12-01' }, lastRun: { calls: 15000, got: 9000, miss: 50, stopped: '공공데이터포털 하루 호출 한도 초과(22)' } };
  assert.equal(judge(ctx('2026-12-07', { 'src/data/bld-reg.report.json': fine }), []).findings.filter((x) => x.id === 'bld-reg').length, 0);
});

test('건물 정보: 통째 파일을 안 넣었거나 45일 넘으면 알린다(2026-12-07)', () => {
  const base = { updated: '2026-12-06T18:22:17Z', targets: 189534, have: 180000, coverage: 0.95, lastRun: { got: 10, miss: 0 } };
  const at = (r: object, today: string) => judge(ctx(today, { 'src/data/bld-reg.report.json': r }), []).findings.filter((x) => x.id === 'bld-reg');
  assert.match(at(base, '2026-12-07')[0].text, /통째 파일로 채워지지 않았어요/);
  assert.equal(at({ ...base, file: { at: '2026-12-07' } }, '2026-12-08').length, 0);
  assert.match(at({ ...base, updated: '2027-01-30T00:00:00Z', file: { at: '2026-12-07' } }, '2027-01-31')[0].text, /넣은 지 55일/);
});
