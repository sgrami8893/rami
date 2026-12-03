// 대학 기숙사 수용 현황 받기(2026-12-03 새내기 대학생·부모 공략). 대학 통학 페이지(/kok/uni/) 한 줄에 쓴다.
// 자료: 한국사학진흥재단_대학별 기숙사 수용 현황 조회 서비스(공공데이터포털 15161344, 키 DATA_GO_KR_KEY, 2026-12-03 승인).
//   https://apis.data.go.kr/B340004/univDormAccomStat/getUnivDormAccomStat?putYear=YYYY (해마다 새 조사년도)
// 결과 src/data/dorm.json: { year, at, rows: [[학교, 캠퍼스, 재학생, 수용 인원, 수용률%, 지원자, 경쟁률%], …] } — 서울·경기·인천만.
// 올해 조사가 아직 없으면 지난해를 받는다. 받은 줄이 너무 적으면 저장하지 않는다(예전 파일 유지).
import { writeFileSync } from 'node:fs';
const KEY = process.env.DATA_GO_KR_KEY ?? '';
if (!KEY) throw new Error('DATA_GO_KR_KEY가 없어요');
const sleep = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
async function getJson(u: string): Promise<any> {
  for (let i = 0; i < 4; i++) {
    try { const r = await fetch(u, { signal: AbortSignal.timeout(60_000) }); const t = await r.text(); if (r.ok) return JSON.parse(t); console.log(`HTTP ${r.status} ${t.slice(0, 200)}`); }
    catch (e) { console.log(`다시 시도: ${(e as Error).message}`); }
    await sleep(3000 * (i + 1));
  }
  throw new Error('기숙사 자료를 받지 못했어요');
}
type Row = [string, string, number, number, number, number, number];
async function year(y: number): Promise<Row[]> {
  const out: Row[] = [];
  for (let page = 1; page < 30; page++) {
    const j = await getJson(`https://apis.data.go.kr/B340004/univDormAccomStat/getUnivDormAccomStat?serviceKey=${encodeURIComponent(KEY)}&type=json&pageNo=${page}&numOfRows=500&putYear=${y}`);
    const body = j.response?.body ?? {};
    let items = body.items?.item ?? [];
    if (!Array.isArray(items)) items = [items];
    for (const it of items) {
      if (!/^(서울|경기|인천)/.test(String(it.areaDivNm ?? ''))) continue;
      out.push([String(it.schNm ?? '').trim(), String(it.campusNm ?? '').trim(), Number(it.stdntCnt) || 0, Number(it.accpPsnlCnt) || 0, Number(it.dormUseRt) || 0, Number(it.aplcntCnt) || 0, Number(it.admCompRt) || 0]);
    }
    if (items.length < 500 || page * 500 >= Number(body.totalCount ?? 0)) break;
    await sleep(200);
  }
  return out;
}
const now = new Date(Date.now() + 9 * 3600e3);
let y = now.getUTCFullYear(), rows = await year(y);
if (rows.length < 50) { y -= 1; rows = await year(y); }
console.log(`기숙사 ${y}년 수도권 ${rows.length}줄`);
for (const r of rows) console.log(r.join('\t'));
if (rows.length < 50) throw new Error(`너무 적어요(${rows.length}). 저장하지 않아요`);
writeFileSync('src/data/dorm.json', JSON.stringify({ year: y, at: now.toISOString().slice(0, 10), rows }));
console.log('저장 src/data/dorm.json');
