// 표준 핀만 쓰기(2026-12-04 사용자 "이런 지도 핀들도 옛날 거인 거 알지?" — 담은 곳의 콕 핀·찾은 곳 검은 네모·출퇴근 흰 카드·'우리 집' 검은 알약이 남아 있었다).
// 지도 위 표시는 설계도 3장 잎 핀 체계 안에서만 고른다. 새 모양이 필요하면 설계도에 먼저 자리를 정하고 아래 STD에 더한다.
// 화면에서 실제 색까지 맞는지는 scripts/e2e/pin-std.mjs(전체 점검 B-7).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(import.meta.dirname, '..', '..');
const DIR = 'src/scripts/map';
/** 지도 표시 표준(첫 클래스): 건물 잎 · 지역/동 값 잎 · 이름표 잎 · 장소 잎 · 생활 편의 작은 잎 · 둘러보기 잎 · 도형 이름표(원·선 위 글자) · 내 위치 */
export const STD = ['kk-lf', 'kk-area', 'ex-lbl', 'kk-pl', 'lo-pin', 'tp', 'tp-rt', 'kk-night-d', 'rp', 'me-pin'];
/** 없앤 옛 모양: 다시 들어오면 막는다 */
const OLD = ['my-mk', 'at-pin', 'kok-to', 'tp-home', 'kk-b2', 'kk-pin', 'kk-p '];

const files = readdirSync(join(ROOT, DIR)).filter((n) => n.endsWith('.ts')).map((n) => join(DIR, n));
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8');

test('지도 핀 html의 첫 클래스는 표준 잎 핀 체계 안에 있다', () => {
  for (const p of files) {
    const s = read(p);
    for (const m of s.matchAll(/divIcon\(\{[^)]*?html:\s*`<(?:span|button|div)[^>]*?class="([\w-]+)/gs)) {
      assert.ok(STD.includes(m[1]), `${p}: 표준이 아닌 핀 '${m[1]}' — 설계도 3장 잎 핀(${STD.join(', ')}) 중에서 고르세요`);
    }
  }
});

test('없앤 옛 핀 모양이 다시 들어오지 않는다', () => {
  for (const p of [...files, 'src/scripts/map/base.ts']) {
    const s = read(p);
    for (const o of OLD) assert.ok(!s.includes(`class="${o}`) && !s.includes(`class=\\"${o}`), `${p}: 옛 핀 '${o.trim()}'`);
  }
});

// 2026-12-07 사용자 "메뉴 계속 증식하는데": 첫 화면이 지도에 붙인 칩 줄(layBox)을 떠날 때 안 떼서, 돌아올 때마다 한 줄씩 쌓였다(PC는 지도를 화면끼리 같이 쓴다).
// 화면에서 여러 번 눌러 보는 검사는 scripts/e2e/chip-row.mjs(전체 점검 B-9).
test('첫 화면이 지도에 붙인 칩 줄은 떠날 때 떼고, 붙이기 전에 옛 줄을 치운다', () => {
  const s = read('src/scripts/map/explore.ts');
  const d = s.match(/destroy\(\) \{[^\n]*/)?.[0] ?? '';
  assert.ok(d.includes('layBox.remove()'), 'explore.ts destroy()가 칩 줄(layBox)을 떼지 않음');
  assert.ok(s.indexOf("querySelectorAll('.kd-mseg.ex-lay')") > 0 && s.indexOf("querySelectorAll('.kd-mseg.ex-lay')") < s.indexOf("const layBox = document.createElement"), '칩 줄을 만들기 전에 남은 옛 줄을 치우지 않음');
});

// 2026-12-07: 두 줄짜리 규칙의 첫 줄만 지워 global.css가 깨졌는데(모든 화면 500) 테스트가 못 잡았다. 괄호 짝만이라도 본다.
test('global.css 중괄호 짝이 맞는다', () => {
  const s = read('src/styles/global.css').replace(/\/\*[\s\S]*?\*\//g, '');
  let d = 0, line = 1;
  for (const ch of s) { if (ch === '\n') line++; else if (ch === '{') d++; else if (ch === '}') { d--; assert.ok(d >= 0, `global.css ${line}번째 줄쯤: 닫는 괄호가 남음(규칙 일부만 지웠는지 보세요)`); } }
  assert.equal(d, 0, 'global.css: 안 닫힌 괄호가 있음');
});
