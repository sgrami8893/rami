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



// 오피스텔(지금 업무시설) 전부: 인허가 기록들의 '주용도' 흐름을 보고, 예전에 다른 주용도(숙박 등)였다가 바뀐 곳을 센다
const all = [...offi, ...stay];
let ruleA = 0, noBuild = 0; const ra: string[] = [];
let n = 0, withRec = 0, chg = 0, chgWhole = 0; const fromUse: Record<string, number> = {}; const ex: string[] = [];
for (const s of all) {
  const { status, t } = await get('ArchPmsHubService', 'getApBasisOulnInfo', s.q);
  if (status !== 200) { console.log('막힘', t.slice(0, 200)); break; }
  n++;
  const its = itemsOf(t).map((it) => ({ g: String(it.archGbCdNm ?? '').trim(), u: String(it.mainPurpsCdNm ?? '').trim(), d: String(it.archPmsDay ?? it.crtnDay ?? '').trim(), a: Number(it.totArea ?? 0), ho: Number(it.hoCnt ?? 0), nm: String(it.bldNm ?? '').trim() }));
  if (!its.length) { await sleep(100); continue; }
  withRec++;
  its.sort((a, b) => a.d.localeCompare(b.d));
  const uses = [...new Set(its.filter((i) => i.u).map((i) => i.u))];
  const changes = its.filter((i) => i.g === '용도변경');
  if (changes.length) chg++;
  // 예전 주용도가 지금(s.use)과 다른 기록이 있고, 용도변경 기록이 있으면 '주용도가 바뀐 건물' 후보
  // 규칙 A: 마지막 '신축'의 주용도가 지금과 다르고, 그 뒤 지금 주용도로 '용도변경'이 있으면 = 건물째 바뀐 곳 후보
  const builds = its.filter((i) => i.g === '신축' && i.u);
  const lastB = builds[builds.length - 1];
  if (lastB && lastB.u !== s.use) {
    const after = changes.filter((c) => c.u === s.use && c.d >= lastB.d);
    if (after.length) { ruleA++; ra.push(`${s.name} [지금 ${s.use}, 승인 ${s.year}] 신축 ${lastB.d.slice(0, 6)} ${lastB.u}${lastB.ho ? `(${lastB.ho}호)` : ''} → 용도변경 ${after.map((c) => `${c.d.slice(0, 6)} ${c.u}${c.ho ? `(${c.ho}호)` : ''}`).join(', ')}`.slice(0, 400)); }
  }
  if (!builds.length) noBuild++;
  const other = its.filter((i) => i.u && i.u !== s.use);
  const late = changes.filter((c) => c.u === s.use);
  if (other.length && late.length) {
    chgWhole++;
    for (const u of new Set(other.map((o) => o.u))) fromUse[u] = (fromUse[u] ?? 0) + 1;
    if (ex.length < 40) ex.push(`${s.name} 지금 ${s.use}(승인 ${s.year}) ← 기록: ${its.map((i) => `${i.d.slice(0, 6)} ${i.g || '-'}:${i.u}${i.ho ? `(${i.ho}호)` : ''}`).join(' | ')}`.slice(0, 700));
  }
  await sleep(110);
}
console.log(`\n표본 ${n}곳(업무시설 ${offi.length}+숙박 ${stay.length}) · 인허가 기록 있음 ${withRec} · 용도변경 기록 있음 ${chg} · 예전 다른 주용도→지금 주용도로 용도변경 ${chgWhole}`);
console.log('예전 주용도:', JSON.stringify(fromUse));
console.log(`\n규칙 A(마지막 신축 용도≠지금, 그 뒤 지금 용도로 용도변경) ${ruleA}곳 · 신축 기록 없음 ${noBuild}곳`);
console.log(ra.join('\n'));
if (0)
console.log(ex.join('\n'));
