// 일반구가 있는 시의 모든 동이 구 이름을 찾는지(2026-12-01 '구랑 동 안 나오는 동네 점검')
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { guOf, dongPlace } from '../../src/lib/gu.ts';
import { SIGUNGU } from '../lib/regions.ts';

test('일반구 있는 시: 경계 자료의 모든 동에 구 이름이 있다', () => {
  const dir = 'src/data/geo/emd';
  if (!fs.existsSync(dir)) return;
  const miss: string[] = [];
  for (const sg of SIGUNGU.gyeonggi.filter((x) => x.subGu?.length)) {
    const file = `${dir}/gyeonggi__${sg.slug}.json`;
    if (!fs.existsSync(file)) continue;
    for (const f of JSON.parse(fs.readFileSync(file, 'utf8')).features as { properties: { k: string } }[]) {
      const gu = guOf('gyeonggi', sg.slug, f.properties.k);
      if (!gu || !gu.split('·').every((g) => sg.subGu!.includes(g))) miss.push(`${sg.name} ${f.properties.k} → ${gu}`);
    }
  }
  assert.deepEqual(miss, []);
});

test('구 없는 곳은 시·군·구 + 동 그대로', () => {
  assert.equal(dongPlace('seoul', 'mapo-gu', '마포구', '망원동'), '마포구 망원동');
  if (fs.existsSync('src/data/geo/emd/gyeonggi__suwon-si.json')) assert.equal(dongPlace('gyeonggi', 'suwon-si', '수원시', '매탄동'), '수원시 영통구 매탄동');
});
