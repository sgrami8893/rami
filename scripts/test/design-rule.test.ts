// 디자인 규칙 자동 검사(2026-12-07 자동화 8) — 토큰에 없는 색·글자 크기·모서리·그림자 찾기
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readTokens, findValues, compare, nearestColor } from '../lib/design-rule.ts';

const THEME = `@theme {
  --color-brand: #3B7366;   --color-ink: #191F28;
  --color-card: #FFFFFF;
  --text-body: calc(17px * var(--fs, 1));  --text-body--line-height: 1.6;
  --text-sm: calc(13px * var(--fs, 1));
  --radius-s: 8px; --radius-m: 12px; --radius-pill: 9999px;
  --radius-card: 20px;
  --shadow-card: 0 2px 4px rgb(16 18 22 / .10);
}`;
const T = readTokens(THEME);

test('토큰 읽기: 색·글자·모서리', () => {
  assert.ok(T.colors.has('#3b7366'));
  assert.ok(T.colors.has('#ffffff'));
  assert.ok(T.fontPx.has(17) && T.fontPx.has(13));
  assert.ok(T.radiusPx.has(8) && T.radiusPx.has(20));
});

test('토큰 정의 자체는 잡지 않는다', () => {
  assert.deepEqual(findValues(THEME, T), []);
});

test('토큰에 없는 색은 잡고, 토큰 색·var()·흰/검 투명은 지나간다', () => {
  const css = `.a{color:#3B7366;background:var(--color-brand)} .b{color:#1a73e8} .c{background:rgb(0 0 0 / .4)} .d{border-color:rgba(26,115,232,.5)} .e{color:#fff}`;
  const v = findValues(css, T).map((x) => `${x.kind}:${x.value}`);
  assert.deepEqual(v.sort(), ['color:#1a73e8', 'color:#1a73e8'].sort());
});

test('글자 크기: 단계 밖 px만(16px 입력칸 예외, var·em 통과)', () => {
  const css = `.a{font-size:13px}.b{font-size:14px}.c{font-size:16px}.d{font-size:var(--text-sm)}.e{font-size:.9em}`;
  assert.deepEqual(findValues(css, T).map((x) => x.value), ['14px']);
  assert.deepEqual(findValues('<p class="text-[11px] text-[13px]">', T).map((x) => x.value), ['11px']);
});

test('모서리: 단계 밖 px만(알약 999px·50%·0 통과)', () => {
  const css = `.a{border-radius:12px}.b{border-radius:14px}.c{border-radius:999px}.d{border-radius:50%}.e{border-radius:0}.f{border-radius:12px 12px 0 0}.g{border-radius:var(--radius-m)}`;
  assert.deepEqual(findValues(css, T).map((x) => x.value), ['14px']);
});

test('그림자: var·none·테두리 고리(0 0 0 Npx)는 통과, 손으로 쓴 그림자는 잡음', () => {
  const css = `.a{box-shadow:var(--shadow-card)}.b{box-shadow:none}.c{box-shadow:inset 0 0 0 1.5px var(--color-brand)}.d{box-shadow:0 2px 8px rgba(0,0,0,.2)}`;
  const v = findValues(css, T);
  assert.equal(v.filter((x) => x.kind === 'shadow').length, 1);
});

test('주소 # 조각(#cand, #bld=)은 색이 아님, design-ok 표시한 줄은 건너뜀', () => {
  const ts = `location.hash = '#cand'; const u = '/rent/#bld=1'; el.style.color = '#ABCDEF'; // design-ok\n`;
  assert.deepEqual(findValues(ts, T), []);
});

test('기준(baseline)보다 늘어난 것만 빨간불, 줄어든 건 알림', () => {
  const base = { 'a.css': { 'color:#1a73e8': 2, 'radius:14px': 1 } };
  const now = { 'a.css': { 'color:#1a73e8': 3 }, 'b.astro': { 'font:11px': 1 } };
  const r = compare(base, now);
  assert.deepEqual(r.added.map((x) => `${x.file} ${x.key} +${x.more}`).sort(), ['a.css color:#1a73e8 +1', 'b.astro font:11px +1']);
  assert.deepEqual(r.fixed.map((x) => `${x.file} ${x.key}`), ['a.css radius:14px']);
});

test('가까운 토큰 색 알려 주기', () => {
  assert.equal(nearestColor('#3C7467', T)?.name, '--color-brand');
});

test('주석 속 PR 번호(#254)는 색 아님, 흐림 없는 선 그림자(inset 0 -1px 0)는 통과', () => {
  const src = `// 기본값 월세(#254)\n/* 핀 #313·#439\n 같은 속도 #338 */\n.a{color:#333} <!-- #abc -->\n.b{box-shadow:inset 0 -1px 0 var(--color-line), inset 3px 0 0 var(--color-brand)}\n.c{background:url(https://x.kr/#fff)}`;
  const v = findValues(src, T).map((x) => `${x.kind}:${x.value}`);
  assert.deepEqual(v, ['color:#333']);
});
