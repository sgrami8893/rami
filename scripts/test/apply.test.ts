// 임대·청약(2026-12-07): 청약 주소 읽기, 목록 만들기(끝난 공고 빼기·날짜 빠른 순), 핀 글자
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseApplyAddr, applyGeo } from '../lib/apply-geo.ts';
import { stateOf, tagOf, eok } from '../../src/lib/apply-fmt.ts';

test('청약 공급 위치 주소에서 시·군·구 · 동 · 지번을 읽는다', () => {
  assert.deepEqual(parseApplyAddr('서울특별시 성동구 도선동 114,115번지'), { sido: 'seoul', sgg: '성동구', dong: '도선동', san: false, bon: 114, bu: 0 });
  assert.deepEqual(parseApplyAddr('경기도 성남시 수정구 복정1 공공주택지구 업무1-2BL(복정동 195, 196, 197번지 일원)'), { sido: 'gyeonggi', sgg: '성남시 수정구', dong: '복정동', san: false, bon: 195, bu: 0 });
  assert.deepEqual(parseApplyAddr('경기도 용인시 처인구 양지읍 양지리 산105-8번지 일원'), { sido: 'gyeonggi', sgg: '용인시 처인구', dong: '양지리', san: true, bon: 105, bu: 8 });
  assert.equal(parseApplyAddr('서울특별시 강동구 양재대로 1340 (둔촌동)')?.dong, '둔촌동');
  assert.equal(parseApplyAddr('경기도 화성시 병점구 병점동, 진안동 일원 병점복합타운 내 주복1블록')?.dong, '병점동');
});
test('수도권이 아니거나 동을 못 읽으면 지도에 올리지 않는다(null)', () => {
  assert.equal(parseApplyAddr('부산광역시 해운대구 우동 1'), null);
  assert.equal(parseApplyAddr('경기도 용인시 처인구 원삼면 용인반도체클러스터 일반산업단지 D2BL'), null);
  assert.equal(parseApplyAddr('서울특별시 성북구 성암로 28'), null);
});
test('건물 좌표가 없으면 그 동 가운데(정확 0), 있으면 그 자리(정확 1)', () => {
  const none = applyGeo(() => null).find('서울특별시 마포구 아현동 699 일원');
  assert.ok(none && none[2] === 0 && none[3] === '아현동' && Math.abs(none[0] - 37.554) < 0.02);
  const hit = applyGeo((pnu) => (pnu === '1144010100106990000' ? [37.5, 126.9] : null)).find('서울특별시 마포구 아현동 699 일원');
  assert.deepEqual(hit, [37.5, 126.9, 1, '아현동']);
});
test('접수 상태 글자: 아직 전이면 "부터", 받는 중이면 "까지"', () => {
  assert.equal(stateOf('20261215', '20261217', '20261207'), '12월 15일부터');
  assert.equal(stateOf('20261201', '20261209', '20261207'), '12월 9일까지');
  assert.equal(tagOf('20261215', '20261217', '20261207'), '12/15부터');
  assert.equal(tagOf('20261201', '', '20261207'), '접수 중');
  assert.equal(eok(98000), '9.8억'); assert.equal(eok(4400), '4,400만');
});
