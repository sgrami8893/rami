// 자료 정합성(2026-12-01): PR마다 지금 자료가 막는 문제 없이 맞는지 + 지하철 점검 규칙이 잘못된 그래프를 잡는지
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkAll, checkSubway, errorsOf, type Subway } from '../lib/consistency.ts';

test('src/data 자료끼리 막는 문제 없음(npm run check-consistency 로 자세히)', () => {
  const e = errorsOf(checkAll());
  assert.deepEqual(e.map((c) => `${c.title}: ${c.samples.slice(0, 3).join(', ')}`), []);
});

const st = (name: string, line: string, lat: number, lng: number): Subway['s'][number] => [name, line, lat, lng];
const ids = (g: Subway) => Object.fromEntries(checkSubway(g).map((c) => [c.id, c.n]));

test('지하철: 정상 그래프는 통과', () => {
  const g: Subway = { s: [st('가', '1호선', 37.5, 127), st('나', '1호선', 37.51, 127), st('다', '1호선', 37.52, 127), st('다', '2호선', 37.5201, 127)], e: [[0, 1, 100], [1, 2, 100], [2, 3, -1]] };
  assert.deepEqual(Object.values(ids(g)).filter(Boolean), []);
});

test('지하철: 먼 구간·떨어진 역·끊긴 노선·수도권 밖 좌표를 잡음(2026-12-01 실제로 있던 오류 모양)', () => {
  const g: Subway = {
    s: [st('용산', '1호선', 37.5299, 126.9648), st('남영', '1호선', 37.5406, 126.9712), st('녹천', '1호선', 37.6446, 127.0514), st('창동', '1호선', 37.6532, 127.0477),
      st('양원', '경의중앙선', 36.9637, 129.0913), st('진접', '4호선', 37.72, 127.2), st('오남', '4호선', 37.705, 127.19), st('창동', '4호선', 37.6533, 127.0478)],
    e: [[0, 1, 128], [0, 2, 881], [2, 3, 111], [5, 6, 150], [3, 7, -1]],
  };
  const r = ids(g);
  assert.equal(r['subway-far'], 1); // 용산–녹천 14.8km
  assert.equal(r['subway-oob'], 1); // 양원 경북 좌표
  assert.equal(r['subway-lonely'], 1); // 양원
  assert.equal(r['subway-island'], 2); // 진접·오남
  assert.equal(r['subway-split'], 1); // 4호선 진접·오남이 창동과 끊김(갈아타기로도 못 감)
});
