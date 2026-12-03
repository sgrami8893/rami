// 창밖·밤길 계산(scripts/lib/night.ts): 좌표 바꾸기, 땅 밑 빼기, 노선 이름, 거리·개수
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tm5174, cleanName, keepRail, keepRoad, lineLabel, LineIndex, PointIndex, nightOf } from '../lib/night.ts';

test('인허가 좌표(EPSG:5174) → WGS84는 proj4와 같다', () => {
  // proj4 2.12.1로 구한 값
  for (const [x, y, lng, lat] of [[198000, 451000, 126.97815190276108, 37.56127520915687], [180000, 440000, 126.77472650538017, 37.46195024406511], [212412.443938265, 369536.804192064, 127.1399271269572, 36.82717628632908]]) {
    const [la, lo] = tm5174(x, y);
    assert.ok(Math.abs(la - lat) < 1e-7 && Math.abs(lo - lng) < 1e-7, `${la},${lo}`);
  }
});

test('땅 밑 철길·도로와 차량기지 옆선은 뺀다', () => {
  assert.equal(keepRail({ railway: 'subway' }), true);
  assert.equal(keepRail({ railway: 'subway', tunnel: 'yes' }), false);
  assert.equal(keepRail({ railway: 'rail', layer: '-1' }), true); // 굴착 구간 지상 철길(안양~명학 경부선)
  assert.equal(keepRail({ railway: 'subway', layer: '-1' }), false);
  assert.equal(keepRail({ railway: 'rail', service: 'yard' }), false);
  assert.equal(keepRail({ railway: 'abandoned' }), false);
  assert.equal(keepRoad({ highway: 'trunk' }), true);
  assert.equal(keepRoad({ highway: 'motorway', tunnel: 'yes' }), false);
  assert.equal(keepRoad({ highway: 'primary' }), false);
});

test('노선 이름은 쉬운 말로', () => {
  assert.equal(lineLabel('경인선', ['수도권 전철 1호선: 인천 → 소요산', '수도권 전철 1호선 급행: 인천 → 동두천 급행']), '1호선(경인선)');
  assert.equal(lineLabel('', ['서울 지하철 2호선']), '2호선');
  assert.equal(lineLabel('경의선', ['경의·중앙선: 문산 → 지평']), '경의중앙선(경의선)');
  assert.equal(lineLabel('경부고속선', ['경부선 KTX: 서울 → 부산']), '기차(경부고속선)');
  assert.equal(lineLabel('경춘선', []), '경춘선');
  assert.equal(lineLabel('안산선;수인선', ['수도권 전철 4호선']), '4호선(안산선)');
  assert.equal(cleanName('4호선·수인분당선(안산선;수인선)'), '4호선·수인분당선(안산선)');
});

test('가장 가까운 철길까지 m, 200m 안 업소 수', () => {
  // 동서로 놓인 철길(위도 37.5), 건물은 북쪽으로 약 80m
  const rail = new LineIndex([{ n: '1호선(경인선)', p: [37.5, 126.85, 37.5, 126.87] }]);
  const road = new LineIndex([]);
  const bars = new PointIndex([37.5008, 126.8601, 37.5012, 126.8605, 37.51, 126.86]);
  const n = nightOf({ rail, road, bars }, 37.50072, 126.86);
  assert.ok(Math.abs(n[0] - 80) <= 2, String(n[0]));
  assert.equal(n[1], '1호선(경인선)');
  assert.ok(Math.abs(n[2] - 37.5) < 1e-4 && Math.abs(n[3] - 126.86) < 1e-4);
  assert.equal(n[4], 0); // 큰 도로 500m 밖
  assert.equal(n[6], 2);
  assert.equal(nightOf({ rail, road, bars: null }, 37.6, 126.86)[0], 0); // 철길 500m 밖
});

test('철길 거리는 건물 외곽선에서, 업소 수는 가운데 점에서', () => {
  const rail = new LineIndex([{ n: '1호선', p: [37.5, 126.85, 37.5, 126.87] }]);
  const road = new LineIndex([]);
  const bars = new PointIndex([37.5021, 126.86]); // 가운데 점에서 약 190m 북쪽(철길 반대편)
  // 가운데 점은 철길에서 약 80m, 건물 남쪽 벽(위도 37.50045)은 약 50m
  const shape: [number, number][][] = [[[37.50045, 126.8597], [37.50045, 126.8603], [37.501, 126.8603], [37.501, 126.8597]]];
  const n = nightOf({ rail, road, bars }, 37.50072, 126.86, shape);
  assert.ok(Math.abs(n[0] - 50) <= 2, String(n[0]));
  assert.ok(Math.abs((n[7] as number) - 37.50045) < 1e-4);
  assert.equal(n[6], 1);
  assert.equal(nightOf({ rail, road, bars }, 37.50072, 126.86).length, 7); // 외곽선 없으면 가운데 점
});

test('큰 단지는 외곽선에서 200m 띄운 범위로 업소를 세고, 범위를 그릴 껍질을 넣는다', () => {
  const rail = new LineIndex([]), road = new LineIndex([]);
  // 동서 약 440m 단지(경도 126.8575~126.8625), 업소는 가운데에서 동쪽 약 320m(단지 끝에서 약 100m)
  const bars = new PointIndex([37.5, 126.8636, 37.5, 126.866]);
  const shape: [number, number][][] = [[[37.499, 126.8575], [37.499, 126.8625], [37.501, 126.8625], [37.501, 126.8575]]];
  const n = nightOf({ rail, road, bars }, 37.5, 126.86, shape);
  assert.equal(n[6], 1); // 가운데 점 원이면 0곳
  assert.equal(nightOf({ rail, road, bars }, 37.5, 126.86)[6], 0);
  assert.equal((n[9] as number[]).length, 8);
});
