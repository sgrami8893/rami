// 동네 운동 시설(2026-12-03 사용자 '사는 사람도', 1 병원 → 3 체육관 → 2 반려견 순서) → src/data/life/sports.json
//   std    행정안전부 전국공공시설개방정보표준데이터(15013117, 이용허락 제한 없음): 공공기관이 빌려주는 체육관·운동장·코트. 회의실·강의실 등은 뺀다
//   seoul  서울 열린데이터광장 공공서비스예약 체육시설(ListPublicReservationSport, SEOUL_KEY): 서울 테니스장·풋살장 등 예약 링크
// 수영장은 넣지 않는다: 행안부 수영장업(15155038)은 사립·어린이 수영 교실 허가 목록뿐이라 구민 수영장을 찾는 데 못 씀(2026-12-03 확인).
// 예약·결제는 하지 않는다. 각 시설의 예약 주소(공공서비스예약·시설 홈페이지)로 넘긴다.
// 줄: [id, 이름, 위도, 경도, 동코드, 종목('테니스장,풋살장'), 평일 'HHMM-HHMM', 주말 'HHMM-HHMM', 요금('무료'|'유료'|''), 예약 방법, 예약 주소, 전화, 출처('std'|'seoul')]
// 실행: npm run fetch-sports  (--sample: 몇 줄만 보고 저장 안 함)
import { readFile, writeFile } from 'node:fs/promises';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { DongIndex, pickItems, pick, num, type EmdFeature } from './lib/life.ts';
import { redact } from './lib/parking-api.ts';

const SAMPLE = process.argv.includes('--sample'), FORCE = process.argv.includes('--force');
const KEY = (process.env.DATA_GO_KR_KEY ?? '').trim();
const K = /%[0-9A-Fa-f]{2}/.test(KEY) ? KEY : encodeURIComponent(KEY);
const SEOUL = (process.env.SEOUL_KEY ?? '').trim();
const OUT = 'src/data/life/sports.json', REPORT = 'src/data/life.report.json', EMD = 'src/data/geo/emd';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const log = (s: string) => console.log(redact(redact(s, KEY), SEOUL || '@@none'));
if (!KEY) { console.error('✗ 환경변수 DATA_GO_KR_KEY 가 없어요'); process.exit(1); }

const emd: Record<string, EmdFeature[]> = {};
for (const f of readdirSync(EMD)) if (f.endsWith('.json')) emd[f.slice(0, -5)] = JSON.parse(readFileSync(`${EMD}/${f}`, 'utf8')).features;
const idx = new DongIndex(emd);
const r6 = (x: number) => Math.round(x * 1e5) / 1e5;

async function get(url: string) {
  let last = '';
  for (let a = 1; a <= 5; a++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(60_000) });
      const t = await r.text();
      if (r.status >= 500 || /SERVICETIMEOUT/.test(t)) throw new Error(`HTTP ${r.status}`);
      return t;
    } catch (e) { last = (e as Error).message; await sleep(1500 * 2 ** (a - 1)); }
  }
  throw new Error(`5번 시도했지만 실패: ${last}`);
}

/** 종목 이름 고르기: 표준데이터 '배드맨턴장' 같은 오타·'기타(탁구장)' 괄호를 정리. 운동 시설이 아니면 null */
const SPORT = /체육관|운동장|경기장|축구|풋살|테니스|배드민턴|배드맨턴|농구|배구|족구|야구|탁구|게이트볼|파크골프|그라운드골프|골프|피클볼|수영|체력단련|헬스|다목적구장|인라인|스케이트|볼링|클라이밍|씨름/;
function kindOf(t: string, name = '') {
  let k = t.replace(/^기타\((.+)\)$/, '$1').replace('배드맨턴', '배드민턴').replace('풋살경기장', '풋살장').replace('체육관+다목적실', '체육관').trim();
  if (k === '기타' || k === '') { const m = SPORT.exec(name); if (!m) return null; k = m[0].endsWith('장') || m[0] === '체육관' ? m[0] : `${m[0]}장`; }
  return SPORT.test(k) ? k : null;
}
const hm = (s: unknown) => { const t = String(s ?? '').replace(/[^0-9]/g, '').padStart(4, '0').slice(0, 4); return /^\d{4}$/.test(t) && t !== '0000' ? t : ''; };
const span = (a: unknown, b: unknown) => { const s = hm(a), e = hm(b); if (!s || !e) return ''; return `${s}-${e === '2359' ? '2400' : e}`; };
const isMetro = (addr: string) => /^(서울|경기|인천)/.test(addr);
/** 예약 방법 글자를 짧게: '인터넷+전화+방문' → '인터넷·전화·방문' */
const howOf = (s: string) => [...new Set((s || '').replace(/공공서비스예약(관리)?시스템/g, '인터넷').replace(/온라인(대관|예약|\s*신청)?|홈페이지|인터넷\s*예약/g, '인터넷').replace(/유선/g, '전화').replace(/방문접수/g, '방문').split(/[+,/·\s]|혹은|또는/).map((x) => x.trim()).filter((x) => ['인터넷', '전화', '방문'].includes(x)))].join('·');

type Place = { id: string; name: string; lat: number; lng: number; kinds: Set<string>; wd: string; we: string; fee: string; how: string; url: string; tel: string; src: string };
const places = new Map<string, Place>();
const keyOf = (name: string, lat: number, lng: number) => `${name.replace(/\s+/g, '')}@${lat.toFixed(3)},${lng.toFixed(3)}`;

// ── 1) 전국공공시설개방정보 표준데이터 ──
async function fromStd() {
  const all: Record<string, unknown>[] = [];
  for (let p = 1; p <= (SAMPLE ? 1 : 60); p++) {
    const t = await get(`https://api.data.go.kr/openapi/tn_pubr_public_pblfclt_opn_info_api?serviceKey=${K}&type=json&pageNo=${p}&numOfRows=${SAMPLE ? 20 : 1000}`);
    const { items } = pickItems(t); all.push(...items);
    if (items.length < 1000) break;
    await sleep(200);
  }
  let n = 0, notSport = 0, notMetro = 0, noXY = 0;
  for (const it of all) {
    const addr = pick(it, 'rdnmadr') || pick(it, 'lnmadr');
    if (!isMetro(addr)) { notMetro++; continue; }
    const kind = kindOf(pick(it, 'openFcltyType'), pick(it, 'openFcltyNm'));
    if (!kind) { notSport++; continue; }
    const lat = num(pick(it, 'latitude')), lng = num(pick(it, 'longitude'));
    if (!(lat > 33 && lng > 124)) { noXY++; continue; }
    // 같은 곳(개방장소명)의 여러 칸(테니스장 1·2면 등)은 한 곳으로
    const place = pick(it, 'openLcNm') || pick(it, 'openFcltyNm');
    const k = keyOf(place, lat, lng);
    const had = places.get(k);
    const url = pick(it, 'homepageUrl').trim();
    if (had) { had.kinds.add(kind); continue; }
    places.set(k, { id: `s${places.size + 1}`, name: place, lat: r6(lat), lng: r6(lng), kinds: new Set([kind]),
      wd: span(pick(it, 'weekdayOperOpenHhmm'), pick(it, 'weekdayOperColseHhmm')), we: span(pick(it, 'wkendOperOpenHhmm'), pick(it, 'wkendOperCloseHhmm')),
      fee: pick(it, 'pchrgUseYn') === 'Y' ? '유료' : pick(it, 'pchrgUseYn') === 'N' ? '무료' : '', how: howOf(pick(it, 'sbscrptnMthSe')),
      url: /^https?:\/\//.test(url) ? url : '', tel: pick(it, 'phoneNumber'), src: 'std' });
    n++;
  }
  return { rows: all.length, places: n, notSport, notMetro, noXY };
}

// ── 2) 서울 공공서비스예약 체육시설 ──
async function fromSeoul() {
  if (!SEOUL) return { skipped: 'SEOUL_KEY 없음' };
  const rows: Record<string, string>[] = [];
  for (let a = 1; a <= 5000; a += 1000) {
    const j = JSON.parse(await get(`http://openapi.seoul.go.kr:8088/${SEOUL}/json/ListPublicReservationSport/${a}/${a + 999}/`));
    const r = j?.ListPublicReservationSport?.row ?? []; rows.push(...r);
    if (r.length < 1000 || SAMPLE) break;
  }
  let n = 0, merged = 0, noXY = 0;
  for (const r of rows) {
    const lat = num(r.Y), lng = num(r.X);
    if (!(lat > 33 && lng > 124)) { noXY++; continue; }
    const kind = kindOf(r.MINCLASSNM ?? '', r.SVCNM ?? '') ?? '운동장';
    const name = (r.PLACENM ?? '').split('>')[0].trim() || r.SVCNM;
    // 표준데이터에 같은 곳이 있으면(이름 같고 300m 안) 종목·예약 주소만 더한다
    const near = [...places.values()].find((p) => p.name.replace(/\s+/g, '') === name.replace(/\s+/g, '') && Math.abs(p.lat - lat) < 0.003 && Math.abs(p.lng - lng) < 0.003);
    const k = near ? '' : keyOf(name, lat, lng);
    const p = near ?? places.get(k);
    // 예약 주소: 그 서비스의 서울시 공공서비스예약 화면(접수 중인 것을 먼저). 자료는 매달 다시 받아 바뀐 주소를 따라간다
    const url = /^https:\/\/yeyak\.seoul\.go\.kr\//.test(r.SVCURL ?? '') ? r.SVCURL : '';
    if (p) { p.kinds.add(kind); if (url && (!p.url || r.SVCSTATNM === '접수중')) p.url = url; if (!p.how) p.how = '인터넷'; if (near) merged++; continue; }
    places.set(k, { id: `s${places.size + 1}`, name, lat: r6(lat), lng: r6(lng), kinds: new Set([kind]), wd: '', we: '',
      fee: /무료/.test(r.PAYATNM ?? '') ? '무료' : /유료/.test(r.PAYATNM ?? '') ? '유료' : '', how: '인터넷', url, tel: r.TELNO ?? '', src: 'seoul' });
    n++;
  }
  return { rows: rows.length, places: n, merged, noXY };
}

const std = await fromStd();
const seoul = await fromSeoul().catch((e) => ({ error: (e as Error).message }));
const rows = [...places.values()].map((p) => {
  const d = idx.find(p.lat, p.lng);
  return [p.id, p.name, p.lat, p.lng, d?.c ?? '', [...p.kinds].join(','), p.wd, p.we, p.fee, p.how, p.url, p.tel, p.src];
}).filter((r) => r[4]);
log(`std ${JSON.stringify(std)} seoul ${JSON.stringify(seoul)} → ${rows.length}곳`);
if (SAMPLE) { log(JSON.stringify(rows.slice(0, 8), null, 1)); process.exit(0); }
const prev = existsSync(OUT) ? (JSON.parse(await readFile(OUT, 'utf8')).rows?.length ?? 0) : 0;
if (!rows.length || (prev && rows.length < prev * 0.8 && !FORCE)) { log(`✗ 건수 이상 ${prev} → ${rows.length} (덮어쓰지 않음)`); process.exit(1); }
const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
await writeFile(OUT, JSON.stringify({ at: today, rows }));
const report = existsSync(REPORT) ? JSON.parse(await readFile(REPORT, 'utf8')) : {};
report.sports = { at: today, count: rows.length, std, seoul };
await writeFile(REPORT, JSON.stringify(report, null, 1));
log(`✓ sports: ${rows.length}곳 → ${OUT}`);
