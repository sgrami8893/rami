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

// 1) 어떤 기능이 열려 있나
const t0 = pick[0].q;
const OPS: [string, string][] = [];
for (const op of ['getApBasisOulnInfo', 'getApDongOulnInfo', 'getApFlrOulnInfo', 'getApHoOulnInfo', 'getApImprprInfo', 'getApHdcrMgmRgstInfo', 'getApPlatPlcInfo', 'getApJijiguInfo', 'getApRoadRgstInfo', 'getApTmpBldInfo', 'getApDemolExtngMgmRgstInfo', 'getApWclfInfo', 'getApPklotInfo', 'getApAtchPklotInfo', 'getApExposPubuseAreaInfo', 'getApHoExposPubuseAreaInfo', 'getApArchPmsActInfo', 'getApActOulnInfo', 'getApMvInfo']) OPS.push(['ArchPmsHubService', op]);
for (const op of ['getHpBasisOulnInfo', 'getHpActOulnInfo', 'getHsActOulnInfo', 'getHpActnOulnInfo']) OPS.push(['HsPmsHubService', op]);
for (const op of ['getBrBasisOulnInfo', 'getBrTitleInfo', 'getBrFlrOulnInfo', 'getBrChgInfo', 'getBrHistInfo']) OPS.push(['BldRgstHubService', op]);
const open: [string, string][] = [];
for (const [b, op] of OPS) {
  const { status, t } = await get(b, op, t0);
  const its = itemsOf(t);
  console.log(`${b}/${op} → HTTP ${status} ${t.replace(/\s+/g, ' ').slice(0, 160)}`);
  if (status === 200 && /"resultCode"\s*:\s*"0+"|<resultCode>0+</.test(t)) { open.push([b, op]); if (its[0]) console.log('   필드:', Object.keys(its[0]).join(',')); }
  await sleep(200);
}
// 2) 열린 기능으로 표본 돌며 '용도변경' 흔적 세기
const fields = /archGbCdNm|actGbCdNm|befPurps|aftPurps|Bef|Aft|chg|Chg/;
for (const [b, op] of open.filter(([b, op]) => /Basis|Act|Chg|Hist|Flr/.test(op) && b !== 'BldRgstHubService' || op === 'getBrBasisOulnInfo')) {
  const tally: Record<string, number> = {}; const hits: string[] = []; let withAny = 0, n = 0;
  for (const s of pick) {
    const { t } = await get(b, op, s.q); n++;
    const its = itemsOf(t); if (its.length) withAny++;
    for (const it of its) {
      for (const [kk, vv] of Object.entries(it)) if (fields.test(kk) && vv) { const key = `${kk}=${vv}`; tally[key] = (tally[key] ?? 0) + 1; }
      const txt = JSON.stringify(it);
      if (/용도변경|숙박|호텔|관광/.test(txt) && hits.length < 40) hits.push(`${s.name} [${s.use}, ${s.year}] ${txt.slice(0, 400)}`);
    }
    await sleep(120);
  }
  console.log(`\n=== ${b}/${op}: 표본 ${n}곳 중 기록 있는 곳 ${withAny}`);
  console.log(Object.entries(tally).sort((a, c) => c[1] - a[1]).slice(0, 40).map(([a, c]) => `  ${c}  ${a}`).join('\n'));
  console.log('  숙박·용도변경 흔적:\n' + hits.map((h) => '   - ' + h).join('\n'));
}
