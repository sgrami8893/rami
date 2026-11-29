// 아파트 동 통계를 건물별 자료(src/data/rent-buildings)에서 만들어 rent-stats.json의 byType.apt에 넣는다(2026-11-27).
// 다음 수집(npm run fetch-rent -- --apt, 또는 자동 갱신)부터는 aggregate가 직접 만들므로 이 스크립트는 그 전까지의 임시 다리다.
// 건물 자료에는 계약 구분(신규·갱신)이 없어 newCount·renewCount·usedRightCount는 0이다(화면은 0이면 그 줄을 안 보여 준다).
// 실행: node scripts/derive-apt-stats.ts (자동 갱신이 수집 뒤에 돌린다. 아파트 API 승인이 없어 건물 자료만 있을 때의 대비)
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { typeStats, type Deal, type RentStats } from './lib/rent.ts';
import type { BuildingFile } from './lib/rent-buildings.ts';

const OUT = 'src/data/rent-stats.json';
const stats = JSON.parse(readFileSync(OUT, 'utf8')) as RentStats;
// 수집(aggregate)이 이미 아파트 통계를 만들었으면(계약 구분 정보가 있음) 건드리지 않는다. 자동 갱신은 매번 이 스크립트를 돌린다
if (stats.areas.some((a) => a.byType.apt && a.byType.apt.newCount + a.byType.apt.renewCount > 0)) { console.log('수집 자료에 아파트 통계가 이미 있어요. 그대로 둬요.'); process.exit(0); }
const dir = 'src/data/rent-buildings';
const files = readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(`${dir}/${f}`, 'utf8')) as BuildingFile);
const ymOf = (from: string, m: number) => { const t = Number(from.slice(0, 4)) * 12 + Number(from.slice(5, 7)) - 1 + m; return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`; };
const groups = new Map<string, Deal[]>();
let n = 0;
for (const f of files) for (const r of f.b) {
  if (r[4] !== 2) continue;
  const [slug, dong] = r;
  for (const u of r[8]) for (let i = 1; i + 2 < u.length; i += 3) {
    const ym = ymOf(f.from, u[i]);
    if (ym < stats.from || ym > stats.to) continue;
    const d: Deal = { type: 'apt', code: '', dong, ym, deposit: u[i + 1], monthly: u[i + 2], area: u[0], buildYear: r[5] || null, renewal: null, usedRight: null };
    for (const k of [`${f.sido}/${slug}/`, `${f.sido}/${slug}/${dong}`]) { const xs = groups.get(k) ?? []; xs.push(d); groups.set(k, xs); }
    n++;
  }
}
let hit = 0;
for (const a of stats.areas) {
  delete a.byType.apt;
  const xs = groups.get(`${a.sido}/${a.sigungu}/${a.dong ?? ''}`);
  if (xs?.length) { a.byType.apt = typeStats(xs); hit++; }
}
writeFileSync(OUT, JSON.stringify(stats));
console.log(`아파트 거래 ${n.toLocaleString('ko-KR')}건(${stats.from}~${stats.to}) → 칸 ${hit}곳에 붙임`);
