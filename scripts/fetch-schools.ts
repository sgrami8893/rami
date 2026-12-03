// 초·중학교 위치·학급당 학생 수 받기(2026-12-03 개선 32 '아이 키우기'). 동 화면 '여기 살면 하루'의 아이 칸에 쓴다.
// 자료: 학교알리미 공시 Open API(키 SCHOOLINFO_KEY, 2026-12-03 발급). http(s)://www.schoolinfo.go.kr/openApi.do
//   apiType=0  학교기본정보(위도 LTTUD·경도 LGTUD·폐교/휴교 여부) — pbanYr 없이
//   apiType=09 학년별·학급별 학생수(COL_SUM 학급당 학생수 계, COL_S_SUM 학생수 계) — pbanYr(공시연도) 필수
// 서울(11)·인천(28)·경기(41), 초(02)·중(03)만. 결과 src/data/life/schools.json:
//   { at, year, rows: [[e|m, 학교명, 위도, 경도, 학급당 학생수|null, 학생수|null, 설립(공립·사립·국립), 남녀공학 구분], …] }
// 화면은 공립만 '가까운 학교'로 쓴다(사립·국립 부설은 배정 학교가 아님)
// 받은 학교가 너무 적으면 저장하지 않는다(예전 파일 유지). 판정·순위 없음, 숫자만.
import { writeFileSync, mkdirSync } from 'node:fs';
import { LAWD } from './lib/rent-lawd.ts';
const KEY = process.env.SCHOOLINFO_KEY ?? '';
if (!KEY) throw new Error('SCHOOLINFO_KEY가 없어요');
const sleep = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
async function list(q: Record<string, string>): Promise<any[]> {
  const u = `https://www.schoolinfo.go.kr/openApi.do?${new URLSearchParams({ apiKey: KEY, ...q })}`;
  for (let i = 0; i < 4; i++) {
    try {
      const r = await fetch(u, { signal: AbortSignal.timeout(120_000) }); const t = await r.text();
      if (r.ok) { const j = JSON.parse(t); if (j.resultCode === 'success') return j.list ?? []; console.log(`실패 ${q.apiType} ${q.sggCode} ${j.resultMsg}`); return []; }
      console.log(`HTTP ${r.status}`);
    } catch (e) { console.log(`다시 시도: ${(e as Error).message}`); }
    await sleep(3000 * (i + 1));
  }
  throw new Error(`학교알리미를 받지 못했어요 ${q.apiType} ${q.sggCode}`);
}
const num = (v: unknown) => { const n = Number(String(v ?? '').replace(/,/g, '')); return Number.isFinite(n) && n > 0 ? n : null; };
// sggCode가 꼭 있어야 해서 시군구마다 부른다. 일반구 있는 시·개편된 구는 시 코드(끝자리 0)도 같이 불러 학교 코드로 겹침을 없앤다
const SGG = [...new Set(LAWD.flatMap((l) => [l.code, l.code.slice(0, 4) + '0']))].filter((c) => /^(11|28|41)/.test(c));
const SIDO = SGG, KIND = { '02': 'e', '03': 'm' } as const;
const now = new Date(Date.now() + 9 * 3600e3);
type Row = [string, string, number, number, number | null, number | null, string, string];
const rows: Row[] = [];
const seen = new Set<string>();
let year = 0;
for (const [kc, k] of Object.entries(KIND)) {
  for (const sd of SIDO) {
    const q = { sidoCode: sd.slice(0, 2), sggCode: sd, schulKndCode: kc };
    const base = await list({ apiType: '0', ...q });
    // 학급 자료: 올해 공시가 없으면 지난해
    let cls: any[] = [];
    if (base.length) for (const y of [now.getUTCFullYear(), now.getUTCFullYear() - 1]) { cls = await list({ apiType: '09', pbanYr: String(y), ...q }); if (cls.length) { year = Math.max(year, y); break; } }
    const byCode = new Map(cls.map((c) => [String(c.SCHUL_CODE), c]));
    let n = 0;
    for (const s of base) {
      if (s.ABSCH_YN === 'Y' || s.CLOSE_YN === 'Y') continue;
      const lat = Number(s.LTTUD), lng = Number(s.LGTUD);
      if (!(lat > 33 && lat < 39 && lng > 124 && lng < 132)) continue;
      if (seen.has(String(s.SCHUL_CODE))) continue;
      seen.add(String(s.SCHUL_CODE));
      const c = byCode.get(String(s.SCHUL_CODE));
      rows.push([k, String(s.SCHUL_NM ?? '').trim(), +lat.toFixed(6), +lng.toFixed(6), num(c?.COL_SUM), num(c?.COL_S_SUM), String(s.FOND_SC_CODE ?? '').trim(), String(s.COEDU_SC_CODE ?? '').trim()]);
      n++;
    }
    if (base.length || cls.length) console.log(`${sd} ${k}: 기본 ${base.length}곳, 학급 ${cls.length}곳 → ${n}곳`);
    if (base[0] && cls[0] && !byCode.size) console.log('학급 자료 키 예시', Object.keys(cls[0]).join(','));
    await sleep(200);
  }
}
const withCls = rows.filter((r) => r[4] != null).length;
console.log(`모두 ${rows.length}곳, 학급당 학생수 있는 곳 ${withCls}곳(${year}년 공시)`);
if (rows.length < 2000) throw new Error(`너무 적어요(${rows.length}). 저장하지 않아요`);
mkdirSync('src/data/life', { recursive: true });
writeFileSync('src/data/life/schools.json', JSON.stringify({ at: now.toISOString().slice(0, 10), year, rows }));
