// 날짜별 자료 기록(2026-12-03 사용자 "모을 수 있는 자료는 모으면 좋지").
// 자료 갱신은 src/data를 덮어써서 지난 값이 화면에서 사라진다. 매주 한 번 동·건물 요약값을 날짜 폴더로 남겨,
// 시간이 쌓일수록 우리만 가진 흐름(동네 월세·재계약 오른 폭·막차·가게까지 분이 어떻게 바뀌었나)을 만든다.
//
//   node scripts/data-history.ts --out <기록 폴더>   (기본 .cache/history)
//
// 저장 위치: 이 저장소의 별도 브랜치 data-history(.github/workflows/data-history.yml이 거기에 커밋).
//   - 사이트 빌드(dev·main)에 안 들어가서 Pages 파일 한도·배포와 상관없고, 무료이고, 지워지지 않는다.
//   - 파일은 압축하지 않은 JSON, 한 줄에 한 곳 → git이 지난주와 다른 줄만 저장해 저장소가 천천히 큰다.
// 같은 내용이면 새로 쓰지 않는다(index.json의 hash로 비교). 건물 요약은 달마다 한 번만.
import { createServer } from 'vite';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { kstToday } from './lib/data-sources.ts';

const arg = (k: string) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };
const OUT = arg('--out') ?? '.cache/history';
const TODAY = arg('--date') ?? kstToday();
/** 한 달에 한 번만 남기는 큰 묶음 */
const MONTHLY = new Set(['bld']);

const README = `# 동네콕콕 날짜별 자료 기록

사이트 자료(dev 브랜치 src/data)는 갱신 때마다 덮어써져요. 이 브랜치는 매주 일요일 그 주의 동·건물 요약값을 날짜 폴더로 남겨요.
만드는 곳: dev 브랜치 \`scripts/data-history.ts\`(+ \`scripts/history/collect.ts\`), \`.github/workflows/data-history.yml\`.

- \`index.json\`: 묶음마다 칸 이름(cols)·설명·마지막으로 바뀐 날짜(last). 날짜마다 새로 쓴 묶음(dates).
- \`YYYY/YYYY-MM-DD/<묶음>.json\`: 그 주에 바뀐 묶음만 있어요. 어떤 날의 값은 그 날짜 이하에서 가장 최근 파일이에요.
- 묶음: rent(동·시군구 전월세 가운데 값·재계약 %), day(동마다 '여기 살면 하루' 숫자), bld(건물별 최근 12개월 요약, 달마다 한 번),
  care(법정동 약국·밤 병원 곳 수), park(공영주차장 곳·면 수), lasttrain(역별 막차), crowd(출근길 붐빔).
- 원자료(거래 한 건·가게 이름·전화)와 개인 정보는 없어요. 숫자는 만 원·분·곳 수.
- 이 브랜치는 사이트 빌드·배포와 상관없어요. dev·main에 병합하지 마세요.
`;

type Index = { about: string; sections: Record<string, { last: string; hash: string; note: string; cols?: string[]; at?: string | null }>; dates: Record<string, string[]> };

/** 한 줄에 한 곳(git이 바뀐 줄만 저장하도록) */
export function serialize(sec: any) {
  const { rows, data, ...head } = sec;
  const h = JSON.stringify(head).slice(0, -1);
  if (rows) return `${h},"rows":[\n${rows.map((r: unknown) => JSON.stringify(r)).join(',\n')}\n]}\n`;
  if (data && typeof data === 'object' && !Array.isArray(data)) return `${h},"data":{\n${Object.entries(data).map(([k, v]) => `${JSON.stringify(k)}:${JSON.stringify(v)}`).join(',\n')}\n}}\n`;
  return `${JSON.stringify(sec)}\n`;
}
/** 이번에 쓸 묶음(내용이 그대로거나, 달마다 묶음을 이번 달에 이미 썼으면 뺌) */
export function toWrite(idx: Index, today: string, hashes: Record<string, string>) {
  return Object.keys(hashes).filter((k) => {
    const p = idx.sections[k];
    if (!p) return true;
    if (p.hash === hashes[k]) return false;
    if (MONTHLY.has(k) && p.last.slice(0, 7) === today.slice(0, 7)) return false;
    return true;
  });
}

async function main() {
  const vite = await createServer({ configFile: false, root: process.cwd(), logLevel: 'error', appType: 'custom', server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true, include: [] } });
  let secs: Record<string, any>;
  try {
    const mod = await vite.ssrLoadModule('/scripts/history/collect.ts');
    secs = mod.collect();
  } finally { await vite.close(); }

  const idxPath = join(OUT, 'index.json');
  const idx: Index = existsSync(idxPath) ? JSON.parse(readFileSync(idxPath, 'utf8')) : { about: '동네콕콕 날짜별 자료 기록. 날짜 폴더마다 그 주에 바뀐 묶음만 있어요. 묶음마다 가장 최근 날짜는 sections[이름].last', sections: {}, dates: {} };
  const text: Record<string, string> = {}, hashes: Record<string, string> = {};
  for (const [k, v] of Object.entries(secs)) { text[k] = serialize(v); hashes[k] = createHash('sha256').update(text[k]).digest('hex').slice(0, 16); }
  const write = toWrite(idx, TODAY, hashes);
  const dir = join(OUT, TODAY.slice(0, 4), TODAY);
  for (const k of write) {
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, `${k}.json`), text[k]);
    const s = secs[k];
    idx.sections[k] = { last: TODAY, hash: hashes[k], note: s.note, ...(s.cols ? { cols: s.cols } : {}), at: s.at ?? null };
  }
  if (write.length) idx.dates[TODAY] = [...new Set([...(idx.dates[TODAY] ?? []), ...write])].sort();
  mkdirSync(OUT, { recursive: true });
  if (!existsSync(join(OUT, 'README.md'))) writeFileSync(join(OUT, 'README.md'), README);
  writeFileSync(idxPath, `${JSON.stringify(idx, null, 1)}\n`);
  const kb = (k: string) => `${k} ${Math.round(Buffer.byteLength(text[k]) / 1024)}KB${'rows' in secs[k] ? `·${secs[k].rows.length}줄` : ''}`;
  console.log(`[기록] ${TODAY} 새로 씀: ${write.length ? write.map(kb).join(', ') : '없음(지난번과 같음)'}`);
  const skip = Object.keys(secs).filter((k) => !write.includes(k));
  if (skip.length) console.log(`[기록] 그대로라 건너뜀: ${skip.join(', ')}`);
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error(e); process.exit(1); });
