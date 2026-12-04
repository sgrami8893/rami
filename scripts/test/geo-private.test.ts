// 위치정보 지키기 회귀 테스트(2026-12-04). 위치정보지원센터 답변: 브라우저 위치 권한으로 받은 좌표를 이용자 단말기 안에서만 쓰고
// 사업자 서버·분석 도구로 보내거나 저장하지 않으면 위치기반서비스사업 신고 대상에서 빠질 수 있다 → 그 구조가 깨지지 않게 막는다.
// 설명·확인한 구조: docs/location-privacy.md, 점검표 docs/full-check.md F 묶음.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = join(import.meta.dirname, '..', '..');
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8');
const walk = (dir: string): string[] => readdirSync(join(ROOT, dir)).flatMap((n) => {
  const p = join(dir, n);
  return statSync(join(ROOT, p)).isDirectory() ? walk(p) : /\.(ts|tsx|js|mjs|astro)$/.test(n) ? [p] : [];
});
const SRC = walk('src');

/** 위치를 물을 수 있는 파일(새로 늘리려면 docs/location-privacy.md 표에 먼저 적고 여기에 더한다) */
const ALLOW = ['src/scripts/near.ts', 'src/scripts/map/base.ts', 'src/scripts/map/explore.ts'];
/** 좌표를 밖으로 내보내거나 남길 수 있는 것들 */
const OUT = [/\bfetch\s*\(/, /sendBeacon/, /XMLHttpRequest/, /WebSocket/, /EventSource/, /localStorage/, /sessionStorage/, /indexedDB/, /document\.cookie/, /\bhistory\./, /location\.(href|hash|search|assign|replace)/, /\bnavigate\s*\(/, /\bimport\s*\(/, /postMessage/, /\bkk\s*\(/, /console\./];

/** s 안 i 위치의 여는 괄호에 짝이 맞는 닫는 괄호까지 */
const balanced = (s: string, i: number) => {
  let d = 0;
  for (let j = i; j < s.length; j++) { if (s[j] === '(') d++; else if (s[j] === ')' && --d === 0) return s.slice(i, j + 1); }
  throw new Error('괄호 짝이 안 맞음');
};

test('위치를 묻는 곳은 정해 둔 파일뿐이고, 계속 따라가기(watchPosition)는 쓰지 않는다', () => {
  const users = SRC.filter((p) => /navigator\.geolocation|getCurrentPosition|watchPosition/.test(read(p))).map((p) => relative(ROOT, join(ROOT, p)).replaceAll('\\', '/'));
  assert.deepEqual(users.sort(), [...ALLOW].sort(), '새 파일에서 위치를 묻는다면 docs/location-privacy.md에 먼저 적고 ALLOW에 더해 주세요');
  for (const p of SRC) assert.ok(!/watchPosition/.test(read(p)), `${p}: 위치 계속 따라가기 금지`);
});

test('위치를 받은 뒤 그 자리에서 서버·저장소·주소창·로그로 보내지 않는다', () => {
  for (const p of ALLOW) {
    const s = read(p);
    let at = 0, n = 0;
    while ((at = s.indexOf('getCurrentPosition(', at)) >= 0) {
      const body = balanced(s, at + 'getCurrentPosition'.length);
      for (const re of OUT) assert.ok(!re.test(body), `${p}: 위치 콜백 안에 ${re} — 좌표가 기기 밖으로 나갈 수 있어요`);
      at += body.length; n++;
    }
    if (p !== 'src/scripts/near.ts' || n) assert.ok(n > 0, `${p}: getCurrentPosition을 못 찾음(테스트를 고쳐 주세요)`);
  }
});

test('내 주변: 받는 자료는 우리 정적 파일뿐이고 주소에 좌표가 들어가지 않는다', () => {
  const s = read('src/scripts/near.ts');
  const i = s.indexOf('export async function findNear');
  const body = s.slice(i, s.indexOf('\n}\n', i));
  const calls = [...body.matchAll(/fetch\(/g)].map((m) => balanced(body, m.index! + 5));
  assert.ok(calls.length >= 2);
  for (const c of calls) {
    assert.match(c, /^\(dv\(\s*[`'"]\/geo\//, `정적 자료(/geo/)만 받아야 해요: ${c}`);
    assert.ok(!/\bpt\b|lat|lng/.test(c), `자료 주소에 좌표가 들어감: ${c}`);
  }
  // Near.astro: 결과는 이 탭 메모리에만(저장소·주소에 남기지 않음)
  const a = read('src/components/v2/Near.astro');
  for (const re of [/localStorage/, /sessionStorage/, /history\./, /sendBeacon/]) assert.ok(!re.test(a), `Near.astro: ${re}`);
});

test('내 위치로 옮긴 지도는 손으로 움직이기 전까지 동 화면 따라가기·지도 자리 저장을 하지 않는다', () => {
  const base = read('src/scripts/map/base.ts'), shell = read('src/scripts/map/shell.ts');
  assert.match(base, /holdFromMe\(\);[^\n]*\n\s*meMk\?\.remove\(\)/, 'base.ts 내 위치 버튼이 holdFromMe()를 부르지 않음');
  assert.match(base, /const on = \(\) => \{ releaseByUser\(\); on0\(\); \}/, 'watchTouch가 사람 손으로 움직일 때 풀지 않음');
  assert.match(shell, /addEventListener\('map:near', \(ev\) => \{\n\s*holdFromMe\(\);/, "shell.ts 'map:near'가 holdFromMe()를 먼저 부르지 않음");
  assert.match(shell, /export function noteBackView\([^)]*\) \{ if \(meHeld\(\)/, 'noteBackView가 내 위치 자리를 저장함');
  assert.match(shell, /if \(meHeld\(\)\) \{ menuMem = v; return; \}/, '메뉴 이동 때 내 위치 자리를 sessionStorage에 남김');
  // 지도를 따라 주소·화면을 바꾸는 곳(동 화면 요청 = 서버·분석 도구에 내 동이 남음)은 모두 meHeld()로 막는다
  for (const p of SRC) {
    const s = read(p);
    for (const m of s.matchAll(/navigate\(new URL\([^;]*?,\s*(?:false|tap|true),\s*true\)/g)) {
      const fn = s.slice(Math.max(0, s.lastIndexOf('const sync = async', m.index!)), m.index!);
      assert.ok(/meHeld\(\)/.test(fn), `${p}: 지도 따라가기(조용한 이동)가 meHeld()를 확인하지 않음`);
    }
  }
});

test('좌표를 싣는 화면 안 신호는 정해 둔 곳에서만 듣는다', () => {
  const ears: Record<string, string[]> = { 'map:near': ['src/scripts/map/shell.ts'], 'kk:me': ['src/scripts/map/explore.ts'] };
  for (const [ev, ok] of Object.entries(ears)) {
    const who = SRC.filter((p) => new RegExp(`addEventListener\\(\\s*'${ev}'`).test(read(p)));
    assert.deepEqual(who, ok, `'${ev}'를 듣는 곳이 늘었어요. 좌표를 밖으로 보내지 않는지 확인하고 테스트를 고쳐 주세요`);
  }
});

test('서버(Pages Functions)와 단계 세기는 위치를 받지 않는다', () => {
  for (const p of walk('functions')) assert.ok(!/\b(lat|lng|lon|latitude|longitude|coords)\b/.test(read(p)), `${p}: 서버가 좌표 칸을 받음`);
  const f = read('src/scripts/funnel.ts');
  const keys = f.match(/EV_KEYS = \[([^\]]*)\]/)![1];
  assert.ok(!/lat|lng|loc|near|geo|me/.test(keys), `단계 세기 키에 위치가 섞임: ${keys}`);
  assert.match(f, /sendBeacon\('\/api\/ev', JSON\.stringify\(\{ e \}\)\)/, '단계 세기는 단계 이름 하나만 보내야 해요');
});

test('다른 사이트 틀(iframe)은 위치를 물을 수 없다', () => {
  assert.match(read('public/_headers'), /Permissions-Policy: geolocation=\(self\)/);
});
