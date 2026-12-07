// 디자인 규칙 자동 검사(2026-12-07 자동화 8): 토큰에 없는 색·글자 크기·모서리·그림자를 새로 쓰면 PR 빨간불.
//   node scripts/check-design.ts            검사(늘어난 것이 있으면 끝 코드 1)
//   node scripts/check-design.ts --update   지금 상태를 기준으로 저장(줄였을 때만 쓰세요: 기준이 낮아져 다시 늘지 않게)
//   --out 파일.md  결과 표
// 규칙·예외: scripts/lib/design-rule.ts, 설계도 docs/blueprint.md 4장
import { readFile, writeFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { readTokens, findValues, countOf, compare, nearestColor, type Counts, type Found } from './lib/design-rule.ts';

const args = process.argv.slice(2);
const arg = (k: string) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : ''; };
const BASE_FILE = 'scripts/design-baseline.json';

async function walk(dir: string): Promise<string[]> {
  const out: string[] = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) { if (e.name !== 'data') out.push(...await walk(p)); }
    else if (/\.(css|astro|ts|tsx)$/.test(e.name)) out.push(p);
  }
  return out.sort();
}

const tokens = readTokens(await readFile('src/styles/global.css', 'utf8'));
const now: Counts = {};
const found: Record<string, Found[]> = {};
for (const f of await walk('src')) {
  const v = findValues(await readFile(f, 'utf8'), tokens);
  if (v.length) { now[f] = countOf(v); found[f] = v; }
}
const total = (c: Counts) => Object.values(c).reduce((s, x) => s + Object.values(x).reduce((a, b) => a + b, 0), 0);

if (args.includes('--update')) {
  await writeFile(BASE_FILE, JSON.stringify(now, null, 1) + '\n');
  console.log(`기준 저장: 토큰 밖 값 ${total(now)}개(파일 ${Object.keys(now).length}개)`);
  process.exit(0);
}

const base: Counts = JSON.parse(await readFile(BASE_FILE, 'utf8'));
const { added, fixed } = compare(base, now);
const KIND: Record<string, string> = { color: '색', font: '글자 크기', radius: '모서리', shadow: '그림자' };
const hint = (key: string) => {
  const [kind, value] = [key.slice(0, key.indexOf(':')), key.slice(key.indexOf(':') + 1)];
  if (kind === 'color') { const n = nearestColor(value, tokens); return n ? `→ \`var(${n.name})\`(${n.hex})` : '→ 설계도 4장 색 토큰에서 고르거나, 꼭 새 뜻이면 토큰부터 추가'; }
  if (kind === 'font') return `→ \`text-title·h2·body·cap·sm·xs\`(${[...tokens.fontPx].sort((a, b) => b - a).join('·')}px)`;
  if (kind === 'radius') return `→ \`var(--radius-s·m·l·pill)\`(${[...tokens.radiusPx].sort((a, b) => a - b).join('·')}px)`;
  return '→ `var(--shadow-float)`·`var(--shadow-card)`·`var(--shadow-pick)`';
};
const lines = [`### 디자인 규칙(토큰만 쓰기)`, '', `토큰 밖 값: 기준 ${total(base)}개 → 지금 ${total(now)}개`, ''];
if (added.length) {
  lines.push(`**새로 쓴 토큰 밖 값 ${added.length}가지** — 토큰으로 바꿔 주세요(꼭 필요하면 그 줄 끝에 \`design-ok\` 주석 + 까닭).`, '', '| 파일 | 종류 | 값 | 줄 | 바꿀 것 |', '|---|---|---|---|---|');
  for (const a of added) {
    const [kind, value] = [a.key.slice(0, a.key.indexOf(':')), a.key.slice(a.key.indexOf(':') + 1)];
    const at = (found[a.file] ?? []).filter((f) => f.kind === kind && f.value === value).map((f) => f.line).slice(0, 5).join(', ');
    lines.push(`| ${a.file} | ${KIND[kind]} | \`${value}\` (+${a.more}) | ${at} | ${hint(a.key)} |`);
  }
} else lines.push('새로 쓴 토큰 밖 값 없음 ✓');
if (fixed.length) lines.push('', `줄어든 것 ${fixed.length}가지 — \`node scripts/check-design.ts --update\`로 기준을 낮춰 주세요(다시 늘지 않게).`);
const md = lines.join('\n');
console.log(md);
if (arg('--out')) await writeFile(arg('--out'), md + '\n');
process.exit(added.length ? 1 : 0);
