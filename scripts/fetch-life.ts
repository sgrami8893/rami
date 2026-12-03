// 동네 생활 자료 수집(2026-12-01) → src/data/life/*.json. 동네 콕보기 동 페이지 '생활' 칸과 생활 지도(약국·공중화장실)에 쓴다.
// 모두 공공데이터포털, 이용허락범위 '제한 없음'. 같은 DATA_GO_KR_KEY, API마다 '활용신청' 필요.
//   pop     행정안전부_법정동별(행정동 통반단위) 주민등록 인구 및 세대현황 (15108071) → 법정동별 인구·세대 (매월 말 기준)
//   age     행정안전부_법정동별(행정동 통반단위) 성/연령별 주민등록 인구수 (15108074) → [전체, 0~9세, 20대, 30대] (2026-12-02 또래 인구)
//   hh      행정안전부_지역별(행정동) 세대원수별 주민등록 세대수 (15097974, odcloud) → 1인 세대. 행정동 자료라 hdong.json 넓이 비율로 법정동에 나눈다(어림값)
//   pharm   국립중앙의료원_전국 약국 정보 조회 서비스 (15000576) → 약국 이름·주소·전화·좌표·요일별 운영시간
//   (공중화장실은 API가 없어 CSV로 받는다 → scripts/build-toilet.ts)
// 저장은 사실 값만(순위·판정 없음). 좌표는 우리 법정동 경계(src/data/geo/emd)로 동 코드(8자리)를 붙인다.
//
// 1) 응답 형식 확인: npm run fetch-life -- --sample          (각 API 2건과 필드 이름, 저장 안 함)
// 2) 수집:          npm run fetch-life -- --only pop,hh,pharm   (기본 전부. 하나가 실패해도 나머지는 저장)
// 안전장치: 이전 파일보다 건수가 20% 넘게 줄면 그 자료는 덮어쓰지 않는다(--force로 무시).
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { DongIndex, pickItems, pick, num, encodeWeekHours, allocateHh, type EmdFeature } from './lib/life.ts';
import { redact } from './lib/parking-api.ts';
import { resolveRegion } from './lib/regions.ts';

const args = process.argv.slice(2);
const flag = (n: string) => args.includes(n);
const optS = (n: string, d: string) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
const SAMPLE = flag('--sample'), FORCE = flag('--force');
const ONLY = new Set(optS('--only', 'pop,age,pharm,clinic,sports')  /* hh(1인 세대)는 2026-12-03 화면에서 빠져 기본으로 받지 않음 */.split(','));
const DELAY = Number(optS('--delay', '150'));
const TRIES = 6;
const KEY = (process.env.DATA_GO_KR_KEY ?? '').trim();
const K = /%[0-9A-Fa-f]{2}/.test(KEY) ? KEY : encodeURIComponent(KEY);
const OUT = 'src/data/life', REPORT = 'src/data/life.report.json', EMD = 'src/data/geo/emd';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const log = (s: string) => console.log(redact(s, KEY));
if (!KEY) { console.error('✗ 환경변수 DATA_GO_KR_KEY 가 없어요'); process.exit(1); }

/** 한 번 부르기: 네트워크·5xx는 4번까지 다시. API 오류(미등록 키 등)는 바로 예외 */
async function call(url: string): Promise<{ items: Record<string, unknown>[]; total: number; raw: string }> {
  let last = '';
  // 연령 API는 한 번에 17~60초 걸린다(2026-12-02 Actions에서 잼). 서버도 60초에 'SERVICETIMEOUT' → 기다림 넉넉히, 그 오류는 다시 시도
  for (let a = 1; a <= TRIES; a++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(110_000) });
      const raw = await r.text();
      if (r.status >= 500 || r.status === 429) throw new Error(`HTTP ${r.status}`);
      let p;
      if (/SERVICETIMEOUT|LIMITED_NUMBER_OF_SERVICE_REQUESTS_PER_SECOND/.test(raw)) throw new Error('서버 시간 초과(SERVICETIMEOUT)');
      try { p = pickItems(raw); } catch (e) { throw Object.assign(new Error(`${(e as Error).message} (HTTP ${r.status})`), { fatal: true }); }
      if (!r.ok && !p.items.length) throw Object.assign(new Error(`HTTP ${r.status} ${raw.slice(0, 200)}`), { fatal: true });
      return { ...p, raw };
    } catch (e) {
      if ((e as { fatal?: boolean }).fatal) throw e;
      last = (e as Error).message;
      if (a < TRIES) await sleep(1500 * 2 ** (a - 1));
    }
  }
  throw new Error(`${TRIES}번 시도했지만 실패: ${last}`);
}
/** 모든 페이지 */
async function all(make: (page: number, rows: number) => string, rows = 1000, max = 500) {
  const first = await call(make(1, rows));
  const items = [...first.items];
  const pages = Math.min(max, Math.ceil((first.total || 0) / rows));
  for (let p = 2; p <= pages; p++) { await sleep(DELAY); items.push(...(await call(make(p, rows))).items); }
  return { items, total: first.total };
}

const emdFiles: Record<string, EmdFeature[]> = {};
for (const f of readdirSync(EMD)) if (f.endsWith('.json')) emdFiles[f.slice(0, -5)] = JSON.parse(readFileSync(`${EMD}/${f}`, 'utf8')).features;
const idx = new DongIndex(emdFiles);
const ymOf = (back: number) => { const d = new Date(Date.now() + 9 * 3600e3); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - back); return `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}`; };
const r6 = (x: number) => Math.round(x * 1e5) / 1e5;

// ───────── 각 자료 ─────────
const SRC = {
  age: (q: Record<string, string>) => `https://apis.data.go.kr/1741000/stdgSexdAgePpltn/selectStdgSexdAgePpltn?serviceKey=${K}&type=JSON&${new URLSearchParams(q)}`,
  pop: (q: Record<string, string>) => `https://apis.data.go.kr/1741000/stdgPpltnHhStus/selectStdgPpltnHhStus?serviceKey=${K}&type=JSON&${new URLSearchParams(q)}`,
  hhDoc: 'https://infuser.odcloud.kr/oas/docs?namespace=15097974/v1',
  hh: (path: string, page: number, rows: number) => `https://api.odcloud.kr/api${path}?serviceKey=${K}&page=${page}&perPage=${rows}&returnType=JSON`,
  pharm: (sido: string, page: number, rows: number) => `https://apis.data.go.kr/B552657/ErmctInsttInfoInqireService/getParmacyListInfoInqire?serviceKey=${K}&Q0=${encodeURIComponent(sido)}&pageNo=${page}&numOfRows=${rows}`,
  // 병·의원(2026-12-03): 국립중앙의료원 전국 병·의원 찾기 서비스(15000736). 약국과 다른 서비스라 활용신청 따로(같은 키)
  clinic: (sido: string, qd: string, page: number, rows: number) => `https://apis.data.go.kr/B552657/HsptlAsembySearchService/getHsptlMdcncListInfoInqire?serviceKey=${K}&Q0=${encodeURIComponent(sido)}&QD=${qd}&pageNo=${page}&numOfRows=${rows}`,
  // 체육관·수영장(2026-12-03): 국민체육진흥공단 전국체육시설 정보(15113986, 이용허락 제한 없음, 실시간). 시·도로 거르는 인자가 없어 전국을 받아 수도권만 남긴다
  sports: (page: number, rows: number) => `https://apis.data.go.kr/B551014/SRVC_API_SFMS_FACI/TODZ_API_SFMS_FACI?serviceKey=${K}&resultType=json&pageNo=${page}&numOfRows=${rows}`,
};
const SIDO_NAMES = ['서울특별시', '경기도', '인천광역시'];

/** odcloud 문서에서 가장 최근 파일의 API 경로(요약 끝 _YYYYMMDD가 가장 큰 것) */
async function latestHhPath() {
  const doc = JSON.parse(await (await fetch(SRC.hhDoc, { signal: AbortSignal.timeout(30_000) })).text());
  const paths = Object.entries(doc.paths as Record<string, { get: { summary: string } }>).map(([p, v]) => ({ p, d: /_(\d{8})\s*$/.exec(v.get.summary)?.[1] ?? '' }));
  paths.sort((a, b) => b.d.localeCompare(a.d));
  if (!paths.length) throw new Error('세대원수 자료 목록이 비어 있어요');
  return paths[0];
}

/** 인구: 시·군·구마다 1번(그 아래 법정동 전부). 법정동 코드 10자리 앞 8자리로 모은다 */
async function fetchStdg(api: (q: Record<string, string>) => string, vec: (it: Record<string, unknown>) => number[], rows = 1000, par = 1) {
  const sgg5 = [...new Set(Object.values(emdFiles).flat().map((f) => f.properties.c.slice(0, 5)))].sort();
  let ym = '';
  for (const back of [1, 2, 3]) { // 지난달 자료가 아직 없으면 그 전달
    const y = ymOf(back);
    const t = await call(api({ stdgCd: '1111000000', srchFrYm: y, srchToYm: y, lv: '3', regSeCd: '1', numOfRows: '10', pageNo: '1' })).catch(() => null); // 종로구로 그달 자료가 나왔는지
    if (t?.items.length) { ym = y; break; }
  }
  if (!ym) throw new Error('최근 3개월 인구 자료가 없어요');
  const d: Record<string, number[]> = {};
  const codes = new Set(Object.values(emdFiles).flat().map((f) => f.properties.c)); // 동은 8자리, 읍·면의 리는 10자리
  // 리 경계를 나누지 않은 읍·면(8자리 경계)은 API가 리 줄만 줄 때가 있어(2026-12-01 점검: 안성 보개면·이천 설성면 등 60곳 인구 빈칸)
  // 그 읍·면 아래 리 줄을 더해 둔다. 읍·면 합계 줄(끝 00)이 따로 오면 그 값을 쓴다(두 번 세지 않게)
  const riSum: Record<string, number[]> = {}, hasTotal = new Set<string>();
  const noData: string[] = [];
  let n = 0;
  // 시·군·구마다 받기(par개씩 동시에). 받은 줄 정리는 아래에서 한 줄씩(순서 무관한 더하기라 동시에 받아도 결과 같음)
  const one = async (s: string) => {
    // 동은 lv 3(읍·면·동), 읍·면 아래 리는 lv 4. 리 경계가 있는 시·군만 lv 4를 더 부른다
    const lvs = [...codes].some((c) => c.length === 10 && c.startsWith(s)) ? ['3', '4'] : ['3'];
    for (const lv of lvs) {
      await sleep(DELAY);
      let items: Record<string, unknown>[] = [];
      try { items = (await all((page, n) => api({ stdgCd: `${s}00000`, srchFrYm: ym, srchToYm: ym, lv, regSeCd: '1', numOfRows: String(n), pageNo: String(page) }), rows, 20000 / rows)).items; }
      catch (e) { if (!/NODATA/.test((e as Error).message)) throw e; noData.push(`${s}/lv${lv}`); continue; } // 자료 없는 시·군·구(개편으로 코드가 바뀐 곳 등)는 건너뛴다
      for (const it of items) {
        const code = pick(it, 'stdgCd');
        if (!/^\d{10}$/.test(code)) continue;
        const v = vec(it);
        if (!Number.isFinite(v[0])) continue;
        const c8 = code.slice(0, 8);
        if (!codes.has(code) && code.slice(8) !== '00' && codes.has(c8)) { // 리 줄인데 경계는 읍·면 하나
          riSum[c8] = v.map((x, i) => (riSum[c8]?.[i] ?? 0) + (Number.isFinite(x) ? x : 0)); continue;
        }
        const c = codes.has(c8) && code.slice(8) === '00' ? c8 : codes.has(code) ? code : '';
        if (!c) continue; // 시·군·구 합계 줄, 리 경계가 따로 있는 읍·면의 합계 줄
        if (c.length === 8) hasTotal.add(c);
        d[c] = v.map((x, i) => (d[c]?.[i] ?? 0) + (Number.isFinite(x) ? x : 0)); n++;
      }
    }
  };
  const queue = [...sgg5];
  await Promise.all(Array.from({ length: par }, async () => { for (let s = queue.shift(); s; s = queue.shift()) await one(s); }));
  let fromRi = 0;
  for (const [c, v] of Object.entries(riSum)) if (!hasTotal.has(c)) { d[c] = v; fromRi++; }
  return { ym: `${ym.slice(0, 4)}-${ym.slice(4)}`, d, count: Object.keys(d).length, rows: n, noData, fromRi };
}

const fetchPop = () => fetchStdg(SRC.pop, (it) => [num(pick(it, 'totNmprCnt')), num(pick(it, 'hhCnt'))]);
/** 또래 인구(2026-12-02): [전체, 0~9세, 20대, 30대]. 남녀 더함. 행안부 15108074(법정동별 성·연령별, 인구 API와 같은 요청 방식) */
const AGE = (it: Record<string, unknown>, a: number) => num(pick(it, `male${a}AgeNmprCnt`)) + num(pick(it, `feml${a}AgeNmprCnt`));
const fetchAge = () => fetchStdg(SRC.age, (it) => [num(pick(it, 'totNmprCnt')), AGE(it, 0), AGE(it, 20), AGE(it, 30)], 100, 3); // 연령 API는 느려서 100줄씩, 3개 동시에

/** 1인 세대: 행정동 → 법정동(넓이 비율). hdong 표는 src/data/geo/hdong.json */
async function fetchHh() {
  const { p, d: date } = await latestHhPath();
  const { items } = await all((page, rows) => SRC.hh(p, page, rows), 1000, 20);
  const hdong = JSON.parse(await readFile('src/data/geo/hdong.json', 'utf8')) as Record<string, Record<string, [string, number][]>>;
  const byFile = new Map<string, { name: string; total: number; one: number }[]>();
  let skipped = 0;
  for (const it of items) {
    const sido = pick(it, '시도명'), sgg = pick(it, '시군구명'), name = pick(it, '읍면동명');
    if (!name || !SIDO_NAMES.includes(sido)) continue;
    const reg = resolveRegion(`${sido} ${sgg}`);
    if (!reg || !emdFiles[`${reg.sido}__${reg.sigungu}`]) { skipped++; continue; }
    const file = `${reg.sido}__${reg.sigungu}`;
    const total = num(pick(it, '전체세대수', '세대수')), one = num(pick(it, '1인세대', '1인 세대'));
    if (!Number.isFinite(total) || !Number.isFinite(one)) continue;
    byFile.set(file, [...(byFile.get(file) ?? []), { name, total, one }]);
  }
  const out: Record<string, [number, number]> = {};
  const miss: string[] = [];
  for (const [file, rows] of byFile) {
    const r = allocateHh(rows, hdong[file] ?? {}, idx.namesIn(file));
    miss.push(...r.miss.map((m) => `${file} ${m}`));
    for (const [dong, [t, o]] of r.out) { const c = idx.codeOf(file, dong); if (c) out[c] = [Math.round(t), Math.round(o)]; }
  }
  return { ym: `${date.slice(0, 4)}-${date.slice(4, 6)}`, d: out, count: Object.keys(out).length, miss, skipped };
}

/** 약국: 시·도마다 전부 */
async function fetchPharm() {
  const rows: (string | number)[][] = [];
  let noXY = 0, noDong = 0;
  for (const sido of SIDO_NAMES) {
    const { items } = await all((page, n) => SRC.pharm(sido, page, n), 1000, 30);
    for (const it of items) {
      const lat = num(pick(it, 'wgs84Lat')), lng = num(pick(it, 'wgs84Lon'));
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || !lat) { noXY++; continue; }
      const dong = idx.find(lat, lng);
      if (!dong) noDong++;
      rows.push([pick(it, 'hpid'), pick(it, 'dutyName'), r6(lat), r6(lng), dong?.c ?? '', pick(it, 'dutyAddr'), pick(it, 'dutyTel1'), encodeWeekHours(it)]);
    }
  }
  rows.sort((a, b) => String(a[0]).localeCompare(String(b[0])));
  return { rows, count: rows.length, noXY, noDong };
}

/** 밤·주말 병원(2026-12-03 사용자 '사는 사람도'): 아플 때 흔히 가는 진료과(내과·소아청소년과·이비인후과·가정의학과)의 의원·병원·종합병원 중
 *  평일 밤 9시 넘어서까지, 일요일, 공휴일 중 하나라도 여는 곳만. 과목을 안 거르면 밤·주말에 여는 피부·성형 의원이 강남에 몰려 급할 때 찾기 어렵다(첫 받기 3,552곳 중 강남구 351).
 *  치과·한의원·요양병원·보건소는 뺀다. 모든 병원 찾기·예약은 전문 앱 몫이라 하지 않는다 */
const CLINIC_DIV = ['의원', '병원', '종합병원'];
/** 이름이 피부·성형 같은 미용 의원은 진료과목에 내과가 적혀 있어도 뺀다(2026-12-03 받은 자료 30곳) */
const CLINIC_SKIP = /성형|피부|에스테|모발|탈모|비만|다이어트/;
const CLINIC_QD: [string, string][] = [['D001', '내과'], ['D002', '소아청소년과'], ['D013', '이비인후과'], ['D022', '가정의학과']];
async function fetchClinic() {
  const by = new Map<string, (string | number)[]>();
  let noXY = 0, noDong = 0, seen = 0, otherDiv = 0, dayOnly = 0;
  const per: Record<string, number> = {};
  for (const sido of SIDO_NAMES) for (const [qd, dept] of CLINIC_QD) {
    const { items } = await all((page, n) => SRC.clinic(sido, qd, page, n), 1000, 30);
    per[dept] = (per[dept] ?? 0) + items.length;
    for (const it of items) {
      seen++;
      const id = pick(it, 'hpid');
      const had = by.get(id);
      if (had) { if (!String(had[8]).split(',').includes(dept)) had[8] = `${had[8]},${dept}`; continue; }
      if (!CLINIC_DIV.includes(pick(it, 'dutyDivNam')) || CLINIC_SKIP.test(pick(it, 'dutyName'))) { otherDiv++; continue; }
      const h = encodeWeekHours(it), d = h.split('|');
      const late = d.slice(0, 5).some((x) => Number(x.split('-')[1] ?? 0) >= 2100);
      if (!late && !d[6] && !d[7]) { dayOnly++; continue; }
      const lat = num(pick(it, 'wgs84Lat')), lng = num(pick(it, 'wgs84Lon'));
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || !lat) { noXY++; continue; }
      const dong = idx.find(lat, lng);
      if (!dong) noDong++;
      by.set(id, [id, pick(it, 'dutyName'), r6(lat), r6(lng), dong?.c ?? '', pick(it, 'dutyAddr'), pick(it, 'dutyTel1'), h, dept]);
    }
  }
  // 가정의학과만 있는 곳은 뺀다: 밤·주말에 여는 가정의학과 단독 의원은 미용 시술 의원이 많았다(2026-12-03 마포 목록 확인)
  const rows = [...by.values()].filter((r) => r[8] !== '가정의학과').sort((a, b) => String(a[0]).localeCompare(String(b[0])));
  return { rows, count: rows.length, seen, per, otherDiv, dayOnly, noXY, noDong };
}
// ── 체육관·수영장 ──
// 공공(지자체·공공기관 소유) + 정상운영 + 체육관(생활·구기·투기)·수영장만. 간이운동장·게이트볼장·축구장 등은 동네마다 너무 많고 이름이 '○○공원 축구장'뿐이라 뺀다(2026-12-03)
const SPORT_KIND: Record<string, string> = { 생활체육관: '체육관', 구기체육관: '체육관', 투기체육관: '체육관', 수영장: '수영장' };
async function fetchSports() {
  const { items } = await all((page, n) => SRC.sports(page, n), 1000, 300);
  const rows: (string | number)[][] = [];
  const seenKey = new Set<string>(); // 같은 시설이 두 번 올라온 곳(이름·자리 같음, 2026-12-03 염리생활체육관)은 한 번만
  let dup = 0, notMetro = 0, notPub = 0, closed = 0, otherKind = 0, noXY = 0, noDong = 0;
  for (const it of items) {
    const sido = pick(it, 'addr_ctpv_nm') || (pick(it, 'faci_road_addr') || pick(it, 'faci_addr')).split(' ')[0];
    if (!/^(서울|경기|인천)/.test(sido)) { notMetro++; continue; }
    if (pick(it, 'faci_gb_nm') !== '공공') { notPub++; continue; }
    if (!/정상/.test(pick(it, 'faci_stat_nm'))) { closed++; continue; }
    const kind = SPORT_KIND[pick(it, 'ftype_nm')];
    if (!kind) { otherKind++; continue; }
    const lat = num(pick(it, 'faci_lat')), lng = num(pick(it, 'faci_lot'));
    if (!(lat > 33 && lng > 124)) { noXY++; continue; }
    const dong = idx.find(lat, lng);
    if (!dong) { noDong++; continue; }
    const key = `${pick(it, 'faci_nm').replace(/\s+/g, '')}@${lat.toFixed(3)},${lng.toFixed(3)}`;
    if (seenKey.has(key)) { dup++; continue; } seenKey.add(key);
    rows.push([pick(it, 'faci_cd').slice(0, 12), pick(it, 'faci_nm').trim(), r6(lat), r6(lng), dong.c, pick(it, 'faci_road_addr') || pick(it, 'faci_addr'), pick(it, 'faci_tel_no'), kind]);
  }
  rows.sort((a, b) => String(a[0]).localeCompare(String(b[0])));
  return { rows, count: rows.length, seen: items.length, dup, notMetro, notPub, closed, otherKind, noXY, noDong };
}

// ───────── 응답 형식 확인 ─────────
if (SAMPLE) {
  const show = async (name: string, url: string) => {
    try {
      const r = await call(url);
      log(`\n=== ${name}: 총 ${r.total}건, 필드 ${Object.keys(r.items[0] ?? {}).join(', ')}`);
      log(JSON.stringify(r.items.slice(0, 2), null, 1).slice(0, 2500));
      if (r.items.length > 2 && 'stdgCd' in (r.items[0] ?? {})) log(`코드: ${r.items.map((i) => `${i.stdgCd}${Object.entries(i).find(([k]) => /Nm$/.test(k) && k !== 'ctpvNm' && k !== 'sggNm')?.[1] ?? ''}`).join(' ').slice(0, 2000)}`);
    } catch (e) { log(`\n=== ${name}: ✗ ${(e as Error).message}`); }
  };
  const y = ymOf(1), y2 = ymOf(2);
  await show(`인구 lv3 ${y}`, SRC.pop({ stdgCd: '1144000000', srchFrYm: y, srchToYm: y, lv: '3', regSeCd: '1', numOfRows: '3', pageNo: '1' }));
  await show(`인구 lv3 ${y2}`, SRC.pop({ stdgCd: '1144000000', srchFrYm: y2, srchToYm: y2, lv: '3', regSeCd: '1', numOfRows: '3', pageNo: '1' }));
  await show(`인구 안성시 lv3 ${y2}(읍·면 합계 줄이 오는지)`, SRC.pop({ stdgCd: '4155000000', srchFrYm: y2, srchToYm: y2, lv: '3', regSeCd: '1', numOfRows: '40', pageNo: '1' }));
  await show(`인구 망원동 ${y2}`, SRC.pop({ stdgCd: '1144012300', srchFrYm: y2, srchToYm: y2, lv: '3', regSeCd: '1', numOfRows: '3', pageNo: '1' }));
  try { const h = await latestHhPath(); log(`\n세대원수 최신 파일: ${h.d} ${h.p}`); await show('1인 세대', SRC.hh(h.p, 1, 2)); } catch (e) { log(`세대원수 ✗ ${(e as Error).message}`); }
  await show(`연령별 인구 망원동 ${y2}`, SRC.age({ stdgCd: '1144012300', srchFrYm: y2, srchToYm: y2, lv: '3', regSeCd: '1', numOfRows: '3', pageNo: '1' }));
  await show('약국', SRC.pharm('서울특별시', 1, 2));
  for (const [qd, dept] of CLINIC_QD) await show(`병·의원 ${dept}(${qd})`, SRC.clinic('서울특별시', qd, 1, 5));
  log(`\n법정동 경계 ${idx.size}곳, 망원동 시험: ${JSON.stringify(idx.find(37.5559, 126.9050))}`);
  process.exit(0);
}

// ───────── 수집·저장 ─────────
await mkdir(OUT, { recursive: true });
const report: Record<string, unknown> = existsSync(REPORT) ? JSON.parse(await readFile(REPORT, 'utf8')) : {};
const prevCount = async (f: string) => { try { const j = JSON.parse(await readFile(`${OUT}/${f}`, 'utf8')); return (j.rows ?? Object.keys(j.d ?? {})).length as number; } catch { return 0; } };
let failed = 0;
async function step(key: string, file: string, run: () => Promise<{ count: number } & Record<string, unknown>>, save: (r: any) => unknown) {
  if (!ONLY.has(key)) return;
  const t0 = Date.now();
  try {
    const r = await run();
    const prev = await prevCount(file);
    if (!r.count) throw new Error('받은 건수가 0이에요');
    if (prev && r.count < prev * 0.8 && !FORCE) throw new Error(`건수 급감 ${prev} → ${r.count} (덮어쓰지 않음, --force로 무시)`);
    await writeFile(`${OUT}/${file}`, JSON.stringify(save(r)));
    const { rows: _r, d: _d, ...meta } = r as Record<string, unknown>;
    delete report[`${key}Error`];
    report[key] = { ...meta, at: new Date().toISOString().slice(0, 10), sec: Math.round((Date.now() - t0) / 1000) };
    log(`✓ ${key}: ${r.count.toLocaleString('ko-KR')}건 → ${OUT}/${file}`);
  } catch (e) {
    failed++;
    report[`${key}Error`] = { at: new Date().toISOString().slice(0, 10), msg: redact((e as Error).message, KEY).slice(0, 300) };
    log(`✗ ${key}: ${(e as Error).message}`);
  }
}
const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
await step('pop', 'pop.json', fetchPop, (r) => ({ ym: r.ym, d: r.d }));
await step('age', 'age.json', fetchAge, (r) => ({ ym: r.ym, d: r.d }));
await step('hh', 'hh.json', fetchHh, (r) => ({ ym: r.ym, d: r.d }));
await step('pharm', 'pharmacy.json', fetchPharm, (r) => ({ at: today, rows: r.rows }));
await step('clinic', 'clinic.json', fetchClinic, (r) => ({ at: today, rows: r.rows }));
await step('sports', 'sports.json', fetchSports, (r) => ({ at: today, rows: r.rows }));
await writeFile(REPORT, JSON.stringify(report, null, 1));
if (failed === ONLY.size) process.exit(1);
