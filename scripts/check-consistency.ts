// 자료 정합성 점검(2026-12-01). 규칙은 scripts/lib/consistency.ts.
//   npm run check-consistency                 # 화면에 결과, 막는 문제(error)가 있으면 실패
//   npm run check-consistency -- --out f.md   # 결과를 파일로(GitHub 요약용)
import { writeFileSync } from 'node:fs';
import { checkAll, errorsOf, warnsOf, consistencyMarkdown } from './lib/consistency.ts';

const args = process.argv.slice(2);
const out = args.includes('--out') ? args[args.indexOf('--out') + 1] : '';
const t0 = Date.now();
const cs = checkAll();
const md = consistencyMarkdown(cs) || '### ✓ 자료 정합성 점검 통과\n';
const table = ['| 점검 | 구분 | 건수 |', '|---|---|---:|', ...cs.map((c) => `| ${c.title} | ${c.level === 'error' ? '막음' : '알림'} | ${c.n.toLocaleString('ko-KR')} |`)].join('\n');
const text = `${md}\n<details><summary>점검 ${cs.length}가지 (${((Date.now() - t0) / 1000).toFixed(1)}초)</summary>\n\n${table}\n\n</details>\n`;
if (out) writeFileSync(out, text);
console.log(text);
const e = errorsOf(cs), w = warnsOf(cs);
console.log(e.length ? `✗ 막는 문제 ${e.length}가지` : `✓ 막는 문제 없음${w.length ? ` (알림 ${w.length}가지)` : ''}`);
if (e.length) process.exit(1);
