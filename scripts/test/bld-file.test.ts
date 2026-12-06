// 건축물대장 통째 파일(2026-12-07): 요약 규칙(상가동 빼기·총괄 주차)과 파일 읽기(--dry, 칸 수로 표제부 알아보기)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { summarize } from '../lib/bld-sum.ts';

test('상가동은 빼고 집 동만 센다, 여러 동이면 총괄표제부 주차', () => {
  const r = summarize([
    { mainAtchGbCd: '0', mainPurpsCdNm: '공동주택', etcPurps: '아파트', strctCdNm: '철근콘크리트구조', hhldCnt: '100', hoCnt: '0', rideUseElvtCnt: '2', useAprDay: '20100105', totArea: '10000', indrAutoUtcnt: '0' },
    { mainAtchGbCd: '0', mainPurpsCdNm: '공동주택', etcPurps: '아파트', strctCdNm: '철근콘크리트구조', hhldCnt: '80', rideUseElvtCnt: '1', useAprDay: '20091230', totArea: '8000.6' },
    { mainAtchGbCd: '0', mainPurpsCdNm: '판매시설', etcPurps: '상가', strctCdNm: '철골구조', hhldCnt: '0', useAprDay: '20100105', totArea: '3000' },
    { mainAtchGbCd: '1', mainPurpsCdNm: '부속', useAprDay: '20000101' },
  ], 250);
  assert.deepEqual(r, ['200912', '공동주택', '철근콘크리트구조', 180, 0, 0, 3, 250, 2, 18001]);
  assert.equal(summarize([]), null);
});

test('통째 파일: 우리 지번만 골라 요약(--dry는 저장 안 함)', () => {
  const emd = JSON.parse(readFileSync('src/data/geo/emd/seoul__songpa-gu.json', 'utf8')) as { features: { properties: { k: string; c: string } }[] };
  const code = emd.features.find((f) => f.properties.k === '문정동')!.properties.c.padEnd(10, '0');
  const row = (o: Record<number, string>) => { const c = Array(77).fill(''); for (const [i, v] of Object.entries(o)) c[+i] = v; return c.join('|'); };
  const base = { 8: code.slice(0, 5), 9: code.slice(5), 10: '0', 11: '618', 12: '0', 74: '20261101' };
  const dir = mkdtempSync(join(tmpdir(), 'bld-'));
  const f = join(dir, 'title.txt');
  writeFileSync(f, [Array.from({ length: 77 }, (_, i) => `칸${i}`).join('|'),
    row({ ...base, 23: '0', 35: '공동주택', 36: '아파트', 40: '999', 60: '20160930' }),
    row({ ...base, 8: '26110' })].join('\r\n'));
  const before = readFileSync('src/data/bld-reg/seoul.json', 'utf8');
  const p = spawnSync(process.execPath, ['scripts/build-bld-file.ts', f, '--dry'], { encoding: 'utf8' });
  assert.equal(p.status, 0, p.stderr);
  assert.match(p.stdout, /표제부\(77칸\)/);
  assert.match(p.stdout, /3줄, 우리 지번 1줄/);
  assert.match(p.stdout, /채움 1곳/);
  assert.equal(readFileSync('src/data/bld-reg/seoul.json', 'utf8'), before);
});
