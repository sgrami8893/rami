import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DongIndex, pickItems, encodeWeekHours, allocateHh, normH, median, SIDO_OF } from '../lib/life.ts';

test('좌표 → 법정동(망원동·역삼동)', () => {
  const f = (n: string) => JSON.parse(readFileSync(`src/data/geo/emd/${n}.json`, 'utf8')).features;
  const idx = new DongIndex({ 'seoul__mapo-gu': f('seoul__mapo-gu'), 'seoul__gangnam-gu': f('seoul__gangnam-gu') });
  assert.equal(idx.find(37.5559, 126.905)?.k, '망원동');
  assert.equal(idx.find(37.5006, 127.0364)?.k, '역삼동');
  assert.equal(idx.find(33.5, 126.5), null);
  assert.match(idx.codeOf('seoul__mapo-gu', '망원동') ?? '', /^\d{8}$/);
});

test('응답 모양: 표준·odcloud·키 오류', () => {
  assert.equal(pickItems('{"response":{"header":{"resultCode":"00"},"body":{"items":{"item":[{"a":1}]},"totalCount":7}}}').total, 7);
  assert.equal(pickItems('{"page":1,"totalCount":3,"data":[{"x":1},{"x":2}]}').items.length, 2);
  assert.throws(() => pickItems('{"OpenAPI_ServiceResponse":{"cmmMsgHeader":{"returnReasonCode":"30","returnAuthMsg":"등록되지 않은 서비스키"}}}'), /30/);
  assert.equal(pickItems('{"Response":{"head":{"resultCode":"0","totalCount":"2"},"items":{"item":[{"a":1},{"a":2}]}}}').items.length, 2);
});

test('약국 운영시간 8칸', () => {
  assert.equal(encodeWeekHours({ dutyTime1s: '0900', dutyTime1c: '1830', dutyTime6s: '900', dutyTime6c: '1300' }), '0900-1830|||||0900-1300');
  assert.equal(encodeWeekHours({}), '');
});

test('행정동 세대 → 법정동 비율 나눔', () => {
  const { out, miss } = allocateHh(
    [{ name: '망원제1동', total: 100, one: 50 }, { name: '연남동', total: 10, one: 5 }, { name: '없는동', total: 1, one: 1 }],
    { '망원1동': [['망원동', 90], ['합정동', 10]] }, ['망원동', '합정동', '연남동']);
  assert.deepEqual(out.get('망원동'), [90, 45]);
  assert.deepEqual(out.get('연남동'), [10, 5]);
  assert.deepEqual(miss, ['없는동']);
  assert.equal(normH('망원제1동'), '망원1동');
});

test('기타', () => {
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([]), null);
  assert.equal(SIDO_OF('경기도 수원시'), 'gyeonggi');
  assert.equal(SIDO_OF('부산광역시'), null);
});
