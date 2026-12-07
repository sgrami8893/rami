// 대형폐기물 신고 링크(src/lib/waste-links.ts): 수수료 표에 있는 시·군·구마다 신고 주소가 있고, 주소 모양이 맞는지.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SIDO, SIGUNGU, type SidoSlug } from '../lib/regions.ts';
import { WASTE_LINKS, APPLIANCE_PICKUP } from '../../src/lib/waste-links.ts';

const raw = JSON.parse(readFileSync(new URL('../../src/data/life/waste-fee.json', import.meta.url), 'utf8'));
const keys = Object.keys(raw.sgg).flatMap((k) => {
  const [sidoNm, nm] = k.split(' ');
  const sido = (Object.keys(SIDO) as SidoSlug[]).find((s) => SIDO[s].name === sidoNm);
  const gu = sido && SIGUNGU[sido].find((g) => g.name === nm);
  return sido && gu ? [`${sido}/${gu.slug}`] : [];
});

test('수수료 표의 시·군·구마다 신고 링크가 있다', () => {
  const miss = keys.filter((k) => !WASTE_LINKS[k]);
  assert.deepEqual(miss, [], `waste-links.ts에 없는 곳: ${miss.join(', ')} — 그 구 누리집에서 대형폐기물 신고 주소를 찾아 넣어 주세요`);
});

test('링크는 시·군·구 공식 주소 모양이다', () => {
  for (const [k, [u]] of Object.entries(WASTE_LINKS)) {
    const h = new URL(u).hostname;
    assert.match(h, /(\.go\.kr|\.seoul\.kr|\.or\.kr|\.nowon\.kr|smartclean-jungnang\.kr)$/, k);
  }
  assert.match(APPLIANCE_PICKUP, /^https:\/\/www\.15990903\.or\.kr\//);
});
