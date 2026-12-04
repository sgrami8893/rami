// 공공임대 단지 좌표 붙이기(2026-12-04). 마이홈포털 단지정보 응답에 좌표가 없을 때 도로명주소로 건물 가운데 좌표를 찾는다(geo-toilets와 같은 방법).
// 사용(국내 PC, .cache/juso/ 에 주소정보 내비게이션용DB를 풀어 둔 상태): npm run geo-pubrent
//   → src/data/pubrent.json 의 need(좌표 없는 주소)를 찾아 src/data/pubrent-geo.json ({ 주소: [위도, 경도] })에 더한다. 이 파일만 올리면
//     다음 자동 받기(pubrent-data.yml)가 좌표를 붙인다. 이미 찾은 주소는 그대로 둔다.
// VWorld 지오코더는 쓰지 않는다(받은 결과 저장 금지 약관).
import { readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { loadRoadGeo } from './lib/juso-geo.ts';

const JUSO = '.cache/juso', SRC = 'src/data/pubrent.json', OUT = 'src/data/pubrent-geo.json';
if (!existsSync(SRC)) { console.log(`${SRC}가 아직 없어요. 자동 받기가 한 번 돈 뒤에 다시 해 주세요.`); process.exit(0); }
const { need = [] } = JSON.parse(await readFile(SRC, 'utf8')) as { need?: string[] };
const prev: Record<string, [number, number]> = existsSync(OUT) ? JSON.parse(await readFile(OUT, 'utf8')) : {};
const todo = need.filter((a) => !prev[a]);
if (!todo.length) { console.log('좌표를 찾을 공공임대 주소가 없어요.'); process.exit(0); }
console.log(`공공임대 주소 ${todo.length}곳, 주소정보 읽는 중(${JUSO})…`);
const geo = await loadRoadGeo(JUSO, (s) => console.log(s));
if (!geo.files.length) { console.error(`${JUSO} 폴더에 .txt 파일이 없어요. 주소정보 내비게이션용DB 압축을 이 폴더에 풀어 주세요.`); process.exit(1); }
let hit = 0;
for (const a of todo) {
  const g = geo.lookup(a);
  const g2 = 'll' in g ? g : geo.lookup(a.replace(/\s*,.*$/, '').replace(/\s*\(.*\)\s*$/, ''));
  if ('ll' in g2) { prev[a] = g2.ll; hit++; } else console.log(`  못 찾음: ${a} (${g2.miss})`);
}
await writeFile(OUT, JSON.stringify(Object.fromEntries(Object.entries(prev).sort(([a], [b]) => a.localeCompare(b, 'ko')))) + '\n');
console.log(`\n좌표 찾음 ${hit}곳 / ${todo.length}곳 → ${OUT}`);
