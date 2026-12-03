// 지금 신청할 수 있는 무료 프로그램 받기(2026-12-03). 서울 열린데이터광장 공공서비스예약(문화체험·교육), 비밀값 SEOUL_KEY.
// 매주 월 05:43 programs-data.yml. 실패하면 예전 파일을 그대로 둔다(종료 코드 1). 키는 출력하지 않는다.
import { writeFileSync, mkdirSync } from 'node:fs';
import { toProgs, type RawRow } from './lib/programs.ts';
import { kstToday } from './lib/data-sources.ts';
const KEY = process.env.SEOUL_KEY ?? '';
if (!KEY) { console.log('SEOUL_KEY가 없어 받지 않아요'); process.exit(1); }
const SVCS = ['ListPublicReservationCulture', 'ListPublicReservationEducation'];
const rows: RawRow[] = [];
try {
  for (const svc of SVCS) {
    for (let a = 1; a < 20000; a += 1000) {
      const r = await fetch(`http://openapi.seoul.go.kr:8088/${KEY}/json/${svc}/${a}/${a + 999}/`);
      const j = await r.json() as Record<string, { row?: RawRow[]; RESULT?: { CODE?: string } }>;
      const o = j[svc]; if (!o?.row) { if (a === 1) throw new Error(`${svc} 응답 없음 ${JSON.stringify(j).slice(0, 120)}`); break; }
      rows.push(...o.row); if (o.row.length < 1000) break;
    }
  }
} catch (e) { console.log(`받기 실패: ${(e as Error).message.replaceAll(KEY, 'KEY')}`); process.exit(1); }
const today = kstToday();
const gu = toProgs(rows, today);
const n = Object.values(gu).reduce((s, v) => s + v.length, 0);
console.log(`원자료 ${rows.length}줄 → 무료 프로그램 ${n}개, ${Object.keys(gu).length}개 구`);
if (n < 30) { console.log('너무 적어요(30개 미만) — 예전 파일을 둬요'); process.exit(1); }
mkdirSync('src/data/life', { recursive: true });
writeFileSync('src/data/life/programs.json', JSON.stringify({ at: today, gu }));
