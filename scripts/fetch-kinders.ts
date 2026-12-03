// 유치원 위치 받기(2026-12-03 개선 11 '아이가 있다면'). 동 화면에서 가장 가까운 유치원까지 걸어서 분.
// 자료: 유치원알리미 공시 Open API 일반현황 basicInfo2.do(키 KINDER_KEY, 2026-12-03 발급).
//   https://e-childschoolinfo.moe.go.kr/api/notice/basicInfo2.do?key=…&sidoCode=11&sggCode=11110
// 서울(11)·인천(28)·경기(41) 시군구마다 부른다. 결과 src/data/life/kinders.json:
//   { at, rows: [[이름, 위도, 경도, 설립(공립(병설)·공립(단설)·사립(법인)…), 정원|null], …] }
// 위도·경도 칸 이름은 응답에서 찾아 쓴다(lttdcdnt·lngtcdnt 등). 받은 곳이 너무 적으면 저장하지 않는다(예전 파일 유지).
import { writeFileSync, mkdirSync } from 'node:fs';
import { LAWD } from './lib/rent-lawd.ts';
const KEY = process.env.KINDER_KEY ?? '';
if (!KEY) throw new Error('KINDER_KEY가 없어요');
const sleep = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
async function list(sido: string, sgg: string): Promise<any[]> {
  const u = `https://e-childschoolinfo.moe.go.kr/api/notice/basicInfo2.do?${new URLSearchParams({ key: KEY, sidoCode: sido, sggCode: sgg })}`;
  for (let i = 0; i < 4; i++) {
    try {
      const r = await fetch(u, { signal: AbortSignal.timeout(120_000) }); const t = await r.text();
      if (r.ok) {
        let j: any; try { j = JSON.parse(t); } catch { console.log(`JSON 아님 ${sgg}: ${t.slice(0, 200).replaceAll(KEY, 'KEY')}`); return []; }
        const arr = j.kinderInfo ?? j.list ?? j.data ?? [];
        if (!Array.isArray(arr) || !arr.length) console.log(`빈 응답 ${sgg}: ${JSON.stringify(j).slice(0, 200).replaceAll(KEY, 'KEY')}`);
        return Array.isArray(arr) ? arr : [];
      }
      console.log(`HTTP ${r.status}`);
    } catch (e) { console.log(`다시 시도: ${(e as Error).message}`); }
    await sleep(3000 * (i + 1));
  }
  throw new Error(`유치원알리미를 받지 못했어요 ${sgg}`);
}
const pick = (o: any, re: RegExp) => Object.keys(o).find((k) => re.test(k));
const num = (v: unknown) => { const n = Number(String(v ?? '').replace(/,/g, '')); return Number.isFinite(n) && n > 0 ? n : null; };
const SGG = [...new Set(LAWD.map((l) => l.code))].filter((c) => /^(11|28|41)/.test(c));
const now = new Date(Date.now() + 9 * 3600e3);
type Row = [string, number, number, string, number | null];
const rows: Row[] = [];
const seen = new Set<string>();
let shown = false, noXY = 0;
for (const sg of SGG) {
  const base = await list(sg.slice(0, 2), sg);
  if (base[0] && !shown) { shown = true; console.log('칸 이름', Object.keys(base[0]).join(',')); }
  let n = 0;
  for (const s of base) {
    const kLat = pick(s, /^(lttdcdnt|la|lat|latitude|y)$/i), kLng = pick(s, /^(lngtcdnt|lo|lng|lon|longitude|x)$/i);
    const lat = Number(kLat ? s[kLat] : NaN), lng = Number(kLng ? s[kLng] : NaN);
    if (!(lat > 33 && lat < 39 && lng > 124 && lng < 132)) { noXY++; continue; }
    const id = String(s.kindercode ?? s.kinderCode ?? `${s.kindername}|${lat}|${lng}`);
    if (seen.has(id)) continue;
    seen.add(id);
    rows.push([String(s.kindername ?? '').trim(), +lat.toFixed(6), +lng.toFixed(6), String(s.establish ?? '').trim(), num(s.prmstfcnt ?? s.ag3fpcnt)]);
    n++;
  }
  console.log(`${sg}: ${base.length}곳 → ${n}곳`);
  await sleep(200);
}
console.log(`모두 ${rows.length}곳, 좌표 없는 곳 ${noXY}곳`);
const est = new Map<string, number>(); for (const r of rows) est.set(r[3], (est.get(r[3]) ?? 0) + 1);
console.log('설립', [...est].map(([k, v]) => `${k} ${v}`).join(' · '));
if (rows.length < 1500) throw new Error(`너무 적어요(${rows.length}). 저장하지 않아요`);
mkdirSync('src/data/life', { recursive: true });
writeFileSync('src/data/life/kinders.json', JSON.stringify({ at: now.toISOString().slice(0, 10), rows }));
