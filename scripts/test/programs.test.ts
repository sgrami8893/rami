import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toProgs, clean, isTestRow } from '../lib/programs.ts';
const base = { SVCSTATNM: '접수중', PAYATNM: '무료', MINCLASSNM: '공원탐방', PLACENM: '난지한강공원>한강야생탐사센터', RCPTENDDT: '2026-12-31 00:00:00.0', USETGTINFO: ' 제한없음', SVCURL: 'https://yeyak.seoul.go.kr/web/reservation/selectReservView.do?rsv_svc_id=S1', AREANM: '마포구' };
test('무료·접수중·마감 전만, 마감 가까운 순', () => {
  const g = toProgs([
    { ...base, SVCNM: '겨울철새' },
    { ...base, SVCNM: '명사 강연', RCPTENDDT: '2026-12-09 00:00:00.0' },
    { ...base, SVCNM: '유료 강좌', PAYATNM: '유료' },
    { ...base, SVCNM: '키즈카페', MINCLASSNM: '서울형키즈카페' },
    { ...base, SVCNM: '서비스안정화검증' },
    { ...base, SVCNM: '지난 것', RCPTENDDT: '2026-12-01 00:00:00.0' },
    { ...base, SVCNM: '접수 끝', SVCSTATNM: '접수종료' },
    { ...base, SVCNM: '과천', AREANM: '과천시' },
    { ...base, SVCNM: '이상한 주소', SVCURL: 'https://example.com/' },
    { ...base, SVCNM: '겨울철새' },
  ], '2026-12-03');
  assert.deepEqual(Object.keys(g), ['마포구']);
  assert.deepEqual(g['마포구'].map((r) => r[0]), ['명사 강연', '겨울철새']);
  assert.equal(g['마포구'][0][1], '난지한강공원 한강야생탐사센터');
  assert.equal(g['마포구'][0][3], '누구나');
});
test('글자 풀기·시험 줄', () => {
  assert.equal(clean('&amp;lt;서푼짜리&amp;gt;  오페라'), '<서푼짜리> 오페라');
  assert.equal(clean('타일 트레이&amp;amp;냄비받침'), '타일 트레이&냄비받침');
  assert.ok(isTestRow('서비스안정화검증')); assert.ok(!isTestRow('겨울숲 산책'));
});
