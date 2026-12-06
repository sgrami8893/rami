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
import { readFile } from 'node:fs/promises';
import { loadEmdCodes, loadTargets, loadRegFiles, saveRegFiles, parseJibun } from './lib/bld-targets.ts';
import { parsePage, type Page } from './lib/parking-api.ts';
import { summarize, pickRows, num, parking, type Reg } from './lib/bld-sum.ts';

const args = process.argv.slice(2);
const flag = (n: string) => args.includes(n);
const opt = (n: string, d: number) => { const i = args.indexOf(n); return i >= 0 ? Number(args[i + 1]) : d; };
const MAX_CALLS = opt('--max-calls', 9000), DELAY = opt('--delay', 120), MAX_MIN = opt('--max-minutes', 0);
const STARTED = Date.now();
const KEY = (process.env.DATA_GO_KR_KEY ?? '').trim();
const BASE = 'https://apis.data.go.kr/1613000/BldRgstHubService';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
class Quota extends Error {}

/** 한 지번의 요약: [사용승인 YYYYMM|'', 주용도, 구조, 세대수, 가구수, 호수, 승강기, 주차대수|null, 주건축물 동 수, 연면적㎡] */
export type { Reg };
const emdCode = await loadEmdCodes();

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

/** 한 지번의 표제부(+필요하면 총괄표제부) → 요약. 결과가 없으면 null(요약 규칙은 scripts/lib/bld-sum.ts, 통째 파일과 같음) */
async function fetchParcel(code10: string, p: { plat: string; bun: string; ji: string }): Promise<Reg | null> {
  const q = { sigunguCd: code10.slice(0, 5), bjdongCd: code10.slice(5), platGbCd: p.plat, bun: p.bun, ji: p.ji };
  const t = await call('getBrTitleInfo', q);
  for (let pg = 2; pg <= Math.min(5, Math.ceil(t.totalCount / 100)); pg++) { await sleep(DELAY); t.items.push(...(await call('getBrTitleInfo', { ...q, pageNo: String(pg) })).items); }
  if (!t.items.length) return null;
  let recap = 0;
  if (pickRows(t.items).main.length > 1) {
    await sleep(DELAY);
    const r = await call('getBrRecapTitleInfo', q);
    recap = r.items.reduce((s, x) => s + (num(x.totPkngCnt) || parking(x)), 0);
  }
  return summarize(t.items, recap);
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
  const { want, noCode } = await loadTargets(emdCode);

  // 2) 이미 받은 것 불러오기(통째 파일로 채운 것 포함 — 여기선 아직 없는 지번만 부른다)
  const files = await loadRegFiles();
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
  const save = () => saveRegFiles(files, want, today, { calls, got, miss, stopped });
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
