// 우리 자료(/geo/*, /search.json)는 1년 캐시라, 버전(?v=) 없이 받는 곳이 생기면 갱신이 안 보인다 → 모든 fetch가 dv()를 거치는지 확인
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const walk = (d: string): string[] => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? walk(p) : /\.(ts|astro)$/.test(n) ? [p] : []; });

test('우리 자료 fetch는 모두 dv()로 버전을 붙인다', () => {
  const bad: string[] = [];
  for (const f of [...walk('src/scripts'), ...walk('src/components'), ...walk('src/layouts')]) {
    readFileSync(f, 'utf8').split('\n').forEach((l, i) => {
      for (const m of l.matchAll(/fetch\(([^)]*)/g)) {
        const arg = m[1].trim();
        // 예외: 예비 배경지도 스타일(외부 OpenFreeMap)·주소 검색(외부 API)·화면 이동(HTML)·의견 보내기(POST)·동네 한 표·정보 확인(/api/, 바로 바뀌는 개수)
        if (arg.startsWith('dv(') || arg === 'BACKUP.style' || /addr-search\.ts$/.test(f) || /^url\.href|^['`]\/api\//.test(arg) || (/participate\.ts$/.test(f) && arg.startsWith('url,'))) continue;
        bad.push(`${f}:${i + 1} ${arg}`);
      }
    });
  }
  assert.deepEqual(bad, []);
});
