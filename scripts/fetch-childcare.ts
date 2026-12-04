// 어린이집 위치 받기(2026-12-04 개선 11). 동 화면 '아이가 있다면'에서 가장 가까운 어린이집까지 걸어서 분.
// 자료: 어린이집정보공개포털 '어린이집 기본정보 조회' Open API(키 CHILDCARE_KEY, 2026-12-04).
//   http://api.childcare.go.kr/mediate/rest/cpmsapi030/cpmsapi030/request?key=…&arcode=11110 (XML, 시군구 코드마다)
// 운영 중(정상)만. 개발키는 칸마다 시험 값('04' 등)만 주므로 운영키가 있어야 한다(2026-12-04).
// 결과 src/data/life/childcare.json: { at, rows: [[번호, 이름, 위도, 경도, 동 코드, 주소, 전화, 유형(국공립·민간·가정…), 정원|null, 현원|null], …] }
// 동 코드는 생활 지도 다른 자료처럼 우리 법정동 경계(src/data/geo/emd)로 붙인다(동 밖이면 빈칸)
// 받은 곳이 너무 적으면 저장하지 않는다(예전 파일 유지).
import { writeFileSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { DongIndex, type EmdFeature } from './lib/life.ts';
import { LAWD } from './lib/rent-lawd.ts';
const KEY = process.env.CHILDCARE_KEY ?? '';
if (!KEY) throw new Error('CHILDCARE_KEY가 없어요');
const mask = (s: string) => s.replaceAll(KEY, 'KEY');
const sleep = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
const tag = (x: string, k: string) => { const m = x.match(new RegExp(`<${k}>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?</${k}>`, 'i')); return (m?.[1] ?? '').replace(/&(amp|lt|gt|quot|#39|apos);/g, (_, e) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", apos: "'" } as Record<string, string>)[e]).trim(); };
let shown = false;
async function list(code: string): Promise<Record<string, string>[]> {
  const u = `http://api.childcare.go.kr/mediate/rest/cpmsapi030/cpmsapi030/request?${new URLSearchParams({ key: KEY, arcode: code })}`;
  for (let i = 0; i < 4; i++) {
    try {
      const r = await fetch(u, { signal: AbortSignal.timeout(120_000) }); const t = await r.text();
      if (!shown) { shown = true; console.log(`첫 응답 HTTP ${r.status}: ${mask(t.slice(0, 1200))}`); }
      if (r.ok) {
        const items = t.match(/<item>[\s\S]*?<\/item>/g) ?? [];
        return items.map((it) => { const o: Record<string, string> = {}; for (const m of it.matchAll(/<(\w+)>/g)) if (m[1] !== 'item' && !(m[1] in o)) o[m[1]] = tag(it, m[1]); return o; });
      }
      console.log(`HTTP ${r.status}`);
    } catch (e) { console.log(`다시 시도: ${(e as Error).message}`); }
    await sleep(3000 * (i + 1));
  }
  throw new Error(`어린이집정보공개포털을 받지 못했어요 ${code}`);
}
const num = (v: unknown) => { const n = Number(String(v ?? '').replace(/,/g, '')); return Number.isFinite(n) && n > 0 ? n : null; };
// 일반구가 있는 시·개편된 구는 시 코드(끝자리 0)도 같이 불러 이름+좌표로 겹침을 없앤다
const CODES = [...new Set(LAWD.flatMap((l) => [l.code, l.code.slice(0, 4) + '0']))].filter((c) => /^(11|28|41)/.test(c));
const EMD = 'src/data/geo/emd', emdFiles: Record<string, EmdFeature[]> = {};
for (const f of readdirSync(EMD)) if (f.endsWith('.json')) emdFiles[f.slice(0, -5)] = JSON.parse(readFileSync(`${EMD}/${f}`, 'utf8')).features;
const idx = new DongIndex(emdFiles);
type Row = [string, string, number, number, string, string, string, string, number | null, number | null];
const rows: Row[] = [];
const seen = new Set<string>();
let keys = false, noXY = 0, closed = 0;
for (const c of CODES) {
  const base = await list(c);
  if (base[0] && !keys) { keys = true; console.log('칸 이름', Object.keys(base[0]).join(',')); }
  let n = 0;
  for (const s of base) {
    if (s.crstatusname && s.crstatusname !== '정상') { closed++; continue; }
    const lat = Number(s.la), lng = Number(s.lo);
    if (!(lat > 33 && lat < 39 && lng > 124 && lng < 132)) { noXY++; continue; }
    const id = s.stcode || `${s.crname}|${lat}|${lng}`;
    if (seen.has(id)) continue;
    seen.add(id);
    rows.push([id, String(s.crname ?? '').trim(), +lat.toFixed(6), +lng.toFixed(6), idx.find(lat, lng)?.c ?? '', String(s.craddr ?? '').replace(/\(\s*\)/g, '').replace(/\s+/g, ' ').trim(), String(s.crtelno ?? '').trim(), String(s.crtypename ?? '').trim(), num(s.crcapat), num(s.crchcnt)]);
    n++;
  }
  if (base.length) console.log(`${c}: ${base.length}곳 → ${n}곳`);
  await sleep(200);
}
console.log(`모두 ${rows.length}곳, 좌표 없는 곳 ${noXY}곳, 운영 안 하는 곳 ${closed}곳`);
const t = new Map<string, number>(); for (const r of rows) t.set(r[7], (t.get(r[7]) ?? 0) + 1);
console.log(`동 코드 못 붙인 곳 ${rows.filter((r) => !r[4]).length}곳`);
console.log('유형', [...t].map(([k, v]) => `${k} ${v}`).join(' · '));
if (rows.length < 5000) throw new Error(`너무 적어요(${rows.length}). 저장하지 않아요`);
mkdirSync('src/data/life', { recursive: true });
writeFileSync('src/data/life/childcare.json', JSON.stringify({ at: new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10), rows }));
