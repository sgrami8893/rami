// 건물 정보(건축물대장 표제부)를 건축HUB '대용량 데이터 제공' 통째 파일로 채운다(2026-12-07).
// 왜: API는 하루 약 60번 부르면 빈 응답이 와서 2.7%에서 멈췄다(#404). 통째 파일은 전국 표제부가 한 번에 들어 있다.
//
// 파일 받는 곳(로그인 없음): https://www.hub.go.kr/portal/opn/lps/idx-lgcpt-pvsn-srvc-list.do
//   구분 '건축물대장' → '표제부 (YYYY년 MM월)' 전체 다운로드 → 목적 '웹사이트개발' → 확인. '총괄표제부'도 같은 방법(단지 주차 대수).
//   매달 20일에 지난달 자료가 올라온다. 이용허락: 공공데이터포털 같은 자료(15044720)가 '이용허락범위 제한 없음'.
// 쓰는 법(PC): 받은 zip을 압축 풀지 말고 .cache/inbox/ 에 넣고 npm run pc-refresh (또는 아래 직접)
//   npm run build-bld-file -- <표제부.zip|txt> [총괄표제부.zip|txt] [--dry]
//   어느 파일이 표제부인지는 칸 수로 알아본다(표제부 77칸, 총괄표제부 64칸). --dry는 바뀌는 숫자만 보여 주고 저장 안 함.
// 하는 일: 우리 전월세·매매 건물 지번(수도권 집, fetch-bld.ts와 같은 목록)에 해당하는 줄만 골라 API와 같은 규칙(scripts/lib/bld-sum.ts)으로 요약해
//   src/data/bld-reg/{sido}.json에 덮어쓴다. 파일에 없는 지번은 miss로 적어 API가 90일 동안 다시 부르지 않게 한다.
//   지난 값과 칸별로 몇 곳이 바뀌었는지 bld-reg.report.json의 file.changed에 남긴다(달마다 얼마나 바뀌는지 확인용).
// 저장하지 않는 것: 층수·높이·내진·에너지 등급(사이트 원칙). 상가동은 bld-sum.ts가 집 동만 골라 뺀다.
import { spawn } from 'node:child_process';
import { createReadStream, existsSync } from 'node:fs';
import { basename } from 'node:path';
import { summarize, num, type Item, type Reg } from './lib/bld-sum.ts';
import { loadEmdCodes, loadTargets, loadRegFiles, saveRegFiles, type Target } from './lib/bld-targets.ts';

const args = process.argv.slice(2);
const DRY = args.includes('--dry');
const inputs = args.filter((a) => !a.startsWith('--'));
if (!inputs.length) { console.error('표제부 파일(zip 또는 txt) 경로를 넣어 주세요. 예: npm run build-bld-file -- .cache/inbox/표제부.zip'); process.exit(1); }
for (const f of inputs) if (!existsSync(f)) { console.error(`파일이 없어요: ${f}`); process.exit(1); }

/** zip이면 압축을 풀지 않고 안의 첫 파일을 흘려 읽는다(Windows 10+ tar.exe, 리눅스 unzip) */
function open(file: string): NodeJS.ReadableStream {
  if (!/\.zip$/i.test(file)) return createReadStream(file);
  const [cmd, a] = process.platform === 'win32' ? ['tar', ['-xOf', file]] : ['unzip', ['-p', file]];
  const p = spawn(cmd, a, { stdio: ['ignore', 'pipe', 'inherit'] });
  p.on('error', (e) => { console.error(`${cmd}로 zip을 못 열었어요: ${e.message}. 압축을 풀어 txt 경로를 넣어 주세요.`); process.exit(1); });
  return p.stdout;
}

/** 줄 단위로 읽기. 인코딩(UTF-8/EUC-KR)과 구분자(| , 탭)는 앞부분을 보고 정한다 */
async function* lines(file: string): AsyncGenerator<string[]> {
  let dec: TextDecoder | null = null, sep = '|', rest = '';
  for await (const chunk of open(file) as AsyncIterable<Buffer>) {
    if (!dec) {
      const head = chunk.subarray(0, Math.min(chunk.length, 1 << 16));
      try { new TextDecoder('utf-8', { fatal: true }).decode(head.subarray(0, head.lastIndexOf(10) + 1 || head.length)); dec = new TextDecoder('utf-8'); }
      catch { dec = new TextDecoder('euc-kr'); }
      const first = dec.decode(head).split('\n')[0];
      sep = [...['|', '\t', ',']].sort((x, y) => first.split(y).length - first.split(x).length)[0];
      dec = new TextDecoder(dec.encoding); // 앞부분 확인에 쓴 상태를 버린다
      console.log(`  ${basename(file)}: 글자 ${dec.encoding}, 구분자 '${sep === '\t' ? '탭' : sep}'`);
    }
    const text = rest + dec.decode(chunk, { stream: true });
    const parts = text.split('\n');
    rest = parts.pop() ?? '';
    for (const l of parts) yield l.replace(/\r$/, '').split(sep).map((x) => x.replace(/^"|"$/g, '').trim());
  }
  rest += dec?.decode() ?? '';
  if (rest.trim()) yield rest.replace(/\r$/, '').split(sep).map((x) => x.replace(/^"|"$/g, '').trim());
}

const pad4 = (s: string) => (s || '0').replace(/\D/g, '').padStart(4, '0').slice(-4);
const pkey = (sgg: string, bjd: string, plat: string, bun: string, ji: string) => `${sgg}${bjd}|${plat || '0'}|${pad4(bun)}|${pad4(ji)}`;

async function main() {
  const emd = await loadEmdCodes();
  const { want } = await loadTargets(emd);
  const byParcel = new Map<string, Target[]>();
  for (const t of want.values()) {
    const k = `${t.code10}|${t.p.plat}|${t.p.bun}|${t.p.ji}`;
    (byParcel.get(k) ?? byParcel.set(k, []).get(k)!).push(t);
  }
  const sggs = new Set([...want.values()].map((t) => t.code10.slice(0, 5)));
  console.log(`대상 지번 ${want.size.toLocaleString()}곳(시군구 ${sggs.size}곳)`);

  // 1) 파일 읽기: 칸 수로 표제부(77)·총괄표제부(64)를 가린다
  const title = new Map<string, Item[]>(), recap = new Map<string, number>();
  let month = '', titleSeen = 0;
  for (const f of inputs) {
    let kind: 'title' | 'recap' | '' = '', n = 0, hit = 0;
    for await (const c of lines(f)) {
      if (!kind) {
        kind = c.length >= 70 ? 'title' : c.length >= 60 ? 'recap' : '';
        if (!kind) { console.error(`  ${basename(f)}: 칸이 ${c.length}개라 표제부(77칸)·총괄표제부(64칸)가 아니에요 — 건너뜀`); break; }
        console.log(`  ${basename(f)}: ${kind === 'title' ? '표제부' : '총괄표제부'}(${c.length}칸)`);
      }
      n++;
      if (kind === 'title') {
        if (!/^\d{5}$/.test(c[8]) || !sggs.has(c[8])) continue; // 머리 줄·수도권 밖·우리 대상 아닌 시군구
        const k = pkey(c[8], c[9], c[10], c[11], c[12]);
        if (!byParcel.has(k)) continue;
        hit++;
        if (/^\d{8}$/.test(c[74]) && c[74] > month) month = c[74];
        const it: Item = {
          mainAtchGbCd: c[23], totArea: c[28], strctCdNm: c[32], mainPurpsCdNm: c[35], etcPurps: c[36], hhldCnt: c[40], fmlyCnt: c[41],
          rideUseElvtCnt: c[45], emgenUseElvtCnt: c[46], indrMechUtcnt: c[50], oudrMechUtcnt: c[52], indrAutoUtcnt: c[54], oudrAutoUtcnt: c[56],
          useAprDay: c[60], hoCnt: c[66],
        };
        (title.get(k) ?? title.set(k, []).get(k)!).push(it);
      } else {
        if (!/^\d{5}$/.test(c[10]) || !sggs.has(c[10])) continue;
        const k = pkey(c[10], c[11], c[12], c[13], c[14]);
        if (!byParcel.has(k)) continue;
        hit++;
        const p = num(c[38]) || num(c[39]) + num(c[41]) + num(c[43]) + num(c[45]);
        recap.set(k, (recap.get(k) ?? 0) + p);
      }
      if (n % 1_000_000 === 0) console.log(`    ${(n / 1e6).toFixed(0)}백만 줄…`);
    }
    if (kind === 'title') titleSeen++;
    console.log(`  ${basename(f)}: ${n.toLocaleString()}줄, 우리 지번 ${hit.toLocaleString()}줄`);
  }
  if (!titleSeen) { console.error('표제부 파일이 없어요(총괄표제부만으로는 못 채워요)'); process.exit(1); }

  // 2) 요약해 덮어쓰기 + 칸별로 바뀐 수 세기
  const files = await loadRegFiles();
  const today = new Date().toISOString().slice(0, 10);
  const NAMES = ['사용승인', '주용도', '구조', '세대', '가구', '호', '승강기', '주차', '동수', '연면적'];
  const changed: Record<string, number> = Object.fromEntries(NAMES.map((n) => [n, 0]));
  let got = 0, miss = 0, fresh = 0, same = 0, diff = 0;
  for (const [k, ts] of byParcel) {
    const items = title.get(k);
    const reg: Reg | null = items ? summarize(items, recap.get(k) ?? 0) : null;
    for (const t of ts) {
      const F = files.get(t.sido)!;
      if (!reg) { if (!F.r[t.key]) { F.miss[t.key] = today; miss++; } continue; }
      const old = F.r[t.key];
      if (!old) fresh++;
      else {
        let any = false;
        reg.forEach((v, i) => { if (JSON.stringify(v) !== JSON.stringify(old[i])) { changed[NAMES[i]]++; any = true; } });
        any ? diff++ : same++;
      }
      F.r[t.key] = reg; delete F.miss[t.key]; got++;
    }
  }
  const fileMonth = month ? `${month.slice(0, 4)}-${month.slice(4, 6)}` : '';
  console.log(`\n채움 ${got.toLocaleString()}곳(새로 ${fresh.toLocaleString()}, 그대로 ${same.toLocaleString()}, 바뀜 ${diff.toLocaleString()}), 파일에 없음 ${miss.toLocaleString()}곳, 자료 생성 ${month || '모름'}`);
  console.log(`칸별로 바뀐 곳(이미 있던 ${(same + diff).toLocaleString()}곳 중): ${NAMES.map((n) => `${n} ${changed[n]}`).join(', ')}`);
  if (DRY) { console.log('--dry: 저장하지 않았어요'); return; }
  for (const F of files.values()) F.source = `건축HUB 대용량 ${fileMonth}`;
  await saveRegFiles(files, want, today, { file: inputs.map((f) => basename(f)), got, miss }, { file: { at: today, month: fileMonth, got, fresh, same, diff, miss, changed } });
  console.log('저장: src/data/bld-reg/*.json, src/data/bld-reg.report.json');
}

main().catch((e) => { console.error(e); process.exit(1); });
