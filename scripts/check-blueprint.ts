// PR 검사 '설계도 같이 고쳤나': base와 비교해 바뀐 파일을 보고 scripts/lib/blueprint-rule.ts 규칙으로 판단해요.
// 쓰는 법: BASE_REF=dev PR_BODY="..." node scripts/check-blueprint.ts
import { execFileSync } from 'node:child_process';
import { checkBlueprint } from './lib/blueprint-rule.ts';

const base = process.env.BASE_REF || 'dev';
const files = execFileSync('git', ['diff', '--name-only', `origin/${base}...HEAD`], { encoding: 'utf8' }).split('\n').filter(Boolean);
const r = checkBlueprint(files, process.env.PR_BODY);
console.log(r.ok ? `통과: ${r.why}` : `걸림: ${r.why}`);
if (r.screen.length) console.log('바뀐 화면·기능 파일:\n' + r.screen.map((f) => '  ' + f).join('\n'));
if (!r.ok) process.exit(1);
