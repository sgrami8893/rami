// 건물 정보(건축물대장 표제부) 수집 → src/data/bld-reg/{sido}.json (2026-12-01, '이사 동네 묶음' 2단계).
// 국토교통부_건축HUB_건축물대장정보 서비스(apis.data.go.kr/1613000/BldRgstHubService). 같은 DATA_GO_KR_KEY, '활용신청' 필요(2026-12-01 승인).
//
// 무엇을 부르나: 우리 전월세·매매 자료에 있는 건물의 지번(시군구+법정동+본번+부번)마다 표제부 1번.
//   한 지번에 주건축물이 여러 동이고 주차대수가 0이면 총괄표제부를 1번 더 부른다(아파트 단지 주차는 총괄에만 있는 경우가 많다).
// 하루 호출 한도(개발계정 API별 1만 회 안팎) 안에서 나눠 받는다: 거래가 많은 건물부터, 이미 받은 지번·없던 지번은 건너뜀.
//   한도 초과(코드 22) 응답이 오면 그때까지 받은 것을 저장하고 성공으로 끝낸다 → 다음 날 이어서.
// 저장하는 것(사실 값만): 사용승인 연월, 주용도, 구조, 세대·가구·호수 합, 승강기 수, 주차대수, 주건축물 동 수, 연면적.
//   층수(지상·지하)는 받더라도 저장하지 않는다(사이트 원칙: 층 정보 쓰지 않음). 내진·위반 같은 판정성 항목도 저장하지 않는다.
//
// 1) 응답 형식 확인: npm run fetch-bld -- --sample   (강남구 대치동 1건 표제부의 필드 이름·예시 값을 보여 줌, 저장 안 함)
// 2) 수집:          npm run fetch-bld -- --max-calls 9000 --delay 120
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync, readdirSync } from 'node:fs';
import { parsePage, type Page } from './lib/parking-api.ts';

const args = process.argv.slice(2);
const flag = (n: string) => args.includes(n);
const opt = (n: string, d: number) => { const i = args.indexOf(n); return i >= 0 ? Number(args[i + 1]) : d; };
const MAX_CALLS = opt('--max-calls', 9000), DELAY = opt('--delay', 120), MAX_MIN = opt('--max-minutes', 0);
const STARTED = Date.now();
const KEY = (process.env.DATA_GO_KR_KEY ?? '').trim();
const BASE = 'https://apis.data.go.kr/1613000/BldRgstHubService';
const OUT = 'src/data/bld-reg', REPORT = 'src/data/bld-reg.report.json';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
class Quota extends Error {}

const SIDO_FILES = ['seoul', 'gyeonggi', 'incheon'] as const;
type Sido = (typeof SIDO_FILES)[number];
/** 한 지번의 요약: [사용승인 YYYYMM|'', 주용도, 구조, 세대수, 가구수, 호수, 승강기, 주차대수|null, 주건축물 동 수, 연면적㎡] */
export type Reg = [string, string, string, number, number, number, number, number | null, number, number];
type RegFile = { v: 1; sido: Sido; updated: string; r: Record<string, Reg>; miss: Record<string, string> };

// ---- 지번 → 법정동코드: 경계 자료(src/data/geo/emd/{sido}__{sgg}.json)의 동 이름 k → 코드 c(동 8자리, 리 10자리) ----
const emdCode = new Map<string, string>();
for (const f of readdirSync('src/data/geo/emd')) {
  const g = JSON.parse(await readFile(`src/data/geo/emd/${f}`, 'utf8')) as { features: { properties: { k: string; c: string } }[] };
  const file = f.replace(/\.json$/, '');
  for (const ft of g.features) emdCode.set(`${file}|${ft.properties.k}`, ft.properties.c.padEnd(10, '0'));
}
const parseJibun = (j: string) => {
  const m = j.match(/^(산)?(\d+)(?:-(\d+))?$/);
  return m ? { plat: m[1] ? '1' : '0', bun: m[2].padStart(4, '0'), ji: (m[3] ?? '0').padStart(4, '0') } : null;
};

const num = (v: unknown) => { const n = Number(String(v ?? '').replace(/,/g, '')); return Number.isFinite(n) ? n : 0; };
const mode = (xs: string[]) => { const c = new Map<string, number>(); for (const x of xs) if (x) c.set(x, (c.get(x) ?? 0) + 1); return [...c].sort((a, b) => b[1] - a[1])[0]?.[0] ?? ''; };
const parking = (it: Record<string, unknown>) => num(it.indrMechUtcnt) + num(it.oudrMechUtcnt) + num(it.indrAutoUtcnt) + num(it.oudrAutoUtcnt);

let calls = 0;
async function call(op: string, q: Record<string, string>): Promise<Page> {
  if (calls >= MAX_CALLS) throw new Quota(`오늘 호출 상한 ${MAX_CALLS}회`);
  const k = /%[0-9A-Fa-f]{2}/.test(KEY) ? KEY : encodeURIComponent(KEY);
  const u = `${BASE}/${op}?serviceKey=${k}&${new URLSearchParams({ numOfRows: '100', pageNo: '1', ...q })}`;
  let last = '';
  for (let a = 1; a <= 4; a++) {
    calls++;
    try {
      const res = await fetch(u, { signal: AbortSignal.timeout(30_000) });
      const text = await res.text();
      if (res.status >= 500 || res.status === 429) throw new Error(`HTTP ${res.status}`);
      try { return parsePage(text); } catch (e) {
        const m = (e as Error).message;
        if (/API 오류 22\b|LIMITED_NUMBER/i.test(m) || /LIMITED_NUMBER/i.test(text)) throw new Quota('공공데이터포털 하루 호출 한도 초과(22)');
        if (/API 오류 (20|30|31|32)\b|SERVICE_ACCESS_DENIED|SERVICE_KEY_IS_NOT_REGISTERED/i.test(m + text)) throw new Quota(`인증·활용신청 문제: ${m}`);
        throw e;
      }
    } catch (e) {
      if (e instanceof Quota) throw e;
      last = (e as Error).message;
      if (a < 4) await sleep(2000 * 2 ** (a - 1));
    }
  }
  // 429(너무 자주 부름)가 4번이면 오늘은 여기까지: 받은 만큼 저장·커밋하고 다음 실행이 이어 받는다(2026-12-01 밤 1만 곳 받은 뒤 통째로 실패한 일)
  if (/HTTP 429/.test(last)) throw new Quota(`${op} HTTP 429가 4번(너무 자주 부름) — 다음 실행에 이어서`);
  throw new Error(`${op} 4번 실패: ${last}`);
}

/** 한 지번의 표제부(+필요하면 총괄표제부) → 요약. 결과가 없으면 null */
async function fetchParcel(code10: string, p: { plat: string; bun: string; ji: string }): Promise<Reg | null> {
  const q = { sigunguCd: code10.slice(0, 5), bjdongCd: code10.slice(5), platGbCd: p.plat, bun: p.bun, ji: p.ji };
  const t = await call('getBrTitleInfo', q);
  for (let pg = 2; pg <= Math.min(5, Math.ceil(t.totalCount / 100)); pg++) { await sleep(DELAY); t.items.push(...(await call('getBrTitleInfo', { ...q, pageNo: String(pg) })).items); }
  if (!t.items.length) return null;
  // 주건축물 중 집(공동·단독주택, 오피스텔)만 센다: 아파트 지번엔 상가동(판매시설)도 함께 있다(2026-12-01 대치동 316 응답 확인)
  const main = t.items.filter((x) => String(x.mainAtchGbCd ?? '0') === '0');
  const home = main.filter((x) => /주택/.test(String(x.mainPurpsCdNm ?? '')) || /오피스텔|아파트|다세대|연립|다가구|주택/.test(String(x.etcPurps ?? '')));
  const rows = home.length ? home : main.length ? main : t.items;
  const days = rows.map((x) => String(x.useAprDay ?? '').trim()).filter((d) => /^\d{6}/.test(d)).sort();
  let hhld = 0, fmly = 0, ho = 0, elev = 0, park = 0, area = 0;
  for (const x of rows) {
    hhld += num(x.hhldCnt); fmly += num(x.fmlyCnt); ho += num(x.hoCnt);
    elev += num(x.rideUseElvtCnt) + num(x.emgenUseElvtCnt); park += parking(x); area += num(x.totArea);
  }
  let pk: number | null = park;
  // 주건축물이 여러 동이면 단지 전체 주차대수는 총괄표제부에 있다(동별 표제부엔 0인 경우가 많음)
  if (main.length > 1) {
    await sleep(DELAY);
    const r = await call('getBrRecapTitleInfo', q);
    const tot = r.items.reduce((s, x) => s + (num(x.totPkngCnt) || parking(x)), 0);
    if (tot) pk = tot; else if (!park) pk = null;
  }
  return [days[0]?.slice(0, 6) ?? '', mode(rows.map((x) => String(x.mainPurpsCdNm ?? '').trim())), mode(rows.map((x) => String(x.strctCdNm ?? '').trim())),
    hhld, fmly, ho, elev, pk, rows.length, Math.round(area)];
}

async function sample() {
  const t = await call('getBrTitleInfo', { sigunguCd: '11680', bjdongCd: '10600', platGbCd: '0', bun: '0316', ji: '0000' });
  const it = t.items[0] ?? {};
  console.log(`총 ${t.totalCount}건. 첫 항목 필드(층수 값은 가림):`);
  for (const [k, v] of Object.entries(it)) console.log(`  ${k} = ${/flr|Flr|floor/i.test(k) ? '(가림)' : String(v).slice(0, 40)}`);
  const r = await call('getBrRecapTitleInfo', { sigunguCd: '11680', bjdongCd: '10600', platGbCd: '0', bun: '0316', ji: '0000' });
  console.log(`총괄표제부 ${r.totalCount}건`, r.items[0] ? Object.keys(r.items[0]).join(',') : '');
  // 요약 예시: 아파트(대치동 316), 빌라·오피스텔 몇 곳(우리 자료 첫 건물들)
  console.log('요약 대치동 316:', JSON.stringify(await fetchParcel('1168010600', { plat: '0', bun: '0316', ji: '0000' })));
  const d = JSON.parse(await readFile('src/data/rent-buildings/seoul-1.json', 'utf8')) as { b: unknown[][] };
  for (const b of d.b.filter((x) => x[4] !== 2).slice(0, 4).concat(d.b.filter((x) => x[4] === 1).slice(0, 2))) {
    const [sgg, dong, jibun] = b as [string, string, string];
    const c = emdCode.get(`seoul__${sgg}|${dong}`), p = parseJibun(jibun);
    if (c && p) console.log(`요약 ${sgg} ${dong} (${b[4] === 1 ? '오피스텔' : '빌라'}, 사용승인 연도 자료 ${b[5]}):`, JSON.stringify(await fetchParcel(c, p)));
  }
}

async function main() {
  if (!KEY) { console.error('DATA_GO_KR_KEY가 없어요(.env 또는 Actions Secrets)'); process.exit(1); }
  if (flag('--sample')) { await sample(); return; }

  // 1) 대상 지번 모으기(전월세 + 매매 건물), 거래가 많은 순
  const want = new Map<string, { sido: Sido; key: string; code10: string; p: NonNullable<ReturnType<typeof parseJibun>>; w: number }>();
  let noCode = 0;
  const addFrom = (sido: Sido, rows: unknown[][], weight: (b: unknown[]) => number) => {
    for (const b of rows) {
      const [sgg, dong, jibun] = b as [string, string, string];
      const key = `${sgg}|${dong}|${jibun}`;
      const prev = want.get(`${sido}|${key}`);
      if (prev) { prev.w += weight(b); continue; }
      const code10 = emdCode.get(`${sido}__${sgg}|${dong}`), p = parseJibun(jibun);
      if (!code10 || !p) { noCode++; continue; }
      want.set(`${sido}|${key}`, { sido, key, code10, p, w: weight(b) });
    }
  };
  const histLen = (h: unknown) => (Array.isArray(h) ? (h as unknown[][]).reduce((s, a) => s + Math.floor((a.length - 1) / 3), 0) : 0);
  for (const dir of ['src/data/rent-buildings', 'src/data/sale-buildings']) {
    if (!existsSync(dir)) continue;
    for (const f of readdirSync(dir).filter((x) => x.endsWith('.json'))) {
      const d = JSON.parse(await readFile(`${dir}/${f}`, 'utf8')) as { sido: Sido; b: unknown[][] };
      if (!SIDO_FILES.includes(d.sido)) continue;
      addFrom(d.sido, d.b, (b) => histLen(dir.includes('rent') ? b[8] : b[4]));
    }
  }

  // 2) 이미 받은 것 불러오기
  await mkdir(OUT, { recursive: true });
  const files = new Map<Sido, RegFile>();
  for (const s of SIDO_FILES) {
    const f = `${OUT}/${s}.json`;
    files.set(s, existsSync(f) ? JSON.parse(await readFile(f, 'utf8')) : { v: 1, sido: s, updated: '', r: {}, miss: {} });
  }
  const today = new Date().toISOString().slice(0, 10);
  const MISS_RETRY_DAYS = 90; // 없던 지번은 90일 뒤에 다시 본다(새로 사용승인된 건물)
  const todo = [...want.values()].filter((x) => {
    const F = files.get(x.sido)!;
    if (F.r[x.key]) return false;
    const m = F.miss[x.key];
    return !m || (Date.parse(today) - Date.parse(m)) / 864e5 > MISS_RETRY_DAYS;
  }).sort((a, b) => b.w - a.w);
  console.log(`대상 지번 ${want.size.toLocaleString()}곳(코드 못 찾음 ${noCode}), 받을 것 ${todo.length.toLocaleString()}곳, 오늘 상한 ${MAX_CALLS}회`);

  // 3) 받기
  let got = 0, miss = 0, stopped = '';
  const save = async () => {
    for (const [s, F] of files) { F.updated = today; await writeFile(`${OUT}/${s}.json`, JSON.stringify(F)); }
    const done = [...want.values()].filter((x) => files.get(x.sido)!.r[x.key]).length;
    await writeFile(REPORT, JSON.stringify({ updated: new Date().toISOString(), targets: want.size, have: done, coverage: +(done / Math.max(1, want.size)).toFixed(4), lastRun: { calls, got, miss, stopped } }, null, 1));
  };
  try {
    for (const [i, x] of todo.entries()) {
      if (MAX_MIN && Date.now() - STARTED > MAX_MIN * 60_000) { stopped = `${MAX_MIN}분 경과`; break; }
      const reg = await fetchParcel(x.code10, x.p);
      const F = files.get(x.sido)!;
      if (reg) { F.r[x.key] = reg; delete F.miss[x.key]; got++; } else { F.miss[x.key] = today; miss++; }
      if (i % 500 === 499) { console.log(`  ${i + 1}곳 (받음 ${got}, 없음 ${miss}, 호출 ${calls})`); await save(); }
      await sleep(DELAY);
    }
  } catch (e) {
    if (!(e instanceof Quota)) { await save(); throw e; }
    stopped = e.message;
    if (/인증·활용신청/.test(e.message)) { await save(); console.error(e.message); process.exit(1); }
  }
  await save();
  console.log(`끝: 받음 ${got}, 없음 ${miss}, 호출 ${calls}${stopped ? `, 멈춤: ${stopped}` : ''}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
