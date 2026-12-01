// 천(하천) 물길 받기(2026-12-01 사용자 '천 같은 것도 은근 좋은 생활권, 러닝하기도 좋고').
// 자료: OpenStreetMap(© OpenStreetMap 기여자, ODbL). 수도권 이름이 '…천'인 물길(waterway=river·stream·canal)만.
//   덮인 물길(복개·암거: tunnel·covered)은 걸을 수 있는 천변이 아니라 뺀다. 이어진 조각 합이 2km 안 되는 짧은 도랑도 뺀다.
//   공공 하천망(브이월드)은 약관상 내려받아 저장할 수 없어서(19조 6항) 쓰지 않는다.
// 결과 src/data/life/streams.json: { at, rows: [{ id, n, km, w: [[위도,경도,위도,경도,…], …] }] } (선은 약 12m로 줄임)
// 실행: GitHub Actions(stream-data.yml, 매달). 클라우드 개발 환경은 Overpass에 못 닿는다.
//   npm run fetch-streams            # 수도권 전체
//   npm run fetch-streams -- --sample  # 마포 근처만(형식 확인, 저장 안 함)
import { writeFileSync, mkdirSync } from 'node:fs';
import { simplify, keepWay, clusterWays, lenKm, type Way } from './lib/streams.ts';

const sample = process.argv.includes('--sample');
const BOX = sample ? [37.54, 126.88, 37.6, 126.96] : [36.85, 126.2, 38.35, 127.9];
const Q = `[out:json][timeout:600][maxsize:1073741824];way["waterway"~"^(river|stream|canal)$"]["name"~"천$"](${BOX.join(',')});out tags geom;`;
const HOSTS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];

type El = { id: number; tags?: Record<string, string>; geometry?: { lat: number; lon: number }[] };
async function get(): Promise<El[]> {
  let last = '';
  for (let round = 0; round < 2; round++) for (const h of HOSTS) {
    try {
      const r = await fetch(h, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', 'user-agent': 'data-refresh-script/1.0' }, body: 'data=' + encodeURIComponent(Q), signal: AbortSignal.timeout(660_000) });
      if (!r.ok) { last = `${h} → HTTP ${r.status}`; console.log(last); continue; }
      const j = (await r.json()) as { elements?: El[] };
      if (!j.elements?.length) { last = `${h} → 빈 응답`; console.log(last); continue; }
      console.log(`${h} → ${j.elements.length}개`);
      return j.elements;
    } catch (e) { last = `${h} → ${(e as Error).message}`; console.log(last); }
    await new Promise((ok) => setTimeout(ok, 20_000));
  }
  throw new Error(`Overpass에서 받지 못했어요: ${last}`);
}

const els = await get();
const ways: Way[] = els.filter((e) => e.geometry && e.geometry.length > 1 && keepWay(e.tags ?? {}))
  .map((e) => ({ n: (e.tags!['name:ko'] || e.tags!.name).trim(), p: e.geometry!.map((g) => [g.lat, g.lon] as [number, number]) }));
console.log(`덮이지 않은 물길 조각 ${ways.length}/${els.length}`);
const groups = clusterWays(ways).filter((g) => g.km >= 2).sort((a, b) => b.km - a.km);
const rows = groups.map((g, i) => ({ id: `w${i + 1}`, n: g.n, km: Math.round(g.km * 10) / 10, w: g.ways.map((p) => simplify(p, 12).flatMap(([a, b]) => [Math.round(a * 1e5) / 1e5, Math.round(b * 1e5) / 1e5])) }));
console.log(`물길 ${rows.length}개(2km 이상). 긴 것: ${rows.slice(0, 12).map((r) => `${r.n} ${r.km}km`).join(', ')}`);
console.log(`점 ${rows.reduce((s, r) => s + r.w.reduce((t, w) => t + w.length / 2, 0), 0)}개, 전체 ${lenKm(groups.flatMap((g) => g.ways)).toFixed(0)}km`);
if (sample) process.exit(0);
if (rows.length < 50) throw new Error(`물길이 너무 적어요(${rows.length}개). 저장하지 않아요`);
mkdirSync('src/data/life', { recursive: true });
const at = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
writeFileSync('src/data/life/streams.json', JSON.stringify({ at, src: 'OpenStreetMap', rows }));
console.log(`저장 src/data/life/streams.json (${rows.length}개)`);
