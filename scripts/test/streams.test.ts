// 천 물길 계산(scripts/lib/streams.ts): 덮인 물길 빼기, 같은 이름 이어진 조각 묶기, 가까운 점, 지도용 잘라내기
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { keepWay, clusterWays, simplify, nearest, clipNear, meters, type LL } from '../lib/streams.ts';

test('덮인 물길·이름이 천이 아닌 것은 뺀다', () => {
  assert.equal(keepWay({ name: '안양천', waterway: 'river' }), true);
  assert.equal(keepWay({ name: '욱천', tunnel: 'culvert' }), false);
  assert.equal(keepWay({ name: '만초천', covered: 'yes' }), false);
  assert.equal(keepWay({ name: '한강' }), false);
  assert.equal(keepWay({ name: 'Anyangcheon', 'name:ko': '안양천' }), true);
});

test('같은 이름이고 끝이 닿으면 하나로, 멀면 따로', () => {
  const a: LL[] = [[37.5, 126.9], [37.51, 126.9]], b: LL[] = [[37.51, 126.9], [37.52, 126.9]], far: LL[] = [[37.9, 127.2], [37.91, 127.2]];
  const g = clusterWays([{ n: '신천', p: a }, { n: '신천', p: b }, { n: '신천', p: far }, { n: '탄천', p: b }]);
  assert.equal(g.length, 3);
  const big = g.find((x) => x.ways.length === 2)!;
  assert.ok(Math.abs(big.km - 2.226) < 0.05);
});

test('줄이기는 곧은 선의 가운데 점을 없앤다', () => {
  assert.equal(simplify([[37.5, 126.9], [37.505, 126.9], [37.51, 126.9]], 5).length, 2);
});

test('가까운 점과 지도용 조각', () => {
  const row = { id: 'w1', n: '홍제천', km: 3, w: [[37.5, 126.9, 37.5, 126.95]] };
  const c: LL = [37.503, 126.92];
  const s = nearest(c, row);
  assert.ok(Math.abs(s.d - 334) < 5);
  assert.ok(Math.abs(s.q[1] - 126.92) < 1e-9);
  const clip = clipNear(c, row, 1500);
  assert.equal(clip.length, 1);
  assert.ok(meters(clip[0][0], clip[0][1]) > 2000); // 한 선분이라 양 끝을 그대로(끊기지 않게)
});

import { MART, shopName } from '../lib/shops.ts';
test('마트: 대형마트·체인 슈퍼 + 동네 마트(편의점·하이마트·스마트는 아님)', () => {
  for (const n of ['이마트에브리데이망원점', '홈플러스익스프레스합정점', '롯데쇼핑(주)롯데슈퍼', 'GS더프레시망원', '노브랜드합정점', '케이마트', '망원식자재마트', '농협하나로마트망원점', '세계로식자재']) assert.ok(MART.test(n), n);
  for (const n of ['이마트24망원점', '롯데쇼핑롯데하이마트', '스마트폰나라', 'GS마트24', '홈런아이스크림할인마트', '무인과자마트']) assert.ok(!MART.test(n), n);
});

test('shopName: 회사 이름·(주) 빼고 브랜드와 지점 띄우기(2026-12-02 점검)', () => {
  assert.equal(shopName('롯데쇼핑롯데슈퍼창천점주'), '롯데슈퍼 창천점');
  assert.equal(shopName('롯데쇼핑롯데슈퍼주 역촌점'), '롯데슈퍼 역촌점');
  assert.equal(shopName('지에스25연남하늘채'), 'GS25 연남하늘채');
  assert.equal(shopName('씨유성북보문점'), 'CU 성북보문점');
  assert.equal(shopName('이마트24연남점'), '이마트24 연남점');
  assert.equal(shopName('GS25'), 'GS25');
});
