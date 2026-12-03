// 생활 가게 받기(2026-12-01 사용자 '젊은 1인·신혼부부 세입자 위주'): 편의점·마트·코인빨래방·헬스장·카페·소아과·동물병원(2026-12-03 반려)·도서관(2026-12-03, 공공도서관만).
//   문화체육관광부 전국도서관표준데이터 API(15013109, api.data.go.kr tn_pubr_public_lbrry_api): 전국을 받아 수도권 공공도서관만. 평일 문 닫는 시각을 5번째 칸에.
// 자료(둘 다 공공데이터포털, 키 DATA_GO_KR_KEY = GitHub 비밀값, 2026-12-02 활용신청 승인):
//   소상공인시장진흥공단_상가(상권)정보_API(B553077 sdsc2): 업종 소분류 코드로 시·도마다 받는다. 분기마다 새로 나옴.
//   건강보험심사평가원_병원정보서비스(B551182 hospInfoServicev2): 진료과목 11(소아청소년과), 이름에 '소아'·'어린이'가 든 곳만.
// 결과 src/data/life/shops.json: { at, rows: [[종류, 이름, 위도, 경도], …] }. 좌표는 5자리(약 1m).
//   npm run fetch-shops              # 수도권 전체(20분쯤)
//   npm run fetch-shops -- --probe   # 업종 코드 목록·응답 모양만(저장 안 함)
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { SHOP_KIND, MART, VET_NAME, type ShopKind, type ShopRow } from './lib/shops.ts';

const KEY = process.env.DATA_GO_KR_KEY ?? '';
if (!KEY) throw new Error('DATA_GO_KR_KEY가 없어요');
const BASE = 'https://apis.data.go.kr/B553077/api/open/sdsc2';
const SIDO = [['11', '110000'], ['28', '220000'], ['41', '310000']] as const; // 서울·인천·경기(상가정보 코드, 심평원 코드)
const sleep = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
type Store = Record<string, string | number>;

async function getJson(u: string): Promise<any> {
  for (let i = 0; i < 4; i++) {
    try {
      const r = await fetch(u, { signal: AbortSignal.timeout(90_000) });
      const t = await r.text();
      if (r.ok) return JSON.parse(t);
      console.log(`HTTP ${r.status} ${t.slice(0, 200)}`);
    } catch (e) { console.log(`다시 시도: ${(e as Error).message}`); }
    await sleep(3000 * (i + 1));
  }
  throw new Error(`받지 못했어요: ${u.replace(KEY, '***').replace(encodeURIComponent(KEY), '***')}`);
}
const sdsc = (op: string, q: Record<string, string>) => getJson(`${BASE}/${op}?serviceKey=${encodeURIComponent(KEY)}&type=json&${new URLSearchParams(q)}`);


/** 시·도 하나, 업종 하나(소분류 또는 중분류) 전부 */
async function stores(sido: string, q: Record<string, string>, divId = 'ctprvnCd'): Promise<Store[]> {
  const out: Store[] = [];
  for (let page = 1; ; page++) {
    const j = await sdsc('storeListInDong', { divId, key: sido, numOfRows: '1000', pageNo: String(page), ...q });
    const code = j.header?.resultCode;
    if (code === '03') break; // 자료 없음
    if (code !== '00') throw new Error(`상가정보 오류 ${code} ${j.header?.resultMsg}`);
    const items = (j.body?.items ?? []) as Store[];
    out.push(...items);
    if (items.length < 1000 || out.length >= Number(j.body?.totalCount ?? 0)) break;
    await sleep(120);
  }
  return out;
}

const rows: ShopRow[] = [];
const r5 = (v: unknown) => Math.round(Number(v) * 1e5) / 1e5;
const nm = (s: Store) => `${s.bizesNm ?? ''}${s.brchNm ? ` ${s.brchNm}` : ''}`.trim();
if (process.argv.includes('--probe')) {
  const j = await sdsc('smallUpjongList', {});
  for (const it of j.body?.items ?? []) if (/^G204|^G212|^S209|^R103|^I212|^Q102|^P1/.test(it.indsSclsCd) || VET_NAME.test(it.indsSclsNm ?? '')) console.log(it.indsSclsCd, it.indsSclsNm);
  // 다이소는 어느 업종으로 들어 있나(마포·강남·수원 전체에서 이름으로)
  for (const sg of ['11440', '11680', '41111']) {
    const xs = await stores(sg, {}, 'signguCd');
    const by: Record<string, number> = {};
    for (const s of xs) if (/다이소/.test(nm(s))) { const k = `${s.indsSclsCd} ${s.indsSclsNm}`; by[k] = (by[k] ?? 0) + 1; }
    console.log(sg, xs.length, JSON.stringify(by));
  }
  process.exit(0);
}
const count: Record<string, number> = {};
const add = (k: ShopKind, n: string, lat: unknown, lng: unknown) => {
  const a = r5(lat), b = r5(lng);
  if (!n || !a || !b || a < 36 || a > 39 || b < 125 || b > 128.5) return;
  rows.push([k, n, a, b]); count[k] = (count[k] ?? 0) + 1;
};

// 도서관(2026-12-03): 전국 표준데이터를 1,000줄씩 받아 수도권 '공공도서관'만(작은도서관은 아파트 주민 전용이 많아 뺌)
{
  const SIDO_NM = /^(서울특별시|인천광역시|경기도)/;
  let n = 0, all = 0;
  for (let page = 1; page < 50; page++) {
    const j = await getJson(`https://api.data.go.kr/openapi/tn_pubr_public_lbrry_api?serviceKey=${encodeURIComponent(KEY)}&type=json&numOfRows=1000&pageNo=${page}`);
    const code = String(j.response?.header?.resultCode ?? j.header?.resultCode ?? '');
    if (code === '03') break;
    if (code !== '00') throw new Error(`도서관 오류 ${code}`);
    const body = j.response?.body ?? j.body ?? {};
    const items = (body.items?.item ?? body.items ?? []) as Store[];
    all += items.length;
    for (const it of items) {
      if (!SIDO_NM.test(String(it.ctprvnNm ?? '')) || String(it.lbrrySe ?? '') !== '공공도서관') continue;
      const a = r5(it.latitude), b = r5(it.longitude);
      if (!a || !b || a < 36 || a > 39 || b < 125 || b > 128.5) continue;
      rows.push(['lib', String(it.lbrryNm ?? '').trim(), a, b, String(it.weekdayOperColseHhmm ?? '').trim()]); count.lib = (count.lib ?? 0) + 1; n++;
    }
    if (items.length < 1000 || all >= Number(body.totalCount ?? 0)) break;
    await sleep(200);
  }
  console.log(`도서관: 전국 ${all}줄 → 수도권 공공도서관 ${n}`);
}

// 따릉이 대여소(2026-12-03): 서울 열린데이터광장(SEOUL_KEY) 1,000줄씩. 키가 없거나 실패하면 따릉이만 빼고 나머지는 저장
const SEOUL_KEY = process.env.SEOUL_KEY ?? '';
if (SEOUL_KEY) {
  try {
    let n = 0;
    for (let s0 = 1; s0 < 20000; s0 += 1000) {
      const j = await getJson(`http://openapi.seoul.go.kr:8088/${SEOUL_KEY}/json/tbCycleStationInfo/${s0}/${s0 + 999}/`);
      const o = j.stationInfo ?? {};
      const code = String(o.RESULT?.CODE ?? j.RESULT?.CODE ?? '');
      if (code === 'INFO-200') break;
      if (code !== 'INFO-000') throw new Error(`따릉이 오류 ${code} ${o.RESULT?.MESSAGE ?? j.RESULT?.MESSAGE ?? ''}`);
      const items = (o.row ?? []) as Store[];
      for (const it of items) {
        const keys = Object.keys(it);
        const la = keys.find((x) => /LAT/i.test(x)), lo = keys.find((x) => /LONG|LOT|LNG/i.test(x));
        const name = String(it.RENT_NM ?? '').replace(/^\d+\.\s*/, '').trim();
        const before = count.bike ?? 0;
        add('bike', name, la ? it[la] : null, lo ? it[lo] : null);
        n += (count.bike ?? 0) - before;
      }
      if (items.length < 1000 || s0 + 999 >= Number(o.list_total_count ?? 0)) break;
      await sleep(200);
    }
    console.log(`따릉이 대여소: ${n}`);
  } catch (e) { console.log(`따릉이 받기 실패(따릉이만 빼고 저장): ${(e as Error).message.replace(SEOUL_KEY, 'KEY')}`); }
  // 밤·휴일 아이 진료(2026-12-03): 서울형 소아의료체계(OA-23002, 달빛어린이병원·우리아이 안심병원 등 약 160곳). 이름·좌표·진료 시간
  try {
    const j = await getJson(`http://openapi.seoul.go.kr:8088/${SEOUL_KEY}/json/mgis1708328729039Point/1/1000/`);
    const o = j.mgis1708328729039Point ?? {};
    if (String(o.RESULT?.CODE ?? '') !== 'INFO-000') throw new Error(`오류 ${o.RESULT?.CODE ?? j.RESULT?.CODE ?? ''}`);
    let n = 0;
    for (const it of (o.row ?? []) as Store[]) {
      const a = r5(it.COORD_Y), b = r5(it.COORD_X), name = String(it.CONTS_NAME ?? '').trim();
      if (!name || !a || !b || a < 36 || a > 39 || b < 125 || b > 128.5) continue;
      rows.push(['knight', name, a, b, String(it.VALUE_01 ?? '').replace(/\s+/g, ' ').trim()]); count.knight = (count.knight ?? 0) + 1; n++;
    }
    console.log(`밤·휴일 아이 진료: ${n}`);
  } catch (e) { console.log(`밤·휴일 아이 진료 받기 실패: ${(e as Error).message.replace(SEOUL_KEY, 'KEY')}`); }
} else console.log('SEOUL_KEY 없음 → 따릉이 건너뜀');

// 동물병원 업종 코드(2026-12-03): 소분류 목록에서 이름으로 찾는다
const vetCodes: string[] = ((await sdsc('smallUpjongList', {})).body?.items ?? []).filter((it: Store) => VET_NAME.test(String(it.indsSclsNm ?? ''))).map((it: Store) => String(it.indsSclsCd));
console.log(`동물병원 업종: ${vetCodes.join(', ') || '못 찾음'}`);
for (const [sido] of SIDO) {
  for (const code of vetCodes) {
    const xs = await stores(sido, { indsSclsCd: code });
    for (const s of xs) add('vet', nm(s), s.lat, s.lon);
    console.log(`${sido} ${code} vet: ${xs.length}`);
  }
  // 소분류 하나에 한 종류(편의점·빨래방·헬스장·카페)
  for (const [code, k] of Object.entries(SHOP_KIND)) {
    const xs = await stores(sido, { indsSclsCd: code });
    for (const s of xs) add(k, nm(s), s.lat, s.lon);
    console.log(`${sido} ${code} ${k}: ${xs.length}`);
  }
  // 종합 소매(G204)에서 이름으로: 마트(대형마트·체인 슈퍼·동네 마트). 다이소는 2026-12-03 받기도 그만(상가정보에 수도권 136곳뿐, 채울 공식 자료 없음)
  {
    const xs = await stores(sido, { indsMclsCd: 'G204' });
    let mt = 0;
    for (const s of xs) if (s.indsSclsCd !== 'G20405' && MART.test(nm(s).replace(/\s/g, ''))) { add('mart', nm(s), s.lat, s.lon); mt++; }
    console.log(`${sido} G204: ${xs.length} → 마트 ${mt}`);
  }
}

// 소아과(심평원): 진료과목 11 중 이름에 '소아'·'어린이'
for (const [, sido] of SIDO) {
  let n = 0;
  for (let page = 1; ; page++) {
    const j = await getJson(`https://apis.data.go.kr/B551182/hospInfoServicev2/getHospBasisList?ServiceKey=${encodeURIComponent(KEY)}&_type=json&dgsbjtCd=11&sidoCd=${sido}&numOfRows=1000&pageNo=${page}`);
    const b = j.response?.body; let items = b?.items?.item ?? [];
    if (!Array.isArray(items)) items = [items];
    for (const h of items) if (/소아|어린이/.test(h.yadmNm ?? '')) { add('kids', h.yadmNm, h.YPos, h.XPos); n++; }
    if (items.length < 1000 || page * 1000 >= Number(b?.totalCount ?? 0)) break;
    await sleep(150);
  }
  console.log(`소아과 ${sido}: ${n}`);
}

console.log(`전체 ${rows.length}: ${JSON.stringify(count)}`);
for (const k of ['conv', 'cafe', 'laundry', 'gym', 'mart', 'kids', 'vet', 'lib']) if ((count[k] ?? 0) < 20) throw new Error(`${k}가 너무 적어요(${count[k] ?? 0}). 저장하지 않아요`);
// 서울 자료(따릉이·밤 아이 진료)가 이번에 안 받아졌으면 예전 자료를 그대로 둔다(받은 만큼 저장)
for (const k of ['bike', 'knight'] as ShopKind[]) if (!count[k]) {
  try { const old = JSON.parse(readFileSync('src/data/life/shops.json', 'utf8')).rows as ShopRow[]; const kept = old.filter((r) => r[0] === k); rows.push(...kept); console.log(`${k} 예전 자료 ${kept.length}곳 유지`); } catch { /* 처음 */ }
}
mkdirSync('src/data/life', { recursive: true });
const at = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
writeFileSync('src/data/life/shops.json', JSON.stringify({ at, rows }));
console.log('저장 src/data/life/shops.json');
