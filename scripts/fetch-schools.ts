// 초·중학교 위치·학급당 학생 수 받기(2026-12-03 개선 32 '아이 키우기'). 동 화면 '여기 살면 하루'의 아이 칸에 쓴다.
// 자료: 학교알리미 공시 Open API(키 SCHOOLINFO_KEY, 2026-12-03 발급). http(s)://www.schoolinfo.go.kr/openApi.do
//   apiType=0  학교기본정보(위도 LTTUD·경도 LGTUD·폐교/휴교 여부) — pbanYr 없이
//   apiType=09 학년별·학급별 학생수(COL_SUM 학급당 학생수 계, COL_S_SUM 학생수 계) — pbanYr(공시연도) 필수
// 서울(11)·인천(28)·경기(41), 초(02)·중(03)만. 결과 src/data/life/schools.json:
//   { at, year, rows: [[e|m, 학교명, 위도, 경도, 학급당 학생수|null, 학생수|null], …] }
// 받은 학교가 너무 적으면 저장하지 않는다(예전 파일 유지). 판정·순위 없음, 숫자만.
import { writeFileSync, mkdirSync } from 'node:fs';
const KEY = process.env.SCHOOLINFO_KEY ?? '';
if (!KEY) throw new Error('SCHOOLINFO_KEY가 없어요');
const sleep = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
async function list(q: Record<string, string>): Promise<any[]> {
  const u = `https://www.schoolinfo.go.kr/openApi.do?${new URLSearchParams({ apiKey: KEY, ...q })}`;
  for (let i = 0; i < 4; i++) {
    try {
      const r = await fetch(u, { signal: AbortSignal.timeout(120_000) }); const t = await r.text();
      if (r.ok) { const j = JSON.parse(t); if (j.resultCode === 'success') return j.list ?? []; console.log(`실패 ${JSON.stringify(q)} ${j.resultMsg}`); return []; }
      console.log(`HTTP ${r.status}`);
    } catch (e) { console.log(`다시 시도: ${(e as Error).message}`); }
    await sleep(3000 * (i + 1));
  }
  throw new Error(`학교알리미를 받지 못했어요 ${JSON.stringify(q)}`);
}
const num = (v: unknown) => { const n = Number(String(v ?? '').replace(/,/g, '')); return Number.isFinite(n) && n > 0 ? n : null; };
const SIDO = ['11', '28', '41'], KIND = { '02': 'e', '03': 'm' } as const;
const now = new Date(Date.now() + 9 * 3600e3);
type Row = [string, string, number, number, number | null, number | null];
const rows: Row[] = [];
let year = 0;
for (const [kc, k] of Object.entries(KIND)) {
  for (const sd of SIDO) {
    const base = await list({ apiType: '0', sidoCode: sd, schulKndCode: kc });
    // 학급 자료: 올해 공시가 없으면 지난해
    let cls: any[] = [];
    for (const y of [now.getUTCFullYear(), now.getUTCFullYear() - 1]) { cls = await list({ apiType: '09', pbanYr: String(y), sidoCode: sd, schulKndCode: kc }); if (cls.length) { year = Math.max(year, y); break; } }
    const byCode = new Map(cls.map((c) => [String(c.SCHUL_CODE), c]));
    let n = 0;
    for (const s of base) {
      if (s.ABSCH_YN === 'Y' || s.CLOSE_YN === 'Y') continue;
      const lat = Number(s.LTTUD), lng = Number(s.LGTUD);
      if (!(lat > 33 && lat < 39 && lng > 124 && lng < 132)) continue;
      const c = byCode.get(String(s.SCHUL_CODE));
      rows.push([k, String(s.SCHUL_NM ?? '').trim(), +lat.toFixed(6), +lng.toFixed(6), num(c?.COL_SUM), num(c?.COL_S_SUM)]);
      n++;
    }
    console.log(`${sd} ${k}: 기본 ${base.length}곳, 학급 ${cls.length}곳 → ${n}곳`);
    if (base[0] && cls[0] && !byCode.size) console.log('학급 자료 키 예시', Object.keys(cls[0]).join(','));
    await sleep(500);
  }
}
const withCls = rows.filter((r) => r[4] != null).length;
console.log(`모두 ${rows.length}곳, 학급당 학생수 있는 곳 ${withCls}곳(${year}년 공시)`);
if (rows.length < 2000) throw new Error(`너무 적어요(${rows.length}). 저장하지 않아요`);
mkdirSync('src/data/life', { recursive: true });
writeFileSync('src/data/life/schools.json', JSON.stringify({ at: now.toISOString().slice(0, 10), year, rows }));
