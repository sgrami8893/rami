// 빌드 뒤 화면 글자 자동 검사(2026-12-03 개선 30, 사용자 승인). 오늘 손으로 찾은 버그 유형이 하나라도 나오면 배포를 멈춘다.
//   npm run check-built                 # dist/ 의 HTML 글자를 훑는다(빌드 뒤에)
//   npm run check-built -- --out f.md   # 결과를 파일로(GitHub 요약용)
// 규칙은 scripts/lib/built-rules.ts. 막음(error)은 배포를 멈추고, 알림(warn)은 요약에만 적는다.
import { readdirSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { RULES, visibleText, listDups, type Hit } from './lib/built-rules.ts';

const args = process.argv.slice(2);
const out = args.includes('--out') ? args[args.indexOf('--out') + 1] : '';
const root = args.find((a) => !a.startsWith('--') && a !== out) ?? 'dist';
const t0 = Date.now();

const files: string[] = [];
const walk = (d: string) => { for (const n of readdirSync(d)) { const p = join(d, n); if (statSync(p).isDirectory()) walk(p); else if (n.endsWith('.html')) files.push(p); } };
walk(root);

const hits = new Map<string, Hit[]>(RULES.map((r) => [r.id, []]));
const dups: Hit[] = [];
for (const f of files) {
  const html = readFileSync(f, 'utf8');
  const page = '/' + f.slice(root.length + 1).replace(/index\.html$/, '');
  const text = visibleText(html);
  for (const r of RULES) {
    const list = hits.get(r.id)!;
    if (list.length >= 2000) continue;
    for (const m of text.matchAll(r.re)) {
      if (r.skip?.(m, text)) continue;
      const i = m.index ?? 0;
      list.push({ page, near: text.slice(Math.max(0, i - 30), i + m[0].length + 30).replace(/\s+/g, ' ').trim() });
    }
  }
  for (const near of listDups(html)) dups.push({ page, near });
}

type Row = { id: string; level: 'error' | 'warn'; title: string; hits: Hit[] };
const rows: Row[] = [...RULES.map((r) => ({ id: r.id, level: r.level, title: r.title, hits: hits.get(r.id)! })), { id: 'list-dup', level: 'warn', title: '같은 목록에 똑같은 줄이 두 번', hits: dups }];
const bad = rows.filter((r) => r.hits.length);
const errs = bad.filter((r) => r.level === 'error'), warns = bad.filter((r) => r.level === 'warn');
const md = [
  errs.length ? `### ✗ 화면 글자 검사: 막는 문제 ${errs.length}가지` : '### ✓ 화면 글자 검사 통과',
  ...bad.map((r) => `\n**${r.level === 'error' ? '막음' : '알림'} · ${r.title}** ${r.hits.length.toLocaleString('ko-KR')}곳\n${r.hits.slice(0, 5).map((h) => `- \`${h.page}\` … ${h.near.replace(/`/g, "'")} …`).join('\n')}`),
  `\n<details><summary>규칙 ${rows.length}가지 · 쪽 ${files.length.toLocaleString('ko-KR')}개 (${((Date.now() - t0) / 1000).toFixed(1)}초)</summary>\n\n| 규칙 | 구분 | 곳 |\n|---|---|---:|\n${rows.map((r) => `| ${r.title} | ${r.level === 'error' ? '막음' : '알림'} | ${r.hits.length} |`).join('\n')}\n\n</details>\n`,
].join('\n');
if (out) writeFileSync(out, md);
console.log(md);
console.log(errs.length ? `✗ 막는 문제 ${errs.length}가지` : `✓ 막는 문제 없음${warns.length ? ` (알림 ${warns.length}가지)` : ''}`);
if (!files.length) { console.log(`✗ ${root}/ 에 HTML이 없어요. 빌드 뒤에 돌려 주세요.`); process.exit(1); }
if (errs.length) process.exit(1);
