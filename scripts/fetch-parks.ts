// 공원 경계 받기(2026-12-03). 자료: OpenStreetMap(© OpenStreetMap 기여자, ODbL) 수도권 leisure=park 넓이.
// 결과 src/data/life/parks.json: { at, src, rows: ParkRow[] } — 이름·가운데·넓이·바깥 경계(30m로 줄임). 걷는 공원만(scripts/lib/parks.ts keepPark).
// 실행: GitHub Actions(stream-data.yml, 매달, 천 물길과 같은 한국 OSM 파일). 클라우드 개발 환경은 OSM 서버에 못 닿는다.
//   npm run fetch-parks -- --file parks.geojsonseq   # osmium export(폴리곤) 결과
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { keepPark, ringArea, flatRing, type ParkRow } from './lib/parks.ts';
import type { LL } from './lib/streams.ts';

const fi = process.argv.indexOf('--file');
if (fi < 0) throw new Error('--file parks.geojsonseq 가 필요해요');
const BOX = [36.85, 126.2, 38.35, 127.9];
type G = { type: string; coordinates: number[][][] | number[][][][] };
const rows: ParkRow[] = [];
let seen = 0;
for (const line of readFileSync(process.argv[fi + 1], 'utf8').split('\n')) {
  const t = line.replace(/^\x1e/, '').trim(); if (!t) continue;
  const g = JSON.parse(t) as { geometry?: G; properties?: Record<string, string> };
  seen++;
  const p = g.properties ?? {}, name = (p['name:ko'] || p.name || '').trim();
  if (!g.geometry || !name) continue;
  // 여러 조각(MultiPolygon)이면 조각마다 바깥 고리. 넓이는 합, 경계는 가장 큰 조각
  const polys = (g.geometry.type === 'MultiPolygon' ? g.geometry.coordinates : [g.geometry.coordinates]) as number[][][][];
  let area = 0, big: { a: number; c: LL; r: LL[] } | null = null;
  for (const poly of polys) {
    const r = poly[0].map(([lon, lat]) => [lat, lon] as LL);
    if (r.length < 4) continue;
    const x = ringArea(r); area += x.a;
    if (!big || x.a > big.a) big = { ...x, r };
  }
  if (!big || !keepPark(name, area)) continue;
  if (big.c[0] < BOX[0] || big.c[0] > BOX[2] || big.c[1] < BOX[1] || big.c[1] > BOX[3]) continue;
  rows.push([name, Math.round(big.c[0] * 1e5) / 1e5, Math.round(big.c[1] * 1e5) / 1e5, Math.round(area), flatRing(big.r, area > 200_000 ? 40 : 25)]);
}
rows.sort((a, b) => b[3] - a[3]);
console.log(`공원 ${rows.length}곳 / 넓이 자료 ${seen}개. 큰 곳: ${rows.slice(0, 8).map((r) => `${r[0]} ${Math.round(r[3] / 10000)}만㎡`).join(', ')}`);
console.log(`한강공원: ${rows.filter((r) => /한강/.test(r[0])).map((r) => r[0]).join(', ')}`);
console.log(`점 ${rows.reduce((s, r) => s + r[4].length / 2, 0)}개`);
if (rows.length < 500) throw new Error(`공원이 너무 적어요(${rows.length}곳). 저장하지 않아요`);
mkdirSync('src/data/life', { recursive: true });
writeFileSync('src/data/life/parks.json', JSON.stringify({ at: new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10), src: 'OpenStreetMap', rows }));
console.log('저장 src/data/life/parks.json');
