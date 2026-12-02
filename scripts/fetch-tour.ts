// 동네 둘러보기 자료 받기(2026-12-01 사용자 "동네 홍보나 소개같은 것도") → src/data/life/tour.json + src/data/tour.report.json
// 동 페이지(/kok/…) '동네 둘러보기' 카드와 이름 아래 소개 한 줄에 쓴다. 소개 글은 이 자료로 사실만 엮어 우리가 쓴다(남의 소개글 복사 없음).
//   market  전국전통시장표준데이터(행정안전부·지자체, 공공데이터포털 표준데이터)  시장 이름·점포 수·좌표
//   park    전국도시공원정보표준데이터(15012890)  공원 이름·구분·면적·좌표(어린이공원·소공원은 빼고)
//   fest    전국문화축제표준데이터(15013104) + 한국관광공사 행사·축제(searchFestival2)  이름·기간·좌표
//   sight   한국관광공사 국문 관광정보 서비스 TourAPI(15101578) 관광지(12)·문화시설(14)  이름·좌표·사진(공공누리 1유형인 것만)
// 모두 같은 DATA_GO_KR_KEY, 데이터마다 '활용신청' 필요. 한국관광공사 자료는 출처 '한국관광공사' 표시 필수.
// 좌표는 우리 법정동 경계(src/data/geo/emd)로 동 코드(8자리)를 붙인다. 수도권(서울·인천·경기) 밖은 버린다.
//
// 1) 응답 형식 확인: npm run fetch-tour -- --sample   (각 API 2건과 필드 이름, 저장 안 함)
// 2) 받기:          npm run fetch-tour -- --only market,park,fest,sight
// 안전장치: 이전보다 건수가 20% 넘게 줄면 그 종류는 이전 것을 그대로 둔다(--force로 무시). 하나가 실패해도 나머지는 저장.
import { readFile, writeFile } from 'node:fs/promises';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { DongIndex, pickItems, pick, num, type EmdFeature } from './lib/life.ts';
import { redact } from './lib/parking-api.ts';
import { TOUR_KINDS, normName, parkKeep, toDay, cleanUrl, type TourRow, type TourKind } from './lib/tour.ts';

const args = process.argv.slice(2);
const flag = (n: string) => args.includes(n);
const optS = (n: string, d: string) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
const SAMPLE = flag('--sample'), FORCE = flag('--force');
// 2026-12-03 사용자 '빈약한 데이터는 과감히 버리자': 전통시장·축제는 더 받지 않는다(화면에서도 안 씀). 공원·볼거리만
const ONLY = new Set(optS('--only', 'park,sight').split(','));
const KEY = (process.env.DATA_GO_KR_KEY ?? '').trim();
const K = /%[0-9A-Fa-f]{2}/.test(KEY) ? KEY : encodeURIComponent(KEY);
const OUT = 'src/data/life/tour.json', REPORT = 'src/data/tour.report.json', EMD = 'src/data/geo/emd';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const log = (s: string) => console.log(redact(s, KEY));
if (!KEY) { console.error('✗ 환경변수 DATA_GO_KR_KEY 가 없어요'); process.exit(1); }

async function call(url: string) {
  let last = '';
  for (let a = 1; a <= 4; a++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(40_000) });
      const raw = await r.text();
      if (r.status >= 500 || r.status === 429) throw new Error(`HTTP ${r.status}`);
      let p;
      try { p = pickItems(raw); } catch (e) { throw Object.assign(new Error(`${(e as Error).message} (HTTP ${r.status})`), { fatal: true }); }
      if (!r.ok && !p.items.length) throw Object.assign(new Error(`HTTP ${r.status} ${raw.slice(0, 200)}`), { fatal: true });
      return p;
    } catch (e) {
      if ((e as { fatal?: boolean }).fatal) throw e;
      last = (e as Error).message;
      if (a < 4) await sleep(1500 * 2 ** (a - 1));
    }
  }
  throw new Error(`4번 시도했지만 실패: ${last}`);
}
async function all(make: (page: number, rows: number) => string, rows = 1000, max = 100) {
  const first = await call(make(1, rows));
  const items = [...first.items];
  const pages = Math.min(max, Math.ceil((first.total || 0) / rows));
  for (let p = 2; p <= pages; p++) { await sleep(150); items.push(...(await call(make(p, rows))).items); }
  return items;
}

const STD = (svc: string) => (page: number, rows: number) => `https://api.data.go.kr/openapi/${svc}?serviceKey=${K}&pageNo=${page}&numOfRows=${rows}&type=json`;
const TOUR = (op: string, q: Record<string, string>) => (page: number, rows: number) =>
  `https://apis.data.go.kr/B551011/KorService2/${op}?serviceKey=${K}&MobileOS=ETC&MobileApp=dongnekokkok&_type=json&numOfRows=${rows}&pageNo=${page}&${new URLSearchParams(q)}`;
const SRC = {
  market: STD('tn_pubr_public_trdit_mrkt_api'),
  park: STD('tn_pubr_public_cty_park_info_api'),
  festStd: STD('tn_pubr_public_cltur_fstvl_api'),
};
/** 한국관광공사 법정동 시·도 코드(KorService2): 서울 11, 인천 28, 경기 41 */
const TOUR_SIDO = ['11', '28', '41'];

const emd: Record<string, EmdFeature[]> = {};
for (const f of readdirSync(EMD)) if (f.endsWith('.json')) emd[f.slice(0, -5)] = JSON.parse(readFileSync(`${EMD}/${f}`, 'utf8')).features;
const idx = new DongIndex(emd);
const r5 = (x: number) => Math.round(x * 1e5) / 1e5;
const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);

/** 좌표 → 행(수도권 동 밖이면 null) */
function row(k: TourKind, id: string, name: string, sub: string, lat: number, lng: number, extra: Partial<Pick<TourRow, 's' | 'e' | 'img' | 'u' | 'c'>> = {}): TourRow | null {
  if (!name || !Number.isFinite(lat) || !Number.isFinite(lng) || !lat || !lng) return null;
  const d = idx.find(lat, lng);
  if (!d) return null;
  return { k, id, n: name, sub, lat: r5(lat), lng: r5(lng), d: d.c, ...extra };
}

async function fetchMarket() {
  const out: TourRow[] = [];
  for (const it of await all(SRC.market)) {
    const stores = num(pick(it, 'storNumber', 'storCo'));
    const r = row('market', `m${normName(pick(it, 'mrktNm'))}`, pick(it, 'mrktNm'), Number.isFinite(stores) && stores > 0 ? `점포 ${stores.toLocaleString('ko-KR')}곳` : pick(it, 'mrktType', 'mrktSe') || '전통시장', num(pick(it, 'latitude')), num(pick(it, 'longitude')));
    if (r) out.push(r);
  }
  return out;
}
async function fetchPark() {
  const out: TourRow[] = [];
  for (const it of await all(SRC.park, 1000, 40)) {
    const kind = pick(it, 'parkSe');
    if (!parkKeep(kind)) continue;
    const area = num(pick(it, 'parkAr'));
    const r = row('park', `p${pick(it, 'manageNo') || normName(pick(it, 'parkNm'))}`, pick(it, 'parkNm'), kind || '공원', num(pick(it, 'latitude')), num(pick(it, 'longitude')), { s: Number.isFinite(area) ? String(Math.round(area)) : undefined });
    if (r) out.push(r);
  }
  return out;
}
async function fetchFest() {
  const out: TourRow[] = [];
  // 표준데이터(지자체 축제): 끝난 축제는 버린다
  for (const it of await all(SRC.festStd, 1000, 10).catch((e) => { log(`축제 표준데이터 ✗ ${(e as Error).message}`); return []; })) {
    const s = toDay(pick(it, 'fstvlStartDate')), e = toDay(pick(it, 'fstvlEndDate')) || s;
    if (!s || e < today) continue;
    const r = row('fest', `f${normName(pick(it, 'fstvlNm'))}${s}`, pick(it, 'fstvlNm'), pick(it, 'opar'), num(pick(it, 'latitude')), num(pick(it, 'longitude')), { s, e, u: cleanUrl(pick(it, 'homepageUrl')) });
    if (r) out.push(r);
  }
  // 한국관광공사 행사·축제: 오늘 이후 끝나는 것
  for (const sd of TOUR_SIDO) {
    for (const it of await all(TOUR('searchFestival2', { eventStartDate: new Date(Date.now() - 60 * 864e5).toISOString().slice(0, 10).replace(/-/g, ''), lDongRegnCd: sd, arrange: 'C' }), 500, 10).catch((e) => { log(`관광공사 축제 ${sd} ✗ ${(e as Error).message}`); return []; })) {
      const s = toDay(pick(it, 'eventstartdate')), e = toDay(pick(it, 'eventenddate')) || s;
      if (!s || e < today) continue;
      const r = row('fest', `t${pick(it, 'contentid')}`, pick(it, 'title'), pick(it, 'addr1'), num(pick(it, 'mapy')), num(pick(it, 'mapx')), { s, e, img: imgOf(it), c: pick(it, 'lclsSystm3', 'cat3') || undefined });
      if (r) out.push(r);
    }
  }
  // 관광공사 축제는 목록에 홈페이지가 없어 하나씩 공통정보(detailCommon2)에서 받는다(수도권 수십 건)
  for (const r of out) {
    if (!r.id.startsWith('t') || r.u) continue;
    await sleep(150);
    const d = await all(TOUR('detailCommon2', { contentId: r.id.slice(1) }), 1, 1).catch(() => []);
    const u = cleanUrl(pick(d[0] ?? {}, 'homepage'));
    if (u) r.u = u;
  }
  log(`축제 홈페이지 있음 ${out.filter((r) => r.u).length}/${out.length}`);
  return out;
}
/** 공공누리 1유형(출처 표시만 하면 되는 사진)일 때만 사진 주소 */
const imgOf = (it: Record<string, unknown>) => (pick(it, 'cpyrhtDivCd') === 'Type1' ? (pick(it, 'firstimage2', 'firstimage') || undefined)?.replace(/^http:/, 'https:') : undefined);
async function fetchSight() {
  const out: TourRow[] = [];
  for (const sd of TOUR_SIDO) for (const ct of ['12', '14']) {
    for (const it of await all(TOUR('areaBasedList2', { contentTypeId: ct, lDongRegnCd: sd, arrange: 'C' }), 1000, 20)) {
      const r = row('sight', `t${pick(it, 'contentid')}`, pick(it, 'title'), ct === '12' ? '볼거리' : '문화시설', num(pick(it, 'mapy')), num(pick(it, 'mapx')), { img: imgOf(it) });
      if (r) out.push(r);
    }
  }
  return out;
}

if (SAMPLE) {
  const show = async (name: string, url: string) => {
    try { const r = await call(url); log(`\n=== ${name}: 총 ${r.total}건, 필드 ${Object.keys(r.items[0] ?? {}).join(', ')}`); log(JSON.stringify(r.items.slice(0, 2), null, 1).slice(0, 2000)); }
    catch (e) { log(`\n=== ${name}: ✗ ${(e as Error).message}`); }
  };
  await show('전통시장', SRC.market(1, 2));
  await show('도시공원', SRC.park(1, 2));
  await show('축제 표준', SRC.festStd(1, 2));
  await show('관광공사 관광지(서울)', TOUR('areaBasedList2', { contentTypeId: '12', lDongRegnCd: '11', arrange: 'C' })(1, 2));
  await show('관광공사 축제(서울)', TOUR('searchFestival2', { eventStartDate: today.replace(/-/g, ''), lDongRegnCd: '11', arrange: 'C' })(1, 2));
  process.exit(0);
}

const prev: { at?: string; rows?: TourRow[] } = existsSync(OUT) ? JSON.parse(await readFile(OUT, 'utf8')) : {};
const report: Record<string, unknown> = existsSync(REPORT) ? JSON.parse(await readFile(REPORT, 'utf8')) : {};
const byKind = new Map<TourKind, TourRow[]>(TOUR_KINDS.map((k) => [k, (prev.rows ?? []).filter((r) => r.k === k)]));
const RUN: Record<TourKind, () => Promise<TourRow[]>> = { market: fetchMarket, park: fetchPark, fest: fetchFest, sight: fetchSight };
byKind.set('market', []); byKind.set('fest', []); // 예전 자료에 남은 시장·축제도 지운다(2026-12-03)
let failed = 0, ran = 0;
for (const k of TOUR_KINDS) {
  if (!ONLY.has(k)) continue;
  ran++;
  try {
    const got = await RUN[k]();
    const old = byKind.get(k)!.length;
    if (!got.length && k !== 'fest') throw new Error('받은 건수가 0이에요');
    if (k !== 'fest' && old && got.length < old * 0.8 && !FORCE) throw new Error(`건수 급감 ${old} → ${got.length} (덮어쓰지 않음, --force로 무시)`);
    const seen = new Set<string>(), keep: TourRow[] = [];
    for (const r of got) { const key = `${r.d}|${normName(r.n)}`; if (seen.has(key)) continue; seen.add(key); keep.push(r); }
    byKind.set(k, keep);
    delete report[`${k}Error`];
    report[k] = { count: keep.length, at: today };
    log(`✓ ${k}: ${keep.length.toLocaleString('ko-KR')}곳`);
  } catch (e) {
    failed++;
    report[`${k}Error`] = { at: today, msg: redact((e as Error).message, KEY).slice(0, 300) };
    log(`✗ ${k}: ${(e as Error).message}`);
  }
}
// 축제는 받기에 실패해도 끝난 것은 늘 지운다
byKind.set('fest', byKind.get('fest')!.filter((r) => (r.e ?? r.s ?? '') >= today));
// 같은 동에 같은 이름이 여러 종류로 오면(관광공사 관광지 = 공원 등) 시장·공원 쪽을 남긴다
const taken = new Set([...byKind.get('market')!, ...byKind.get('park')!].map((r) => `${r.d}|${normName(r.n)}`));
byKind.set('sight', byKind.get('sight')!.filter((r) => !taken.has(`${r.d}|${normName(r.n)}`)));
const rows = TOUR_KINDS.flatMap((k) => byKind.get(k)!).sort((a, b) => a.d.localeCompare(b.d) || a.k.localeCompare(b.k) || a.id.localeCompare(b.id));
await writeFile(OUT, JSON.stringify({ at: today, rows }));
await writeFile(REPORT, JSON.stringify(report, null, 1));
if (failed === ran) process.exit(1);
