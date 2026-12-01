// 빌라(연립·다세대)·오피스텔·아파트 매매 실거래 API 수집 → 건물별 매매 이력(src/data/sale-buildings/{sido}.json).
// 세입자용 '매매가·전세가율'(2026-11-30)에 쓴다. 전월세(fetch-rent)와 같은 DATA_GO_KR_KEY, 다만 매매 API 3개를 각각 '활용신청'해야 한다.
//
// 1) 응답 형식 확인(처음 한 번):  npm run fetch-sale -- --sample
//      → 세 API에서 강남구 지난달 5건씩 받아 필드명을 보여 주고 scripts/fixtures/out/sale-api-sample.json 저장(지번·이름·층·일자는 가림)
// 2) 전체 수집:                 npm run fetch-sale
//      → 최근 37개월 × 수도권 지역코드 × 3종류(처음 약 9,000회, API별로 하루 1만 회 안). 원본은 .cache/sale/ 에 월별 저장(필요한 필드만).
//        다시 실행하면 최근 --fresh 개월(기본 2)만 새로 받는다.
// 저장하는 것: 시군구·법정동·지번·유형·전용면적·계약 연월·매매가. 층·동·호·계약일(일)·매수/매도자·중개사 정보는 저장하지 않는다. 해제 거래는 뺀다.
// 옵션: --months 37 --delay 200 --fresh 3 --refresh --max-minutes 120 --force
//       --auto(자동 갱신용: 매매 API 활용신청이 안 돼 있으면 조용히 건너뛰고 성공으로 끝냄)
import { readFile, writeFile, mkdir, readdir, unlink } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { parsePage, redact, type Page } from './lib/parking-api.ts';
import { LAWD } from './lib/rent-lawd.ts';
import type { HouseType } from './lib/sale.ts';
import { BUILDING_MONTHS } from './lib/rent-buildings.ts';
import { SALE_API, normalizeSale, missingSaleFields, slimSale, buildSales, type Sale } from './lib/sale.ts';

const args = process.argv.slice(2);
const flag = (n: string) => args.includes(n);
const opt = (n: string, d: number) => { const i = args.indexOf(n); return i >= 0 ? Number(args[i + 1]) : d; };
const MONTHS = opt('--months', BUILDING_MONTHS + 1), DELAY = opt('--delay', 200), ROWS = 1000, FRESH = Math.max(1, opt('--fresh', 2)), MAX_MIN = opt('--max-minutes', 0);
const STARTED = Date.now();
const CACHE = '.cache/sale', OUT = 'src/data/sale-buildings', REPORT = 'src/data/sale.report.json', DEBUG_DIR = 'scripts/fixtures/out';
const KEY = (process.env.DATA_GO_KR_KEY ?? '').trim();
class Abort extends Error {}
class TempError extends Abort {}
const TEMP_CODES = /API 오류 (01|04|05|99)\b/;
const fail = (msg: string): never => { throw new Abort(msg); };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const TYPES: HouseType[] = ['villa', 'officetel', 'apt'];

const url = (t: HouseType, code: string, ym: string, page: number, rows: number) => {
  const k = /%[0-9A-Fa-f]{2}/.test(KEY) ? KEY : encodeURIComponent(KEY);
  return `${SALE_API[t]}?serviceKey=${k}&LAWD_CD=${code}&DEAL_YMD=${ym}&pageNo=${page}&numOfRows=${rows}`;
};

async function getPage(t: HouseType, code: string, ym: string, page: number, rows = ROWS): Promise<Page> {
  let last = '';
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      const res = await fetch(url(t, code, ym, page, rows), { signal: AbortSignal.timeout(30_000) });
      const text = await res.text();
      if (res.status >= 500 || res.status === 429) throw new Error(`HTTP ${res.status}`);
      if (!res.ok) fail(`HTTP ${res.status} ${text.slice(0, 200)}`);
      try { return parsePage(text); } catch (e) {
        const m = (e as Error).message;
        if (TEMP_CODES.test(m)) throw new TempError(m);
        fail(`${t} ${code} ${ym}: ${m}`);
      }
    } catch (e) {
      if (e instanceof Abort && !(e instanceof TempError)) throw e;
      last = (e as Error).message;
      if (attempt < 4) await sleep((e instanceof TempError ? 5000 : 2000) * 2 ** (attempt - 1));
    }
  }
  throw new TempError(`${t} ${code} ${ym} ${page}페이지 4번 실패: ${last}`);
}

async function getMonth(t: HouseType, code: string, ym: string) {
  const first = await getPage(t, code, ym, 1);
  const items = [...first.items];
  for (let p = 2; p <= Math.ceil(first.totalCount / ROWS); p++) { await sleep(DELAY); items.push(...(await getPage(t, code, ym, p)).items); }
  if (items.length !== first.totalCount && !flag('--force')) fail(`${t} ${code} ${ym}: 받은 건수 ${items.length} ≠ 총건수 ${first.totalCount}`);
  return items;
}

const ymList = (n: number) => {
  const d = new Date(); const out: string[] = [];
  for (let i = 0; i < n; i++) { const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - i, 1)); out.push(`${x.getUTCFullYear()}${String(x.getUTCMonth() + 1).padStart(2, '0')}`); }
  return out.reverse();
};

/** 개편 지역 새 코드: 전월세 수집이 찾아 둔 것을 그대로 쓴다 */
async function extraCodes(): Promise<string[]> {
  for (const f of ['.cache/rent/codes.json']) if (existsSync(f)) return JSON.parse(await readFile(f, 'utf8'));
  if (existsSync('src/data/rent.report.json')) { const r = JSON.parse(await readFile('src/data/rent.report.json', 'utf8')); if (Array.isArray(r.discoveredCodes)) return r.discoveredCodes; }
  return [];
}

async function main() {
  if (!KEY) fail('환경변수 DATA_GO_KR_KEY 가 없어요. .env 파일에 DATA_GO_KR_KEY=인증키 를 넣고 다시 실행하세요.');

  if (flag('--sample')) {
    await mkdir(DEBUG_DIR, { recursive: true });
    const SENSITIVE = /jibun|지번|bonbun|bubun|roadnm|도로명|^(mhouseNm|offiNm|aptNm|aptDong|연립다세대|단지|단지명|아파트)$|floor|층|dealDay|^일$|buyer|sler|매수|매도|estateAgent|중개/i;
    const mask = (it: Record<string, unknown>) => Object.fromEntries(Object.entries(it).map(([k, v]) => [k, SENSITIVE.test(k) && v !== '' ? '(가림)' : v]));
    const ym = ymList(2)[0];
    const out: Record<string, unknown> = {};
    for (const t of TYPES) {
      try {
        const p = await getPage(t, '11680', ym, 1, 5);
        const keys = p.items[0] ? Object.keys(p.items[0]) : [];
        console.log(`\n[${t}] 강남구 ${ym} 총 ${p.totalCount}건 · 응답 필드: ${keys.join(', ') || '(항목 없음)'}`);
        if (p.items[0]) console.log(`  필수 필드 매핑 실패: ${missingSaleFields(p.items[0]).join(', ') || '없음'}`);
        out[t] = { totalCount: p.totalCount, fields: keys, items: p.items.map(mask) };
      } catch (e) { console.log(`\n[${t}] 실패: ${redact((e as Error).message, KEY).slice(0, 200)}  ← 활용신청이 승인됐는지 확인해 주세요`); out[t] = { error: redact((e as Error).message, KEY).slice(0, 200) }; }
    }
    await writeFile(`${DEBUG_DIR}/sale-api-sample.json`, JSON.stringify(out, null, 1));
    console.log(`\n예시 저장: ${DEBUG_DIR}/sale-api-sample.json (지번·이름·층·일자는 가려져 있어요)`);
    return;
  }

  // 자동 갱신: 어느 종류가 쓸 수 있는지 먼저 한 번씩 시험
  const types: HouseType[] = [];
  for (const t of TYPES) {
    try { await getPage(t, '11680', ymList(2)[0], 1, 1); types.push(t); }
    catch (e) { console.log(`${t} 매매 API는 건너뛰어요(활용신청 전이거나 오류): ${redact((e as Error).message, KEY).slice(0, 120)}`); }
    await sleep(DELAY);
  }
  if (!types.length) { if (flag('--auto')) { console.log('매매 API를 쓸 수 없어 건너뛰어요(사이트의 매매 자료는 그대로).'); return; } fail('매매 API 3개 모두 쓸 수 없어요. 공공데이터포털 활용신청을 확인해 주세요.'); }

  await mkdir(CACHE, { recursive: true });
  const months = ymList(MONTHS), fresh = new Set(months.slice(-FRESH));
  const codes = [...LAWD.map((l) => l.code), ...(await extraCodes())];
  console.log(`지역코드 ${codes.length}개 × ${months.length}개월 × ${types.length}종류(${types.join('·')})`);
  const sales: Sale[] = [];
  let calls = 0, okCalls = 0, raw = 0, bad = 0, cancel = 0, tries = 0;
  const stale: string[] = [];
  for (const t of types) for (const code of codes) for (const ym of months) {
    const file = `${CACHE}/${t}-${code}-${ym}.json`;
    let items: Record<string, unknown>[];
    if (existsSync(file) && !fresh.has(ym) && !flag('--refresh')) items = JSON.parse(await readFile(file, 'utf8'));
    else {
      if (MAX_MIN && Date.now() - STARTED > MAX_MIN * 60_000) fail(`${MAX_MIN}분 안에 다 받지 못했어요(새 호출 ${calls}회). 받은 달은 저장돼 있어 다음 실행에서 이어 받아요`);
      tries++;
      try { items = (await getMonth(t, code, ym)).map(slimSale); calls++; okCalls++; await writeFile(file, JSON.stringify(items)); }
      catch (e) {
        if (!(e instanceof TempError) || !existsSync(file)) throw e;
        stale.push(`${t}-${code}-${ym}`); items = JSON.parse(await readFile(file, 'utf8'));
        if (!okCalls && stale.length >= 8) fail(`처음 ${stale.length}곳을 모두 받지 못했어요(${(e as Error).message}). 포털 장애로 보여요`);
      }
      await sleep(DELAY);
    }
    if (items[0] && missingSaleFields(items[0]).length) fail(`필수 필드를 찾지 못했어요(${t}): ${missingSaleFields(items[0]).join(', ')}. --sample 결과를 전달해 주세요.`);
    for (const it of items) { raw++; const s = normalizeSale(it, t, code); if (s === 'cancel') cancel++; else if (s) sales.push(s); else bad++; }
    process.stdout.write(`\r  ${t} ${code} ${ym} · 누적 ${raw.toLocaleString('ko-KR')}건 · 새 호출 ${calls}`);
  }
  console.log('');
  if (stale.length > tries * 0.3 && !flag('--force')) fail(`새로 받으려던 달의 30% 넘게(${stale.length}/${tries}) 일시 오류가 났어요`);
  if (bad / Math.max(raw, 1) > 0.05 && !flag('--force')) fail(`정규화 실패 ${bad}건(${((bad / raw) * 100).toFixed(1)}%)`);

  const res = buildSales(sales);
  if (existsSync(REPORT) && !flag('--force')) {
    const prev = JSON.parse(await readFile(REPORT, 'utf8'));
    if (prev.deals && res.deals < prev.deals * 0.8) fail(`매매 거래가 ${prev.deals} → ${res.deals}로 20% 넘게 줄었어요. 확인 후 --force`);
  }
  await mkdir(OUT, { recursive: true });
  for (const old of await readdir(OUT).catch(() => [] as string[])) if (/\.json$/.test(old)) await unlink(`${OUT}/${old}`);
  // 깃허브 웹 업로드 한도(25MB) 안으로 시·군·구 단위로 나눈다(전월세와 같은 규칙)
  const LIMIT = 22 * 1024 * 1024, sizes: Record<string, number> = {};
  for (const f of res.files) {
    const whole = JSON.stringify(f);
    sizes[f.sido] = Math.round(whole.length / 1024);
    if (whole.length <= LIMIT) { await writeFile(`${OUT}/${f.sido}.json`, whole); continue; }
    const parts: (typeof f.b)[] = [[]]; let size = 0, cur = '';
    for (const r of f.b) { const n = JSON.stringify(r).length; if (r[0] !== cur && size + n > LIMIT && parts.at(-1)!.length) { parts.push([]); size = 0; } cur = r[0]; parts.at(-1)!.push(r); size += n; }
    for (const [i, b] of parts.entries()) await writeFile(`${OUT}/${f.sido}-${i + 1}.json`, JSON.stringify({ ...f, b }));
  }
  const report = { fetchedAt: new Date().toISOString(), period: [res.from, res.to], types, rawItems: raw, canceled: cancel, dropped: bad, deals: res.deals, buildings: res.buildings, noJibun: res.noJibun, unknownRegion: res.unknown, byType: Object.fromEntries(types.map((t) => [t, sales.filter((s) => s.type === t).length])), fileKB: sizes };
  await writeFile(REPORT, JSON.stringify(report, null, 1));
  console.log(`✓ ${res.from}~${res.to} 매매 ${res.deals.toLocaleString('ko-KR')}건(해제 ${cancel}건 뺌) · 건물 ${res.buildings.toLocaleString('ko-KR')}곳 → ${OUT}/ (${Object.entries(sizes).map(([k, v]) => `${k} ${Math.round(v / 102.4) / 10}MB`).join(', ')})`);
}

main().catch((e) => {
  console.error(e instanceof Abort ? `\n✗ 중단: ${redact(e.message, KEY)}\n  (기존 ${OUT} 는 그대로예요)` : e);
  process.exitCode = 1;
});
