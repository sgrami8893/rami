// 공중화장실 CSV → src/data/life/toilet.json (2026-12-01). 공공데이터포털 '공중화장실 정보'(행정안전부 지방행정 인허가, 시·도별 CSV,
// 이용허락범위 제한 없음)는 API가 없어서 사람이 내려받은 CSV를 읽는다. 원본 CSV는 저장소에 넣지 않는다.
// 사용: npm run build-toilet -- 서울.csv 경기.csv 인천.csv     (CP949·UTF-8 둘 다 읽음)
// 좌표: 원본에 좌표가 없다 → 동(법정동)은 지번주소로 붙이고, 지도 좌표는 PC에서 npm run geo-toilets(주소정보 내비게이션용DB)로
//   src/data/life/toilet-geo.json { 주소: [위도, 경도] } 을 만든다. CSV를 새로 받아도 좌표 파일은 그대로 이어 쓴다.
// 저장하는 것(사실 값만): 관리번호, 이름, 구분(공중·개방·이동 등), 주소, 개방시간, 비상벨·기저귀 교환대·장애인용 변기·입구 CCTV 있음 여부, 관리기관 전화.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { readdirSync, readFileSync } from 'node:fs';
import { decodeKorean, parseCsv } from './lib/csv.ts';
import { DongIndex, type EmdFeature } from './lib/life.ts';
import { toiletRow, type ToiletRow } from './lib/toilet.ts';

const files = process.argv.slice(2).filter((a) => !a.startsWith('--'));
if (!files.length) { console.error('CSV 파일 경로를 주세요: npm run build-toilet -- 서울.csv 경기.csv 인천.csv'); process.exit(1); }
const EMD = 'src/data/geo/emd', OUT = 'src/data/life/toilet.json';
const emd: Record<string, EmdFeature[]> = {};
for (const f of readdirSync(EMD)) if (f.endsWith('.json')) emd[f.slice(0, -5)] = JSON.parse(readFileSync(`${EMD}/${f}`, 'utf8')).features;
const idx = new DongIndex(emd);

const rows: ToiletRow[] = [];
const why: Record<string, number> = {};
let base = '';
const recs: Record<string, string>[] = [];
for (const f of files) {
  const [head, ...body] = parseCsv(decodeKorean(await readFile(f)).text);
  const H = head.map((h) => h.trim());
  for (const cells of body) recs.push(Object.fromEntries(H.map((h, i) => [h, (cells[i] ?? '').trim()])));
}
const orgSgg = new Map<string, string>();
for (const o of recs) toiletRow(o, idx, orgSgg); // 1번째: 기관 코드 → 시·군·구 배우기
{
  for (const o of recs) {
    const r = toiletRow(o, idx, orgSgg);
    if ('skip' in r) { why[r.skip] = (why[r.skip] ?? 0) + 1; continue; }
    rows.push(r.row);
    if (o['데이터기준일자'] > base) base = o['데이터기준일자'];
  }
}
const seen = new Set<string>();
const out = rows.filter((r) => (seen.has(r[0]) ? false : (seen.add(r[0]), true)))
  .sort((a, b) => a[4].localeCompare(b[4]) || a[1].localeCompare(b[1], 'ko'));
await mkdir('src/data/life', { recursive: true });
await writeFile(OUT, JSON.stringify({ base, rows: out }));
const noDong = out.filter((r) => !r[4]).length;
console.log(`공중화장실 ${out.length.toLocaleString('ko-KR')}곳 저장(기준일 ${base}), 동 못 찾음 ${noDong}곳`);
console.log('뺀 줄:', why);
