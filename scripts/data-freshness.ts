// 자료 신선도 점검(2026-12-01). scripts/lib/data-sources.ts 등록표를 읽어 오래된 자료·좌표 빠짐·등록 안 된 새 파일·키 만료를 찾는다.
//   npm run data-freshness                          # 화면에 결과
//   npm run data-freshness -- --out f.md --json r.json   # 이슈 본문·판정 결과 파일(매주 .github/workflows/data-freshness.yml)
// 기준일은 보고서 값(fetchedAt 등)이 있으면 그것, 없으면 그 파일을 마지막으로 바꾼 커밋 날짜(전체 기록이 있어야 정확).
import { readFileSync, existsSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { judge, reportMarkdown, kstToday, type Ctx } from './lib/data-sources.ts';
import { checkAll, consistencyMarkdown } from './lib/consistency.ts';

const args = process.argv.slice(2);
const arg = (k: string) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : ''; };

const cache = new Map<string, any>();
const ctx: Ctx = {
  today: arg('--today') || kstToday(),
  exists: (p) => existsSync(p),
  json: (p) => {
    if (!cache.has(p)) { let v = null; try { v = JSON.parse(readFileSync(p, 'utf8')); } catch { /* 없음 */ } cache.set(p, v); }
    return cache.get(p);
  },
  gitDate: (p) => {
    try { const s = execFileSync('git', ['log', '-1', '--format=%cI', '--', p], { encoding: 'utf8' }).trim(); return s ? new Date(new Date(s).getTime() + 9 * 3600e3).toISOString().slice(0, 10) : null; } catch { return null; }
  },
};

const walk = (dir: string): string[] => readdirSync(dir).flatMap((n) => { const p = join(dir, n); return statSync(p).isDirectory() ? walk(p) : [p]; });
const tracked = new Set(execFileSync('git', ['ls-files', 'src/data'], { encoding: 'utf8' }).split('\n').filter(Boolean));
const files = walk('src/data').filter((p) => tracked.has(p));

const r = judge(ctx, files);
// 워크플로가 넘겨주는 공휴일 받기 결과(활용신청 전이면 실패)
if (process.env.HOLIDAYS_OUTCOME === 'failure') r.findings.push({ id: 'holidays', name: '공휴일(영업 중 표시)', mode: 'auto', how: '공공데이터포털에서 한국천문연구원_특일 정보(15012690) 활용신청 — 승인되면 매주 자동으로 받아요', text: '공휴일 API에서 받지 못했어요(등록되지 않은 키면 활용신청 필요)' });
// 자료 정합성(2026-12-01 사용자 "검사 꾸준히"): 자료끼리 맞지 않는 것도 같은 이슈에 적는다(scripts/lib/consistency.ts)
let cons: ReturnType<typeof checkAll> = [];
try { cons = checkAll().filter((c) => c.n > 0); } catch (e) { cons = [{ id: 'consistency-crash', level: 'error', title: '정합성 점검이 실행되지 않음', n: 1, samples: [String((e as Error).message).slice(0, 200)] }]; }
const md = consistencyMarkdown(cons) + (cons.length ? '\n' : '') + reportMarkdown(r, ctx.today);
const count = r.findings.length + r.unowned.length + cons.length;
const fingerprint = [...r.findings.map((f) => `${f.id}:${f.text.replace(/\d+/g, '#')}`), ...r.unowned, ...cons.map((c) => `cons:${c.id}`)].sort().join('|');

if (arg('--out')) writeFileSync(arg('--out'), md + '\n');
if (arg('--json')) writeFileSync(arg('--json'), JSON.stringify({ count, fingerprint, pc: r.findings.filter((f) => f.mode === 'pc').map((f) => f.id) }) + '\n');
console.log(count ? `알릴 것 ${count}개\n` : '모든 자료가 기준 안이에요\n');
console.log(md);
