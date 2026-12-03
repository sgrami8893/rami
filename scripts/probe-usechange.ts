// 임시 자료 확인(병합 금지): 건축 인허가 자료에 '용도변경'(예: 숙박시설→업무시설) 기록이 실제로 얼마나 있는지 본다.
import { readFile } from 'node:fs/promises';
import { readdirSync } from 'node:fs';
const KEY = (process.env.DATA_GO_KR_KEY ?? '').trim();
const k = /%[0-9A-Fa-f]{2}/.test(KEY) ? KEY : encodeURIComponent(KEY);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const emdCode = new Map<string, string>();
for (const f of readdirSync('src/data/geo/emd')) {
  const g = JSON.parse(await readFile(`src/data/geo/emd/${f}`, 'utf8')) as { features: { properties: { k: string; c: string } }[] };
  for (const ft of g.features) emdCode.set(`${f.replace(/\.json$/, '')}|${ft.properties.k}`, ft.properties.c.padEnd(10, '0'));
}
const parseJibun = (j: string) => { const m = j.match(/^(산)?(\d+)(?:-(\d+))?$/); return m ? { plat: m[1] ? '1' : '0', bun: m[2].padStart(4, '0'), ji: (m[3] ?? '0').padStart(4, '0') } : null; };
type Q = { name: string; use: string; year: string; q: Record<string, string> };
const sample: Q[] = [];
for (const s of ['seoul', 'gyeonggi', 'incheon']) {
  const f = JSON.parse(await readFile(`src/data/bld-reg/${s}.json`, 'utf8'));
  for (const [key, v] of Object.entries<any>(f.r)) {
    const [slug, dong, jibun] = key.split('|');
    const code = emdCode.get(`${s}__${slug}|${dong}`); const p = parseJibun(jibun);
    if (!code || !p) continue;
    sample.push({ name: `${s} ${slug} ${dong} ${jibun}`, use: v[1], year: v[0], q: { sigunguCd: code.slice(0, 5), bjdongCd: code.slice(5), platGbCd: p.plat, bun: p.bun, ji: p.ji } });
  }
}
const offi = sample.filter((x) => x.use === '업무시설'), stay = sample.filter((x) => x.use === '숙박시설'), apt = sample.filter((x) => x.use === '공동주택');
const shuffle = <T,>(a: T[]) => a.map((x) => [Math.random(), x] as const).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
const pick = [...stay, ...shuffle(offi).slice(0, 400), ...shuffle(apt).slice(0, 100)];
console.log(`표본: 숙박 ${stay.length}, 오피스텔(업무) ${Math.min(400, offi.length)}/${offi.length}, 공동주택 100`);

async function get(base: string, op: string, q: Record<string, string>) {
  const u = `https://apis.data.go.kr/1613000/${base}/${op}?serviceKey=${k}&_type=json&${new URLSearchParams({ numOfRows: '100', pageNo: '1', ...q })}`;
  for (let a = 0; a < 3; a++) {
    try { const r = await fetch(u, { signal: AbortSignal.timeout(30000) }); const t = await r.text(); return { status: r.status, t }; } catch (e) { await sleep(1500); }
  }
  return { status: 0, t: '' };
}
const itemsOf = (t: string): any[] => { try { const j = JSON.parse(t); const it = j?.response?.body?.items?.item; return it ? (Array.isArray(it) ? it : [it]) : []; } catch { return []; } };


// 1) 건축인허가 기능별 필드
const t0 = pick[0].q;
for (const op of ['getApBasisOulnInfo', 'getApDongOulnInfo', 'getApFlrOulnInfo', 'getApHoOulnInfo', 'getApImprprInfo', 'getApHoExposPubuseAreaInfo', 'getApExposPubuseAreaInfo']) {
  const { status, t } = await get('ArchPmsHubService', op, t0);
  const its = itemsOf(t);
  console.log(`${op} → HTTP ${status} ${its.length ? '' : t.replace(/\s+/g, ' ').slice(0, 200)}`);
  if (its[0]) console.log('   필드:', JSON.stringify(its[0]).slice(0, 1500));
  await sleep(200);
}
// 2) 기본개요로 표본 돌기: 건축구분 세기, 용도변경 기록 모으기
const tally: Record<string, Record<string, number>> = { 업무시설: {}, 숙박시설: {}, 공동주택: {} };
const bldWith: Record<string, number> = {}; const per: Record<string, number> = {};
const hits: string[] = []; let blocked = '';
for (const s of pick) {
  const { status, t } = await get('ArchPmsHubService', 'getApBasisOulnInfo', s.q);
  if (status !== 200) { blocked = t.slice(0, 200); break; }
  const its = itemsOf(t); per[s.use] = (per[s.use] ?? 0) + 1;
  const kinds = new Set<string>();
  for (const it of its) {
    const g = String(it.archGbCdNm ?? it.archGbCd ?? '?'); kinds.add(g);
    tally[s.use] ??= {}; tally[s.use][g] = (tally[s.use][g] ?? 0) + 1;
    if (/용도/.test(g) && hits.length < 60) hits.push(`${s.name} [지금 ${s.use}, 승인 ${s.year}] ${JSON.stringify(Object.fromEntries(Object.entries(it).filter(([k, v]) => v && !/naRoad|naBjdong|naUgrnd|naMain|naSub|rnum|sigungu|bjdong|platGb|^bun$|^ji$|splot|block|lot/.test(k))))}`.slice(0, 900));
  }
  for (const g of kinds) { const key = `${s.use}|${g}`; bldWith[key] = (bldWith[key] ?? 0) + 1; }
  await sleep(120);
}
if (blocked) console.log('막힘:', blocked);
console.log('\n표본 수:', JSON.stringify(per));
console.log('건축구분별 기록 수:', JSON.stringify(tally, null, 1));
console.log('건축구분이 있는 건물 수:', JSON.stringify(bldWith, null, 1));
console.log('\n용도변경 기록 예:\n' + hits.join('\n'));
