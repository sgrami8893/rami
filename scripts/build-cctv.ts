// 밤길 CCTV(2026-12-03 1인 세입자 밤길): 행정안전부 전국CCTV표준데이터(공공데이터포털 15013094, 이용허락 제한 없음, 시·도별 CSV).
// API가 없어서(사용자 확인 2026-12-03) 사람이 내려받은 CSV를 읽는다. 원본 CSV는 저장소에 넣지 않는다.
// 사용: npm run build-cctv -- CCTV_서울.csv CCTV_경기.csv CCTV_인천.csv   (CP949·UTF-8 둘 다 읽음)
//   PC에서는 .cache/inbox/ 에 파일 이름에 'CCTV'가 든 CSV를 넣고 npm run pc-refresh 하면 이 스크립트가 돈다.
// 남기는 것: 설치 목적이 '생활방범'·'다목적'인 것의 위도·경도·카메라 대수뿐(위치만, 개수 비교·점수 금지 — 지도에 점으로만).
// 결과 src/data/cctv.json { base: 데이터기준일자 가장 늦은 날, rows: [[위도, 경도, 카메라 대수], …] } (좌표 5자리)
import { readFile, writeFile } from 'node:fs/promises';
import { decodeKorean, parseCsv } from './lib/csv.ts';
const files = process.argv.slice(2).filter((a) => !a.startsWith('--'));
if (!files.length) { console.error('CSV 파일 경로를 주세요: npm run build-cctv -- CCTV_서울.csv CCTV_경기.csv CCTV_인천.csv'); process.exit(1); }
const KEEP = new Set(['생활방범', '다목적']);
const r5 = (v: string) => Math.round(Number(v) * 1e5) / 1e5;
const seen = new Set<string>();
const rows: [number, number, number][] = [];
let base = '', skip = 0;
for (const f of files) {
  const [head, ...body] = parseCsv(decodeKorean(await readFile(f)).text);
  const H = head.map((h) => h.trim()), at = (k: string) => H.indexOf(k);
  const iP = at('설치목적구분'), iLa = at('WGS84위도'), iLo = at('WGS84경도'), iN = at('카메라대수'), iD = at('데이터기준일자');
  if (iP < 0 || iLa < 0 || iLo < 0) throw new Error(`${f}: 칸 이름이 달라요(${H.slice(0, 8).join(',')}…)`);
  for (const c of body) {
    if (!KEEP.has((c[iP] ?? '').trim())) continue;
    const a = r5(c[iLa]), b = r5(c[iLo]);
    if (!a || !b || a < 36.8 || a > 38.4 || b < 126 || b > 127.9) { skip++; continue; }
    const k = `${a},${b}`; if (seen.has(k)) continue; seen.add(k);
    rows.push([a, b, Math.max(1, Math.min(99, Number(c[iN]) || 1))]);
    const d = (c[iD] ?? '').trim(); if (/^\d{4}-\d{2}-\d{2}$/.test(d) && d > base) base = d;
  }
}
console.log(`CCTV 생활방범·다목적 ${rows.length.toLocaleString()}곳(좌표 이상 ${skip}), 기준일 ${base}`);
if (rows.length < 10000) throw new Error('너무 적어요. 저장하지 않아요');
await writeFile('src/data/cctv.json', JSON.stringify({ base, rows }));
console.log('저장 src/data/cctv.json');
