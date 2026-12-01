// 공휴일 받기(2026-12-01) → src/data/holidays.json. 주차장·발급기 '지금 영업 중'이 공휴일 운영시간을 쓰는 데 필요하다.
// 한국천문연구원_특일 정보(공공데이터포털 15012690, 이용허락 제한 없음) getRestDeInfo. 같은 DATA_GO_KR_KEY, '활용신청' 필요.
//   npm run fetch-holidays -- --sample   # 올해 1건 응답 확인(저장 안 함)
//   npm run fetch-holidays               # 올해·내년 목록을 받아 저장(임시공휴일·대체공휴일 포함)
// 안전장치: 받은 해의 목록이 비면(내년 자료가 아직 없을 때 등) 그 해는 기존 목록을 그대로 둔다. 지난해 목록은 지운다.
import { readFileSync, writeFileSync } from 'node:fs';
import { redact } from './lib/parking-api.ts';
import { parseHolidays } from './lib/data-sources.ts';

const KEY = (process.env.DATA_GO_KR_KEY ?? '').trim();
const K = /%[0-9A-Fa-f]{2}/.test(KEY) ? KEY : encodeURIComponent(KEY);
const OUT = 'src/data/holidays.json';
if (!KEY) { console.error('✗ 환경변수 DATA_GO_KR_KEY 가 없어요'); process.exit(1); }

const url = (y: number, m: string) => `https://apis.data.go.kr/B090041/openapi/service/SpcdeInfoService/getRestDeInfo?serviceKey=${K}&solYear=${y}&solMonth=${m}&numOfRows=50&_type=json`;

let firstRaw = '';
async function year(y: number): Promise<string[]> {
  const out: string[] = [];
  for (let m = 1; m <= 12; m++) {
    const r = await fetch(url(y, String(m).padStart(2, '0')), { signal: AbortSignal.timeout(30_000) });
    const raw = await r.text();
    firstRaw ||= `HTTP ${r.status} ${raw.replace(/\s+/g, ' ').slice(0, 300)}`;
    out.push(...parseHolidays(raw));
  }
  return [...new Set(out)].sort();
}

const kst = new Date(Date.now() + 9 * 3600e3);
const Y = kst.getUTCFullYear();
try {
  if (process.argv.includes('--sample')) {
    const r = await fetch(url(Y, '01'), { signal: AbortSignal.timeout(30_000) });
    const raw = await r.text();
    console.log(redact(raw.slice(0, 600), KEY));
    console.log('→', parseHolidays(raw));
    process.exit(0);
  }
  const cur = JSON.parse(readFileSync(OUT, 'utf8')) as Record<string, unknown>;
  const next: Record<string, unknown> = { _source: `한국천문연구원 특일 정보 API(공공데이터포털 15012690), ${kst.toISOString().slice(0, 10)} 받음. 매주 자동(data-freshness.yml).` };
  for (const y of [Y, Y + 1]) {
    const got = await year(y);
    // 올해 공휴일이 하나도 없으면 응답이 이상한 것(빈 응답·형식 변경) → 저장하지 않고 실패로 알린다
    if (y === Y && !got.length) throw new Error(`${Y}년 공휴일이 0일로 왔어요. 첫 응답: ${firstRaw}`);
    next[String(y)] = got.length ? got : cur[String(y)] ?? [];
    console.log(`${y}년 공휴일 ${got.length}일${got.length ? '' : ' (아직 없음 → 기존 목록 유지)'}`);
  }
  const lists = (o: Record<string, unknown>) => JSON.stringify(Object.entries(o).filter(([k]) => /^\d{4}$/.test(k)));
  if (lists(next) === lists(cur)) { console.log('바뀐 공휴일이 없어요(저장 안 함)'); process.exit(0); }
  writeFileSync(OUT, JSON.stringify(next, null, 2) + '\n');
  console.log(`✓ ${OUT} 저장`);
} catch (e) {
  console.error(`✗ ${redact((e as Error).message, KEY)}`);
  console.error('  "등록되지 않은 키"(30) 오류면 공공데이터포털에서 한국천문연구원_특일 정보(15012690) 활용신청이 필요해요.');
  process.exit(1);
}
