// 동마다 새로 올라온 전월세 계약 받기(2026-12-03). 매일 새벽 GitHub Actions(rent-new.yml)가 돌린다.
//   npm run fetch-rent-new            → src/data/rent-new.json (최근 8일)
// 방법: 이번 달·지난달 × 수도권 지역코드 × 4종류(빌라·오피스텔·아파트·원룸·다가구)를 받아(하루 약 600번, 종류마다 무료 1만 번 안)
//   .cache/rent-new/seen.json(지난번 지문 개수, Actions 캐시)과 견줘 늘어난 줄만 오늘 '올라온' 계약으로 친다.
//   캐시가 없으면(첫 실행·캐시 지워짐) 그날은 기준만 잡고 새 계약을 만들지 않는다.
//   한 곳이 일시 오류면 그곳은 지난 지문을 그대로 두고 건너뛴다(다음 날 한꺼번에 '새'로 잡힘 — 늦게라도 빠지지 않게).
// 층·지번·건물 이름·계약일은 결과 파일에 쓰지 않는다(scripts/lib/rent-new.ts 맨 위 설명).
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { parsePage, redact, type Page } from './lib/parking-api.ts';
import { LAWD, regionOfDeal } from './lib/rent-lawd.ts';
import { normalizeDeal, type Deal, type HouseType } from './lib/rent.ts';
import { RENT_API } from './lib/rent-api.ts';
import { NEW_TYPES, countOf, newDeals, toRow, mergeNew, type Counts, type NewFile, type NewRow } from './lib/rent-new.ts';

const KEY = (process.env.DATA_GO_KR_KEY ?? '').trim();
const OUT = 'src/data/rent-new.json', STATE = '.cache/rent-new/seen.json', REPORT = 'src/data/rent.report.json';
const ROWS = 1000, DELAY = 120;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
class Temp extends Error {}
class Denied extends Error {}

/** 한국 시각 이번 달·지난달(YYYYMM). 자정 넘어(00:47) 받으니 새로 생긴 줄은 '어제' 올라온 것으로 적는다(TODAY = 한국 시각 어제) */
const kst = new Date(Date.now() + 9 * 3600e3);
const TODAY = new Date(kst.getTime() - 864e5).toISOString().slice(0, 10);
const MONTHS = [1, 0].map((i) => { const x = new Date(Date.UTC(kst.getUTCFullYear(), kst.getUTCMonth() - i, 1)); return `${x.getUTCFullYear()}${String(x.getUTCMonth() + 1).padStart(2, '0')}`; });

async function getPage(t: HouseType, code: string, ym: string, page: number): Promise<Page> {
  const k = /%[0-9A-Fa-f]{2}/.test(KEY) ? KEY : encodeURIComponent(KEY);
  const u = `${RENT_API[t]}?serviceKey=${k}&LAWD_CD=${code}&DEAL_YMD=${ym}&pageNo=${page}&numOfRows=${ROWS}`;
  let last = '';
  for (let a = 1; a <= 4; a++) {
    try {
      const res = await fetch(u, { signal: AbortSignal.timeout(30_000) });
      const text = await res.text();
      if (res.status === 401 || res.status === 403) throw new Denied(`HTTP ${res.status}`);
      if (!res.ok) throw new Temp(`HTTP ${res.status}`);
      try { return parsePage(text); } catch (e) {
        const m = (e as Error).message;
        if (/SERVICE_KEY|등록되지|NOT_REGISTERED|ACCESS DENIED|30\b|20\b/i.test(m) && !/\b(01|04|05|99)\b/.test(m)) throw new Denied(m);
        throw new Temp(m);
      }
    } catch (e) {
      if (e instanceof Denied) throw e;
      last = redact((e as Error).message, KEY);
      if (a < 4) await sleep(3000 * 2 ** (a - 1));
    }
  }
  throw new Temp(`${t} ${code} ${ym}: ${last}`);
}
async function getMonth(t: HouseType, code: string, ym: string) {
  const first = await getPage(t, code, ym, 1); const items = [...first.items];
  for (let p = 2; p <= Math.ceil(first.totalCount / ROWS); p++) { await sleep(DELAY); items.push(...(await getPage(t, code, ym, p)).items); }
  if (items.length !== first.totalCount) throw new Temp(`${t} ${code} ${ym}: 받은 건수 ${items.length} ≠ ${first.totalCount}`);
  return items;
}

async function main() {
  if (!KEY) throw new Error('환경변수 DATA_GO_KR_KEY 가 없어요');
  const extra: string[] = existsSync(REPORT) ? (JSON.parse(await readFile(REPORT, 'utf8')).discoveredCodes ?? []) : [];
  const codes = [...new Set([...LAWD.map((l) => l.code), ...extra])];
  const hadState = existsSync(STATE);
  const seen: Record<string, Counts> = hadState ? JSON.parse(await readFile(STATE, 'utf8')) : {};
  const prev: NewFile | null = existsSync(OUT) ? JSON.parse(await readFile(OUT, 'utf8')) : null;
  const next: Record<string, Counts> = {};
  const add: Record<string, NewRow[]> = {};
  let calls = 0, temp = 0, fresh = 0, total = 0, unknown = 0;
  const skipped: string[] = [];
  for (const t of NEW_TYPES) {
    let denied = false;
    // 이 종류를 지난번에 못 받았으면(활용신청이 새로 승인됨 등) 오늘은 기준만 잡는다(한꺼번에 '새'로 쏟아지지 않게)
    const typeSeen = Object.keys(seen).some((k) => k.startsWith(`${t}|`));
    for (const code of codes) {
      if (denied) break;
      for (const ym of MONTHS) {
        const key = `${t}|${code}|${ym}`;
        let deals: Deal[];
        try {
          deals = (await getMonth(t, code, ym)).map((it) => normalizeDeal(it, t, code)).filter((d): d is Deal => !!d); calls++;
        } catch (e) {
          if (e instanceof Denied) { denied = true; skipped.push(`${t}(${(e as Error).message.slice(0, 60)})`); break; }
          temp++; if (seen[key]) next[key] = seen[key]; console.log(`\n  일시 오류, 지난 지문 유지: ${(e as Error).message.slice(0, 120)}`);
          if (!calls && temp >= 8) throw new Error(`처음 ${temp}곳을 모두 받지 못했어요. 공공데이터포털 장애로 보여요`);
          continue;
        }
        total += deals.length;
        next[key] = countOf(deals);
        // 지난번 지문이 아예 없으면(첫 실행) 기준만. 이 달만 처음이면(달이 바뀜) 모두 새 계약
        if (hadState && typeSeen) for (const d of newDeals(seen[key], deals)) {
          const r = regionOfDeal(d.code, d.dong); if (!r) { unknown++; continue; }
          (add[`${r.sido}/${r.sigungu}/${d.dong}`] ??= []).push(toRow(d, TODAY)); fresh++;
        }
        process.stdout.write(`\r  ${t} ${code} ${ym} · 받은 ${total.toLocaleString('ko-KR')}건 · 새 ${fresh.toLocaleString('ko-KR')}건 · 호출 ${calls}`);
        await sleep(DELAY);
      }
    }
  }
  console.log('');
  if (!calls) throw new Error('하나도 받지 못했어요');
  if (temp > calls * 0.3) throw new Error(`30% 넘게(${temp}/${calls + temp}) 일시 오류라 오늘 결과를 쓰지 않아요`);
  const out = mergeNew(prev, add, TODAY, new Date().toISOString(), !hadState);
  await writeFile(OUT, JSON.stringify(out));
  await mkdir('.cache/rent-new', { recursive: true });
  await writeFile(STATE, JSON.stringify(next));
  console.log(`${TODAY} 올라온 것으로 친 새 계약 ${fresh.toLocaleString('ko-KR')}건${hadState ? '' : ' — 첫 실행이라 기준만 잡았어요'}, 동 ${Object.keys(out.d).length}곳, 지역 모름 ${unknown}건, 일시 오류 ${temp}곳${skipped.length ? `, 건너뛴 종류: ${skipped.join(', ')}` : ''}`);
}
main().catch((e) => { console.error(`\n✗ ${(e as Error).message}`); process.exit(1); });
