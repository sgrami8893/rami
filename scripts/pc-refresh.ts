// PC 자료 갱신 한 번에(2026-12-01). 클라우드·GitHub에서 못 받는 자료(정부 사이트·juso 주소정보는 해외 접속 불가)를 사용자 PC에서 채운다.
//   npm run pc-refresh            # 할 수 있는 것을 전부 하고, GitHub에 올릴 파일 목록을 보여 준다
//   npm run pc-refresh -- --rent  # (점검 이슈가 '전월세 건물 좌표'를 말할 때만) 전월세를 다시 받아 새 건물 좌표까지 채운다(1시간쯤)
// 하는 일
//   1) .cache/inbox/ 에 넣어 둔 내려받은 파일 처리
//        무인민원발급기 CSV 2개(파일 이름에 '설치정보'·'발급제증명') → npm run update-data
//        공중화장실 CSV(파일 이름에 '화장실', 시·도별 여러 개)        → npm run build-toilet
//        전국CCTV표준데이터 CSV(파일 이름에 'CCTV', 시·도별 여러 개)   → npm run build-cctv
//        건축HUB 건축물대장 표제부·총괄표제부 통째 파일(.zip/.txt, 달마다) → npm run build-bld-file (칸 수로 알아봄)
//      처리한 파일은 .cache/inbox/done/ 으로 옮긴다.
//   2) .cache/juso/ 에 주소정보 내비게이션용DB가 있으면 좌표 채우기: 무인발급기·주차장(geo-kiosks), 공중화장실(geo-toilets), 공공임대 단지(geo-pubrent)
//   3) 전세대출 금리표를 주택도시기금 공식 페이지와 맞춰 보기(npm run fetch-loan)
//   4) 바뀐 src/data 파일 목록과 올릴 곳 안내
// 무엇이 오래됐는지는 매주 GitHub 이슈('PC에서 자료 갱신할 때예요')가 알려 준다. 자세한 표: docs/data-sources.md
import { existsSync, readdirSync, mkdirSync, renameSync, statSync } from 'node:fs';
import { spawnSync, execFileSync } from 'node:child_process';
import { join } from 'node:path';

const INBOX = '.cache/inbox', JUSO = '.cache/juso';
const flag = (k: string) => process.argv.includes(k);
const done: string[] = [], skipped: string[] = [], failed: string[] = [];
const q = (s: string) => `"${s.replace(/"/g, '\\"')}"`;
function run(script: string, args: string[] = []): boolean {
  console.log(`\n▶ npm run ${script}${args.length ? ` -- ${args.join(' ')}` : ''}`);
  const r = spawnSync(`npm run ${script}${args.length ? ` -- ${args.map(q).join(' ')}` : ''}`, { stdio: 'inherit', shell: true });
  return r.status === 0;
}
const step = (name: string, ok: boolean) => (ok ? done : failed).push(name);

mkdirSync(INBOX, { recursive: true });
const inbox = readdirSync(INBOX).filter((n) => statSync(join(INBOX, n)).isFile() && /\.csv$/i.test(n));
const moveDone = (names: string[]) => { mkdirSync(join(INBOX, 'done'), { recursive: true }); for (const n of names) renameSync(join(INBOX, n), join(INBOX, 'done', `${new Date().toISOString().slice(0, 10)}-${n}`)); };

// 1) 내려받은 파일
const kioskMain = inbox.find((n) => n.includes('설치정보'));
const kioskDocs = inbox.find((n) => n.includes('발급제증명'));
if (kioskMain) {
  const ok = run('update-data', [join(INBOX, kioskMain), ...(kioskDocs ? ['--docs', join(INBOX, kioskDocs)] : [])]);
  step('무인민원발급기 목록', ok);
  if (ok) moveDone([kioskMain, ...(kioskDocs ? [kioskDocs] : [])]);
} else skipped.push(`무인민원발급기: ${INBOX} 에 '…설치정보….csv'가 없어요(새로 받을 때만 필요)`);

const toilets = inbox.filter((n) => n.includes('화장실'));
if (toilets.length) {
  const ok = run('build-toilet', toilets.map((n) => join(INBOX, n)));
  step('공중화장실 목록', ok);
  if (ok) moveDone(toilets);
} else skipped.push(`공중화장실: ${INBOX} 에 '…화장실….csv'가 없어요(새로 받을 때만 필요)`);

// 밤길 CCTV(2026-12-03): 전국CCTV표준데이터 시·도별 CSV(파일 이름에 'CCTV')
const cctv = inbox.filter((n) => /cctv/i.test(n));
if (cctv.length) {
  const ok = run('build-cctv', cctv.map((n) => join(INBOX, n)));
  step('밤길 CCTV', ok);
  if (ok) moveDone(cctv);
} else skipped.push(`밤길 CCTV: ${INBOX} 에 '…CCTV….csv'가 없어요(새로 받을 때만 필요)`);

// 건물 정보(2026-12-07): 건축HUB '대용량 데이터 제공'의 건축물대장 표제부(+총괄표제부) zip/txt. 이름이 제각각이라 zip·txt는 모두 넘기고 칸 수로 가린다
const bldFiles = readdirSync(INBOX).filter((n) => statSync(join(INBOX, n)).isFile() && /\.(zip|txt)$/i.test(n));
if (bldFiles.length) {
  const ok = run('build-bld-file', bldFiles.map((n) => join(INBOX, n)));
  step('건물 정보(건축물대장 통째 파일)', ok);
  if (ok) moveDone(bldFiles);
} else skipped.push(`건물 정보: ${INBOX} 에 건축물대장 표제부 zip이 없어요(달마다 20일 뒤 새로 받기 — docs/data-sources.md '건물 정보')`);

// 2) 좌표
const hasJuso = existsSync(JUSO) && (readdirSync(JUSO, { recursive: true }) as string[]).some((n) => /\.txt$/i.test(n));
if (hasJuso) {
  step('무인발급기·주차장 좌표', run('geo-kiosks'));
  if (existsSync('src/data/life/toilet.json')) step('공중화장실 좌표', run('geo-toilets'));
  if (existsSync('src/data/pubrent.json')) step('공공임대 단지 좌표', run('geo-pubrent'));
  if (flag('--rent')) step('전월세(새 건물 좌표)', run('fetch-rent', ['--apt']));
} else skipped.push(`좌표: ${JUSO} 에 주소정보 내비게이션용DB(.txt)가 없어요 → juso.go.kr '내비게이션용DB'(전체분)를 받아 이 폴더에 풀어 주세요`);

// 3) 전세대출 금리표(주택도시기금, 해외 접속 불가) — 공식 페이지와 맞춰 보고 맞으면 사이트에 보이게(scripts/fetch-loan.ts)
step('전세대출 금리표(주택도시기금)', run('fetch-loan'));

// 4) 결과
console.log('\n──────── 결과 ────────');
for (const s of done) console.log(`✓ ${s}`);
for (const s of failed) console.log(`✗ ${s} (위 메시지를 확인해 주세요)`);
for (const s of skipped) console.log(`· ${s}`);
let changed: string[] = [];
try { changed = execFileSync('git', ['status', '--porcelain', '--', 'src/data'], { encoding: 'utf8' }).split('\n').filter(Boolean).map((l) => l.slice(3)); } catch { /* git 없음 */ }
if (changed.length) {
  console.log('\nGitHub에 올릴 파일(폴더별로 https://github.com/sgrami8893/rami/upload/main/<폴더> 에서 Add files → Upload files):');
  for (const f of changed) console.log(`  ${f}`);
} else console.log('\n바뀐 자료가 없어요. 올릴 파일이 없어요.');
process.exit(failed.length ? 1 : 0);
