// 가짜 매매 자료(시안·화면 점검 전용, 2026-11-30). 실제 거래가 아니다. SALE_PREVIEW=1 빌드에서만 쓰고 커밋하지 않는다(.gitignore).
// 지금 있는 전월세 건물 파일에서 전세가 있는 면적마다 매매 0~3건을 지어낸다(전세가율이 그럴듯한 범위에 오도록).
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import type { BuildingFile } from './lib/rent-buildings.ts';
import type { SaleFile, SaleRow } from './lib/sale.ts';

let s = 11; const r = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
const IN = 'src/data/rent-buildings', OUT = 'src/data/sale-buildings.mock';
mkdirSync(OUT, { recursive: true });
const RATIO: Record<number, [number, number]> = { 0: [0.6, 0.95], 1: [0.7, 0.98], 2: [0.42, 0.75] };
let n = 0;
for (const f of readdirSync(IN).filter((x) => x.endsWith('.json'))) {
  const src = JSON.parse(readFileSync(`${IN}/${f}`, 'utf8')) as BuildingFile;
  const span = (Number(src.to.slice(0, 4)) - Number(src.from.slice(0, 4))) * 12 + Number(src.to.slice(5, 7)) - Number(src.from.slice(5, 7));
  const b: SaleRow[] = [];
  for (const row of src.b) {
    if (r() < 0.35) continue;
    const [lo, hi] = RATIO[row[4]];
    const base = lo + r() * (hi - lo);
    const units: number[][] = [];
    for (const u of row[8]) {
      const je: number[] = []; for (let i = 1; i + 2 < u.length; i += 3) if (u[i + 2] === 0) je.push(u[i + 1]);
      if (!je.length) continue;
      const k = Math.floor(r() * (row[4] === 2 ? 5 : 3));
      if (!k) continue;
      je.sort((a, c) => a - c);
      const mid = je[Math.floor(je.length / 2)];
      const deals: number[] = [];
      for (let i = 0; i < k; i++) { const m = Math.floor(r() * (span + 1)); const p = Math.round(mid / (base * (0.95 + r() * 0.1)) / 100) * 100; deals.push(m, p); n++; }
      const pairs: [number, number][] = []; for (let i = 0; i < deals.length; i += 2) pairs.push([deals[i], deals[i + 1]]);
      pairs.sort((a, c) => a[0] - c[0]);
      units.push([u[0], ...pairs.flat()]);
    }
    if (units.length) b.push([row[0], row[1], row[2], row[4], units]);
  }
  const out: SaleFile = { v: 1, sido: src.sido, from: src.from, to: src.to, generatedAt: src.generatedAt, isMock: true, b };
  writeFileSync(`${OUT}/${f}`, JSON.stringify(out));
}
console.log(`가짜 매매 ${n.toLocaleString('ko-KR')}건 → ${OUT}/`);
