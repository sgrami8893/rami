// 건물 '창밖·밤길' 자료 받기(2026-12-03 사용자 B안). 결과 src/data/life/night.json:
//   { at, barsAt, rail: [{ n, p: [위도, 경도, …] }], road: [...], bars: [위도, 경도, …] }
// - 지상 철길·큰 도로: OpenStreetMap(© OpenStreetMap 기여자, ODbL) — 워크플로(night-data.yml)가 Geofabrik 한국 파일을 osmium으로 거른 것.
//   땅 밑(터널·지하)은 뺀다. 철길 이름은 노선 관계(route=subway·train)에서 '1호선'처럼 붙인다.
// - 유흥·단란주점: 행정안전부 식품 유흥주점영업(15154890)·단란주점영업(15154883) 조회서비스, 영업 중인 곳만, 수도권만.
//   좌표만 남긴다(이름·주소 저장 안 함). 받기에 실패하면 예전 업소 자료를 그대로 둔다.
// 실행: npm run fetch-night -- --rail rail.geojsonseq --road road.geojsonseq --rel rel.opl  (DATA_GO_KR_KEY 필요)
//   --no-bars  업소는 받지 않고 예전 것 유지
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { keepRail, keepRoad, lineLabel, tm5174 } from './lib/night.ts';
import { simplify, type LL } from './lib/streams.ts';
import { resolveRegion } from './lib/regions.ts';

const arg = (k: string, d = '') => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const OUT = 'src/data/life/night.json';
const old = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : null;
const BOX = [36.85, 126.2, 38.35, 127.9];
const inBox = (la: number, lo: number) => la > BOX[0] && la < BOX[2] && lo > BOX[1] && lo < BOX[3];
const r5 = (v: number) => Math.round(v * 1e5) / 1e5;

// ---- 노선 관계(OPL 한 줄: r1 v1 … T이름=값,… Mw1@역할,w2@…)
const routes = new Map<string, string[]>();
const relF = arg('--rel');
if (relF && existsSync(relF)) for (const ln of readFileSync(relF, 'utf8').split('\n')) {
  const T = ln.match(/ T(\S*)/)?.[1] || '', M = ln.match(/ M(\S*)/)?.[1] || '';
  const dec = (x: string) => x.replace(/%([0-9a-f]+)%/g, (_, h) => String.fromCodePoint(parseInt(h, 16)));
  const tags = Object.fromEntries(T.split(',').filter(Boolean).map((kv) => { const i = kv.indexOf('='); return [dec(kv.slice(0, i)), dec(kv.slice(i + 1))]; }));
  const nm = tags.name || tags.ref || ''; if (!nm) continue;
  for (const m of M.split(',')) if (m[0] === 'w') { const id = m.slice(1).split('@')[0]; const a = routes.get(id); if (a) a.push(nm); else routes.set(id, [nm]); }
}
console.log(`노선 관계에 든 길 ${routes.size}개`);

function lines(f: string, keep: (t: Record<string, string>) => boolean, name: (t: Record<string, string>, id: string) => string) {
  const out: { n: string; p: number[] }[] = [];
  if (!f || !existsSync(f)) return out;
  for (const line of readFileSync(f, 'utf8').split('\n')) {
    const t = line.replace(/^\x1e/, '').trim(); if (!t) continue;
    const ft = JSON.parse(t) as { properties?: Record<string, string>; geometry: { coordinates: [number, number][] } };
    const p = ft.properties || {}; if (!keep(p)) continue;
    const ll = ft.geometry.coordinates.map(([lo, la]) => [la, lo] as LL);
    if (!ll.some(([la, lo]) => inBox(la, lo))) continue;
    const s = simplify(ll, 6);
    out.push({ n: name(p, String(p['@id'] ?? '').replace(/^w/, '')), p: s.flatMap(([la, lo]) => [r5(la), r5(lo)]) });
  }
  return out;
}
const rail = lines(arg('--rail'), keepRail, (t, id) => lineLabel(t.name || '', routes.get(id) || []));
const road = lines(arg('--road'), keepRoad, (t) => (t.name || t.ref || '').replace(/^(\d+)$/, '$1번 도로'));
console.log(`지상 철길 ${rail.length}조각, 큰 도로 ${road.length}조각`);
if (!rail.length || !road.length) { if (old) { console.log('OSM 자료가 비어 예전 것을 둬요'); } else throw new Error('OSM 자료가 비었어요'); }

// ---- 유흥·단란주점(영업 중, 수도권)
const K = process.env.DATA_GO_KR_KEY || '';
async function getJ(u: string): Promise<any> {
  for (let i = 0; i < 6; i++) {
    try {
      const r = await fetch(u, { signal: AbortSignal.timeout(60_000) }); const t = await r.text();
      if (/SERVICETIMEOUT|LIMITED_NUMBER/.test(t) || !r.ok) throw new Error(t.slice(0, 120) || `HTTP ${r.status}`);
      return JSON.parse(t);
    } catch (e) { if (i === 5) throw e; await new Promise((ok) => setTimeout(ok, 5000 * (i + 1))); }
  }
}
// 지번 → 자리: 전월세 건물 목록(시군구·동·지번 + 좌표). 같은 지번이 없으면 같은 동 같은 본번 건물들의 가운데
const lotIx = new Map<string, [number, number, number]>();
for (const f of ['seoul-1', 'seoul-2', 'gyeonggi-1', 'gyeonggi-2', 'incheon']) {
  const fp = `src/data/rent-buildings/${f}.json`; if (!existsSync(fp)) continue;
  for (const r of JSON.parse(readFileSync(fp, 'utf8')).b as [string, string, string, string, number, number, number, number][]) {
    if (!(r[6] && r[7])) continue;
    for (const k of [`${r[0]}|${r[1]}|${r[2]}`, `${r[0]}|${r[1]}|${r[2].split('-')[0]}~`]) {
      const v = lotIx.get(k) ?? [0, 0, 0]; v[0] += r[6]; v[1] += r[7]; v[2]++; lotIx.set(k, v);
    }
  }
}
/** '경기도 안양시 만안구 안양동 512-2 2층' → 같은 번지 건물 자리. 못 찾으면 null */
export function byLot(ad: string): [number, number] | null {
  const reg = resolveRegion(ad); if (!reg) return null;
  const t = ad.replace(/번지/g, ' ').split(/\s+/), i = t.findIndex((w, j) => j > 1 && /^(산)?\d+(-\d+)?$/.test(w));
  if (i < 2) return null;
  const jb = t[i], dongs = [t[i - 1], `${t[i - 2]} ${t[i - 1]}`];
  for (const k of [...dongs.map((d) => `${reg.sigungu}|${d}|${jb}`), ...dongs.map((d) => `${reg.sigungu}|${d}|${jb.split('-')[0]}~`)]) {
    const v = lotIx.get(k); if (v) return [r5(v[0] / v[2]), r5(v[1] / v[2])];
  }
  return null;
}
async function bars(path: string): Promise<number[]> {
  const out: number[] = []; let page = 1, total = 0, lot = 0, miss = 0;
  for (;;) {
    const j = await getJ(`https://apis.data.go.kr/1741000/${path}/info?serviceKey=${K}&pageNo=${page}&numOfRows=100&returnType=json&cond%5BSALS_STTS_CD::EQ%5D=01`);
    const body = j?.response?.body ?? j?.body; if (!body) throw new Error(`${path} ${page}쪽 응답이 이상해요: ${JSON.stringify(j).slice(0, 200)}`);
    total = Number(body.totalCount) || total;
    let it = body.items?.item ?? body.items ?? []; if (!Array.isArray(it)) it = [it];
    for (const o of it as Record<string, string>[]) {
      if (o.SALS_STTS_CD !== '01') continue;
      const ad = `${o.ROAD_NM_ADDR || ''} ${o.LOTNO_ADDR || ''}`.trim();
      if (!/^(서울|경기|인천)/.test(ad)) continue;
      const x = Number(o.CRD_INFO_X), y = Number(o.CRD_INFO_Y);
      if (x > 100000 && y > 100000) {
        const [la, lo] = tm5174(x, y); if (inBox(la, lo)) { out.push(r5(la), r5(lo)); continue; }
      }
      // 좌표가 빈 곳(안양 만안구는 영업 중 154곳 중 152곳)은 지번 주소로 같은 번지 건물 자리에 둔다
      const p = byLot(o.LOTNO_ADDR || ''); if (p) { out.push(p[0], p[1]); lot++; } else miss++;
    }
    if (page * 100 >= total || !it.length) break;
    page++;
  }
  console.log(`${path}: 영업 중 ${total}곳 중 수도권 ${out.length / 2}곳(좌표 없어 지번으로 둔 곳 ${lot}, 못 둔 곳 ${miss})`);
  return out;
}
let barsP: number[] = old?.bars || [], barsAt: string = old?.barsAt || '';
const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
if (!process.argv.includes('--no-bars')) {
  if (!K) console.log('DATA_GO_KR_KEY가 없어 업소는 예전 것을 둬요');
  else try {
    const a = await bars('entertainment_bars'), b = await bars('singing_bars');
    // 한 번에 크게 줄면(예: 응답 일부만 옴) 예전 것을 둔다
    if (a.length + b.length < (barsP.length || 0) * 0.7) throw new Error(`업소가 너무 줄었어요(${barsP.length / 2} → ${(a.length + b.length) / 2})`);
    barsP = [...a, ...b]; barsAt = today;
  } catch (e) { console.log(`업소 받기 실패, 예전 것 유지: ${(e as Error).message}`); }
}
mkdirSync('src/data/life', { recursive: true });
const data = { at: rail.length ? today : old.at, barsAt, src: 'OpenStreetMap(철길·큰 도로), 행정안전부 인허가(유흥·단란주점)', rail: rail.length ? rail : old.rail, road: road.length ? road : old.road, bars: barsP };
writeFileSync(OUT, JSON.stringify(data));
console.log(`저장 ${OUT}: 철길 ${data.rail.length} · 도로 ${data.road.length} · 업소 ${data.bars.length / 2}곳`);
