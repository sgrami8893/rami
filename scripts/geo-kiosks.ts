// 무인민원발급기 좌표 붙이기(2026-11-30 사용자 승인). 원천 자료에 좌표가 없어서 도로명주소로 건물 중심 좌표를 찾는다.
// 사용(국내 PC, .cache/juso/ 에 주소정보 내비게이션용DB를 풀어 둔 상태): npm run geo-kiosks
//   → src/data/kiosk-geo.json ({ 도로명주소: [위도, 경도] }) 저장. 이 파일만 올리면 된다(kiosks.json은 그대로, 자료를 새로 받아도 좌표 유지).
//   → 못 찾은 곳은 scripts/fixtures/out/kiosk-geo-miss.json 에 이유와 함께.
// VWorld 지오코더는 쓰지 않는다(받은 결과 저장 금지 약관). 좌표는 건물 가운데(층·출입구 아님).
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { loadRoadGeo } from './lib/juso-geo.ts';

const JUSO = '.cache/juso', OUT = 'src/data/kiosk-geo.json', MISS = 'scripts/fixtures/out/kiosk-geo-miss.json';
type K = { id: string; name: string; roadAddress: string | null; lat: number | null; lng: number | null };
const ks = JSON.parse(await readFile('src/data/kiosks.json', 'utf8')) as K[];
console.log(`무인발급기 ${ks.length.toLocaleString('ko-KR')}곳, 주소정보 읽는 중(${JUSO})…`);
const geo = await loadRoadGeo(JUSO, (s) => console.log(s));
if (!geo.files.length) { console.error(`${JUSO} 폴더에 .txt 파일이 없어요. 주소정보 내비게이션용DB 압축을 이 폴더에 풀어 주세요.`); process.exit(1); }
const out: Record<string, [number, number]> = {};
const miss: { name: string; addr: string | null; why: string }[] = [];
for (const k of ks) {
  if (!k.roadAddress) { miss.push({ name: k.name, addr: null, why: '도로명주소 없음' }); continue; }
  if (out[k.roadAddress]) continue;
  const r = geo.lookup(k.roadAddress);
  if ('ll' in r) out[k.roadAddress] = r.ll; else miss.push({ name: k.name, addr: k.roadAddress, why: r.miss });
}
const sorted = Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b, 'ko')));
await writeFile(OUT, JSON.stringify(sorted) + '\n');
await mkdir('scripts/fixtures/out', { recursive: true });
await writeFile(MISS, JSON.stringify(miss, null, 1) + '\n');
const hit = ks.filter((k) => k.roadAddress && out[k.roadAddress]).length;
const why = miss.reduce<Record<string, number>>((a, m) => { const w = m.why.replace(/'.*'/, "'…'"); a[w] = (a[w] ?? 0) + 1; return a; }, {});
console.log(`\n좌표 찾음 ${hit.toLocaleString('ko-KR')}곳 / ${ks.length.toLocaleString('ko-KR')}곳 (${Math.round((hit / ks.length) * 100)}%)`);
console.log('못 찾은 이유:', why);
console.log(`→ ${OUT} 를 GitHub src/data 에 올려 주세요. 못 찾은 목록: ${MISS}`);
