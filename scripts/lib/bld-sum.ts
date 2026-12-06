// 건축물대장 표제부 여러 줄(한 지번) → 우리 요약 한 줄. API(fetch-bld.ts)와 통째 파일(build-bld-file.ts)이 같은 규칙을 쓴다(2026-12-07).
// 들어오는 항목은 API 필드 이름(mainAtchGbCd, mainPurpsCdNm, …)으로 맞춘다. 층수·내진·위반은 쓰지 않는다.
export type Reg = [string, string, string, number, number, number, number, number | null, number, number];
export type Item = Record<string, unknown>;

export const num = (v: unknown) => { const n = Number(String(v ?? '').replace(/,/g, '')); return Number.isFinite(n) ? n : 0; };
const mode = (xs: string[]) => { const c = new Map<string, number>(); for (const x of xs) if (x) c.set(x, (c.get(x) ?? 0) + 1); return [...c].sort((a, b) => b[1] - a[1])[0]?.[0] ?? ''; };
export const parking = (it: Item) => num(it.indrMechUtcnt) + num(it.oudrMechUtcnt) + num(it.indrAutoUtcnt) + num(it.oudrAutoUtcnt);

/** 주건축물 중 집(공동·단독주택, 오피스텔)만 센다: 아파트 지번엔 상가동(판매시설)도 함께 있다(2026-12-01 대치동 316 응답 확인) */
export function pickRows(items: Item[]) {
  const main = items.filter((x) => String(x.mainAtchGbCd ?? '0') === '0');
  const home = main.filter((x) => /주택/.test(String(x.mainPurpsCdNm ?? '')) || /오피스텔|아파트|다세대|연립|다가구|주택/.test(String(x.etcPurps ?? '')));
  return { main, rows: home.length ? home : main.length ? main : items };
}

/** recapPark: 총괄표제부 주차대수 합(주건축물이 여러 동일 때만 의미, 없으면 0) */
export function summarize(items: Item[], recapPark = 0): Reg | null {
  if (!items.length) return null;
  const { main, rows } = pickRows(items);
  const days = rows.map((x) => String(x.useAprDay ?? '').trim()).filter((d) => /^\d{6}/.test(d)).sort();
  let hhld = 0, fmly = 0, ho = 0, elev = 0, park = 0, area = 0;
  for (const x of rows) {
    hhld += num(x.hhldCnt); fmly += num(x.fmlyCnt); ho += num(x.hoCnt);
    elev += num(x.rideUseElvtCnt) + num(x.emgenUseElvtCnt); park += parking(x); area += num(x.totArea);
  }
  let pk: number | null = park;
  // 주건축물이 여러 동이면 단지 전체 주차대수는 총괄표제부에 있다(동별 표제부엔 0인 경우가 많음)
  if (main.length > 1) { if (recapPark) pk = recapPark; else if (!park) pk = null; }
  return [days[0]?.slice(0, 6) ?? '', mode(rows.map((x) => String(x.mainPurpsCdNm ?? '').trim())), mode(rows.map((x) => String(x.strctCdNm ?? '').trim())),
    hhld, fmly, ho, elev, pk, rows.length, Math.round(area)];
}
