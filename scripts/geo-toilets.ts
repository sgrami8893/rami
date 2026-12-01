// 공중화장실 좌표 붙이기(2026-12-01). 원본 CSV에 좌표가 없어 주소로 건물 가운데 좌표를 찾는다(무인발급기 geo-kiosks와 같은 방법).
// 사용(국내 PC, .cache/juso/ 에 주소정보 내비게이션용DB를 풀어 둔 상태): npm run geo-toilets
//   → src/data/life/toilet-geo.json ({ 주소: [위도, 경도] }) 저장. 이 파일만 올리면 된다. 이미 찾은 주소는 그대로 둔다.
//   → 주소로 동을 못 찾았던 줄은 좌표로 동(법정동 경계)을 채워 toilet.json도 다시 저장한다 → 두 파일을 올리면 된다.
//   → 못 찾은 곳은 scripts/fixtures/out/toilet-geo-miss.json
// VWorld 지오코더는 쓰지 않는다(받은 결과 저장 금지 약관).
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { readdirSync, readFileSync } from 'node:fs';
import { loadRoadGeo } from './lib/juso-geo.ts';
import { DongIndex, type EmdFeature } from './lib/life.ts';

const JUSO = '.cache/juso', SRC = 'src/data/life/toilet.json', OUT = 'src/data/life/toilet-geo.json', MISS = 'scripts/fixtures/out/toilet-geo-miss.json';
const { rows } = JSON.parse(await readFile(SRC, 'utf8')) as { rows: string[][] };
const prev: Record<string, [number, number]> = existsSync(OUT) ? JSON.parse(await readFile(OUT, 'utf8')) : {};
console.log(`공중화장실 ${rows.length.toLocaleString('ko-KR')}곳, 주소정보 읽는 중(${JUSO})…`);
const geo = await loadRoadGeo(JUSO, (s) => console.log(s));
if (!geo.files.length) { console.error(`${JUSO} 폴더에 .txt 파일이 없어요. 주소정보 내비게이션용DB 압축을 이 폴더에 풀어 주세요.`); process.exit(1); }
const out: Record<string, [number, number]> = {};
const miss: { name: string; addr: string; why: string }[] = [];
for (const r of rows) {
  const addr = r[3];
  if (out[addr]) continue;
  if (prev[addr]) { out[addr] = prev[addr]; continue; }
  // '…로 38, 화정1동 행정복지센터'처럼 뒤에 붙은 건물 이름은 떼고 찾는다
  const q = addr.replace(/\s*,.*$/, '').replace(/\s*\(.*\)\s*$/, '');
  const g = geo.lookup(addr);
  const g2 = 'll' in g ? g : geo.lookup(q);
  if ('ll' in g2) out[addr] = g2.ll; else miss.push({ name: r[1], addr, why: g2.miss });
}
await writeFile(OUT, JSON.stringify(Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b, 'ko')))) + '\n');
await mkdir('scripts/fixtures/out', { recursive: true });
await writeFile(MISS, JSON.stringify(miss, null, 1) + '\n');
const emd: Record<string, EmdFeature[]> = {};
for (const f of readdirSync('src/data/geo/emd')) if (f.endsWith('.json')) emd[f.slice(0, -5)] = JSON.parse(readFileSync(`src/data/geo/emd/${f}`, 'utf8')).features;
const idx = new DongIndex(emd);
let filled = 0;
for (const r of rows) if (!r[4] && out[r[3]]) { const d = idx.find(out[r[3]][0], out[r[3]][1]); if (d) { r[4] = d.c; filled++; } }
const src = JSON.parse(await readFile(SRC, 'utf8'));
await writeFile(SRC, JSON.stringify({ ...src, rows }));
console.log(`좌표로 동을 채운 곳 ${filled.toLocaleString('ko-KR')}곳`);
const hit = rows.filter((r) => out[r[3]]).length;
console.log(`\n좌표 찾음 ${hit.toLocaleString('ko-KR')}곳 / ${rows.length.toLocaleString('ko-KR')}곳 (${Math.round((hit / rows.length) * 100)}%)`);
