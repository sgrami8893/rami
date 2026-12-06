// 공공임대 지도 자료 받기(2026-12-04 사용자 '공공임대지도'). 전월세 지도 집 종류 칩 '공공임대'에 쓴다.
// 자료(둘 다 국토교통부 마이홈포털, 공공데이터포털 무료·이용허락 제한 없음, 키 DATA_GO_KR_KEY):
//   - 공공임대주택 단지정보 15110581  apis.data.go.kr/1613000/HWSPR04/rentalHouseGwList (brtcCode·signguCode 필수)
//     LH·SH·GH·인천도시공사·지방 도시공사 단지가 다 들어 있다. 한 줄 = 단지 × 공급 유형 × 형(넓이). 기본 보증금·월세가 있다.
//   - 공공주택 모집공고 15108420      apis.data.go.kr/1613000/HWSPR02/rsdtRcritNtcList (임대 공고)
// 매입임대(빌라를 한 채씩 사서 빌려줌)·공공기숙사는 집을 골라 들어가는 게 아니라 공고로 배정돼서 지도에 찍지 않고 시·군·구별 개수만 남긴다.
// 좌표: 응답에 좌표 칸이 있으면 그것, 없으면 src/data/pubrent-geo.json(PC에서 npm run geo-pubrent가 주소로 채움).
// 결과 src/data/pubrent.json. 받은 단지가 너무 적으면 저장하지 않는다(예전 파일 유지).
// 사용: DATA_GO_KR_KEY=… node scripts/fetch-pubrent.ts   (--probe: 마포구 한 곳 응답 앞부분만 찍기)
import { writeFileSync, readFileSync, existsSync, mkdirSync } from 'node:fs';
import { LAWD, PROBE_RANGES } from './lib/rent-lawd.ts';
import { pubGeo } from './lib/pubrent-geo.ts';

const KEY = process.env.DATA_GO_KR_KEY ?? '';
if (!KEY) throw new Error('DATA_GO_KR_KEY가 없어요');
const OUT = 'src/data/pubrent.json', GEO = 'src/data/pubrent-geo.json', MISS = 'scripts/fixtures/out/pubrent-miss.json';
const BASE = 'https://apis.data.go.kr/1613000';
const sleep = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
const PROBE = process.argv.includes('--probe');

type J = Record<string, unknown>;
async function get(path: string, q: Record<string, string>): Promise<{ items: J[]; total: number } | null> {
  const u = `${BASE}/${path}?serviceKey=${encodeURIComponent(KEY)}&${new URLSearchParams(q)}`;
  for (let i = 0; i < 4; i++) {
    try {
      const r = await fetch(u, { signal: AbortSignal.timeout(60_000) });
      const t = await r.text();
      if (PROBE) console.log(`[probe] ${path} ${JSON.stringify(q)} HTTP ${r.status}\n${t.slice(0, 2500)}\n`);
      // 키가 아직 승인 전·등록 안 됨이면 기다려도 안 풀리니 바로 멈춘다(예전 파일 유지)
      if (r.status === 401 || r.status === 403 || /SERVICE_KEY|SERVICE KEY|Unauthorized|등록되지 않은/i.test(t.slice(0, 400))) throw new Error(`키 승인 전이거나 활용신청이 안 됐어요: HTTP ${r.status} ${t.slice(0, 160)}`);
      if (r.status === 429 || /LIMITED_NUMBER_OF_SERVICE_REQUESTS/.test(t.slice(0, 400))) throw new Error('하루 호출 한도를 넘었어요(자정에 풀려요). 이번 받기는 건너뛰어요.');
      if (!r.ok) { console.log(`HTTP ${r.status} ${t.slice(0, 200)}`); await sleep(3000 * (i + 1)); continue; }
      let j: J;
      try { j = JSON.parse(t) as J; } catch { console.log(`JSON 아님: ${t.slice(0, 200)}`); await sleep(3000 * (i + 1)); continue; }
      // 모양이 { response: { header, body } } 이거나 { header, body } 둘 다 받는다
      const root = (j.response ?? j) as J, body = (root.body ?? {}) as J, header = (root.header ?? {}) as J;
      const code = String(header.resultCode ?? '00');
      if (code !== '00' && code !== '0' && code !== '03') { console.log(`결과코드 ${code} ${String(header.resultMsg ?? '')}`); return null; }
      let it = (body.items as J | J[] | undefined) ?? (body.item as J | J[] | undefined) ?? [];
      if (!Array.isArray(it)) it = ((it as J).item as J | J[] | undefined) ?? it;
      const items = (Array.isArray(it) ? it : it && Object.keys(it).length ? [it] : []) as J[];
      return { items, total: Number(body.totalCount ?? items.length) || 0 };
    } catch (e) { if (/키 승인 전|하루 호출 한도/.test((e as Error).message)) throw e; console.log(`다시 시도: ${(e as Error).message}`); await sleep(3000 * (i + 1)); }
  }
  return null;
}
const s = (v: unknown) => String(v ?? '').trim();
const n = (v: unknown) => { const x = Number(String(v ?? '').replace(/,/g, '')); return Number.isFinite(x) ? x : 0; };
/** 응답에 좌표 칸이 있으면(이름이 문서와 달라도) 찾는다 */
const xyOf = (r: J): [number, number] | null => {
  const lat = n(r.y ?? r.lat ?? r.la ?? r.latitude ?? r.ycrd), lng = n(r.x ?? r.lng ?? r.lo ?? r.longitude ?? r.xcrd);
  return lat > 33 && lat < 39 && lng > 124 && lng < 132 ? [+lat.toFixed(6), +lng.toFixed(6)] : null;
};

// ---- 단지정보: 시·군·구마다 ----
const codes = new Set(LAWD.map((l) => l.code));
for (const r of PROBE_RANGES) for (let c = r.from; c <= r.to; c++) codes.add(String(c));
for (const c of ['28110', '28140', '28260', '41190', '41590']) codes.add(c); // 개편 전 코드도(마이홈이 옛 코드를 쓸 수 있어서)
const list = PROBE ? ['11440'] : [...codes].sort();
type Unit = { area: number; dep: number; rent: number };
type House = { id: string; name: string; type: string; inst: string; hh: number; addr: string; pnu: string; year: string; xy: [number, number] | null; units: Unit[]; code5: string };
const houses = new Map<string, House>();
const buy: Record<string, number> = {};
const buySeen = new Set<string>();
const perCode: Record<string, number> = {};
let calls = 0;
for (const c of list) {
  let seen = 0;
  for (let p = 1; p < 30; p++) {
    const res = await get('HWSPR04/rentalHouseGwList', { brtcCode: c.slice(0, 2), signguCode: c.slice(2), numOfRows: '1000', pageNo: String(p) });
    calls++;
    if (!res) break;
    for (const r of res.items) {
      const id = s(r.hsmpSn), type = s(r.suplyTyNm), name = s(r.hsmpNm);
      if (!id) continue;
      if (/매입|기숙사/.test(type)) { if (!buySeen.has(id)) { buySeen.add(id); buy[c] = (buy[c] ?? 0) + 1; } continue; }
      const k = `${id}|${type}`;
      let h = houses.get(k);
      if (!h) {
        h = { id, name, type, inst: s(r.insttNm), hh: 0, addr: s(r.rnAdres), pnu: s(r.pnu), year: s(r.competDe).slice(0, 4), xy: xyOf(r), units: [], code5: c };
        houses.set(k, h);
      }
      h.hh = Math.max(h.hh, n(r.hshldCo)); // 단지 세대 수(줄마다 같은 값)
      const area = Math.round(n(r.suplyPrvuseAr) * 10) / 10, dep = Math.round(n(r.bassRentGtn) / 10000), rent = Math.round(n(r.bassMtRntchrg) / 1000) / 10;
      if (area > 0 && (dep > 0 || rent > 0) && !h.units.some((u) => u.area === area && u.dep === dep && u.rent === rent)) h.units.push({ area, dep, rent });
    }
    seen += res.items.length;
    if (!res.items.length || seen >= res.total) break;
    await sleep(200);
  }
  if (seen) perCode[c] = seen;
  await sleep(150);
}
console.log(`단지정보 ${calls}번 호출, 코드별 줄 수: ${JSON.stringify(perCode)}`);

// ---- 모집공고: 시·도마다, 최근 3달 공고 ----
const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10).replace(/-/g, '');
const ym = (d: Date) => `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
const from = new Date(); from.setUTCMonth(from.getUTCMonth() - 3);
type Notice = { id: string; name: string; inst: string; type: string; begin: string; end: string; url: string; sido: string; sgg: string; pnu: string; hsmp: string };
const notices = new Map<string, Notice>();
for (const b of PROBE ? ['11'] : ['11', '28', '41']) {
  let seen = 0;
  for (let p = 1; p < 20; p++) {
    const res = await get('HWSPR02/rsdtRcritNtcList', { brtcCode: b, numOfRows: '500', pageNo: String(p), yearMtBegin: ym(from), yearMtEnd: ym(new Date()) });
    if (!res) break;
    for (const r of res.items) {
      const id = s(r.pblancId), begin = s(r.beginDe).replace(/\D/g, ''), end = s(r.endDe).replace(/\D/g, '');
      if (!id) continue;
      // 접수가 끝난 공고는 뺀다(날짜가 없으면 상태 글자로)
      const st = s(r.sttusNm);
      if (end ? end < today : /완료|마감|종료/.test(st)) continue;
      const prev = notices.get(id);
      const pnu = [prev?.pnu, s(r.pnu)].filter(Boolean).join(','), hsmp = [prev?.hsmp, s(r.hsmpNm)].filter(Boolean).join(',');
      notices.set(id, { id, name: s(r.pblancNm), inst: s(r.suplyInsttNm), type: s(r.suplyTyNm), begin, end, url: s(r.pcUrl) || s(r.url), sido: s(r.brtcNm), sgg: s(r.signguNm), pnu, hsmp });
    }
    seen += res.items.length;
    if (!res.items.length || seen >= res.total) break;
    await sleep(200);
  }
}
console.log(`접수 중·접수 예정 공고 ${notices.size}건`);
if (PROBE) process.exit(0);

// ---- 좌표 ----
const geo: Record<string, [number, number]> = existsSync(GEO) ? JSON.parse(readFileSync(GEO, 'utf8')) : {};
const old: { h?: unknown[][] } = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : {};
const oldXY = new Map<string, [number, number]>((old.h ?? []).map((r) => [String(r[0]), [Number(r[5]), Number(r[6])] as [number, number]]));
const miss: { name: string; addr: string }[] = [];
const pg = pubGeo();
let byPnu = 0;
// 공고 ↔ 단지: 같은 PNU 또는 같은 단지 이름(빈 이름끼리 맞지 않게). 매입임대 공고는 단지가 아니라 빌라 여러 채라 잇지 않음(2026-12-05: 이름 없는 SH 단지에 매입임대 공고가 붙던 것)
const noticeOf = (h: House) => [...notices.values()].find((x) => !/매입/.test(x.type) && ((h.pnu && x.pnu.split(',').includes(h.pnu)) || (!!h.name && x.hsmp.split(',').filter(Boolean).includes(h.name))))?.id ?? '';
// 이름 없는 단지는 도로명주소(시·도·시군구 뺀)로 부른다
const nameOf = (h: House) => h.name || h.addr.replace(/^\S+\s+\S+(\s\S+구)?\s+/, '') || h.type;
const rows: (string | number | number[][])[][] = [];
for (const h of [...houses.values()].sort((a, b) => a.id.localeCompare(b.id) || a.type.localeCompare(b.type))) {
  let xy: [number, number] | null = h.xy ?? geo[h.addr] ?? oldXY.get(`${h.id}|${h.type}`) ?? null;
  if (!xy) { xy = pg.find(h.pnu); if (xy) byPnu++; }
  if (!xy) { miss.push({ name: h.name, addr: h.addr }); continue; }
  const units = h.units.sort((a, b) => a.area - b.area).slice(0, 8).map((u) => [u.area, u.dep, u.rent]);
  // [id|유형, 단지 이름, 공급 유형, 공급 기관, 세대 수, 위도, 경도, 도로명주소, 준공 해, [[전용㎡, 보증금 만원, 월세 만원]], 공고 id]
  rows.push([`${h.id}|${h.type}`, nameOf(h), h.type, h.inst, h.hh, xy[0], xy[1], h.addr, h.year, units, noticeOf(h)]);
}
console.log(`실거래 건물 좌표(지번 ${pg.size.toLocaleString('ko-KR')}곳)로 PNU 맞춘 단지 ${byPnu}곳`);
console.log(`단지 ${houses.size}곳(유형별) 중 좌표 있음 ${rows.length}곳, 좌표 없음 ${miss.length}곳, 매입임대·기숙사 ${buySeen.size}곳`);
mkdirSync('scripts/fixtures/out', { recursive: true });
writeFileSync(MISS, JSON.stringify(miss, null, 1) + '\n');
if (houses.size < 300) throw new Error(`단지가 너무 적어요(${houses.size}). 저장하지 않아요`);
const n2 = [...notices.values()].map((x) => [x.id, x.name, x.inst, x.type, x.begin, x.end, x.url, x.sido, x.sgg]);
// need: 좌표를 못 찾은 주소(PC에서 npm run geo-pubrent가 이 목록을 읽어 pubrent-geo.json을 채운다)
writeFileSync(OUT, JSON.stringify({ at: today.replace(/(\d{4})(\d{2})(\d{2})/, '$1-$2-$3'), h: rows, n: n2, buy, need: [...new Set(miss.map((m) => m.addr).filter(Boolean))] }));
console.log(`저장 ${OUT}`);
