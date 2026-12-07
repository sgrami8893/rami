// 청약(분양) 공고 받기(2026-12-07 사용자 "청약까지 … 언제든지 볼 수 있게"). '임대·청약' 화면(/apply/)과 첫 화면 한 줄에 쓴다.
// 자료: 한국부동산원 청약홈 분양정보 조회 서비스(공공데이터포털 15098547, 무료·이용허락 제한 없음, 키 DATA_GO_KR_KEY, 개발계정 하루 4만 번)
//   api.odcloud.kr/api/ApplyhomeInfoDetailSvc/v1/
//     getAPTLttotPblancDetail · getAPTLttotPblancMdl                 아파트 분양 공고 · 주택형별 분양가
//     getUrbtyOfctlLttotPblancDetail · getUrbtyOfctlLttotPblancMdl   오피스텔·도시형·민간임대 공고 · 형별 금액
// 서울·경기·인천에서 접수가 아직 안 끝난 공고만 남긴다(끝난 공고·경쟁률·당첨 정보는 받지 않음. 그건 청약홈이 하는 일).
// 좌표: 응답에 없어서 공급 위치 주소로 맞춘다(scripts/lib/apply-geo.ts: 실거래 건물 좌표 → 없으면 법정동 가운데, 동도 못 읽으면 목록에만).
// 결과 src/data/apply.json. 한 번에 호출 10번 안팎.
// 사용: DATA_GO_KR_KEY=… node scripts/fetch-apply.ts   (--probe: 응답 앞부분만 찍기)
import { writeFileSync, existsSync, readFileSync } from 'node:fs';
import { applyGeo } from './lib/apply-geo.ts';
import { pubGeo } from './lib/pubrent-geo.ts';

const KEY = process.env.DATA_GO_KR_KEY ?? '';
if (!KEY) throw new Error('DATA_GO_KR_KEY가 없어요');
const OUT = 'src/data/apply.json';
const BASE = 'https://api.odcloud.kr/api/ApplyhomeInfoDetailSvc/v1';
const PROBE = process.argv.includes('--probe');
const sleep = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
type J = Record<string, unknown>;
const s = (v: unknown) => String(v ?? '').trim();
const n = (v: unknown) => { const x = Number(String(v ?? '').replace(/[,\s]/g, '')); return Number.isFinite(x) ? x : 0; };
const ymd = (v: unknown) => s(v).replace(/\D/g, '').slice(0, 8);
const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
const from = (() => { const d = new Date(Date.now() + 9 * 3600e3); d.setUTCMonth(d.getUTCMonth() - 4); return d.toISOString().slice(0, 10); })();

async function page(op: string, cond: Record<string, string>, p: number): Promise<{ data: J[]; total: number } | null> {
  const q = new URLSearchParams({ page: String(p), perPage: '500', ...Object.fromEntries(Object.entries(cond).map(([k, v]) => [`cond[${k}]`, v])) });
  const u = `${BASE}/${op}?${q}&serviceKey=${encodeURIComponent(KEY)}`;
  for (let i = 0; i < 4; i++) {
    try {
      const r = await fetch(u, { signal: AbortSignal.timeout(60_000) });
      const t = await r.text();
      if (PROBE && p === 1) console.log(`[probe] ${op} ${JSON.stringify(cond)} HTTP ${r.status}\n${t.slice(0, 1800)}\n`);
      if (r.status === 401 || r.status === 403 || /등록되지 않은|SERVICE KEY|인증키/.test(t.slice(0, 300))) throw new Error(`키 승인 전이거나 활용신청이 안 됐어요: HTTP ${r.status} ${t.slice(0, 160)}`);
      if (r.status === 429) throw new Error('하루 호출 한도를 넘었어요. 이번 받기는 건너뛰어요.');
      if (!r.ok) { console.log(`HTTP ${r.status} ${t.slice(0, 200)}`); await sleep(3000 * (i + 1)); continue; }
      const j = JSON.parse(t) as { data?: J[]; matchCount?: number; totalCount?: number };
      return { data: j.data ?? [], total: Number(j.matchCount ?? j.totalCount ?? 0) };
    } catch (e) { if (/키 승인 전|하루 호출 한도/.test((e as Error).message)) throw e; console.log(`다시 시도: ${(e as Error).message}`); await sleep(3000 * (i + 1)); }
  }
  return null;
}
async function all(op: string, cond: Record<string, string>) {
  const out: J[] = [];
  for (let p = 1; p <= (PROBE ? 1 : 20); p++) {
    const r = await page(op, cond, p);
    if (!r) return null;
    out.push(...r.data);
    if (!r.data.length || out.length >= r.total) break;
    await sleep(200);
  }
  return out;
}

const METRO = /^(서울|경기|인천)/;
type Unit = [string, number, number]; // [형 이름, 공급(또는 전용) 면적 ㎡, 금액 만원]
type Ap = { id: string; name: string; kind: string; area: string; addr: string; hh: number; begin: string; end: string; ann: string; mv: string; url: string; units: Unit[] };
const aps = new Map<string, Ap>();
const keep = (a: Ap, areaNm: string) => {
  if (!a.id || !a.name || !(METRO.test(areaNm) || METRO.test(a.addr))) return;
  if (a.end ? a.end < today.replace(/-/g, '') : true) return; // 접수가 끝났거나 날짜가 없는 공고는 뺀다
  aps.set(a.id, a);
};

// ---- 아파트 ----
const apt = await all('getAPTLttotPblancDetail', { 'RCRIT_PBLANC_DE::GTE': from });
if (!apt) throw new Error('아파트 분양 공고를 못 받았어요(예전 파일 유지)');
for (const r of apt) {
  // 접수 기간: 특별공급 시작 ~ 일반공급 끝(없으면 전체 접수 기간)
  const begin = [ymd(r.SPSPLY_RCEPT_BGNDE), ymd(r.RCEPT_BGNDE), ymd(r.GNRL_RNK1_CRSPAREA_RCPTDE)].filter(Boolean).sort()[0] ?? '';
  const end = [ymd(r.RCEPT_ENDDE), ymd(r.GNRL_RNK2_ETC_AREA_RCPTDE), ymd(r.GNRL_RNK2_CRSPAREA_RCPTDE), ymd(r.SPSPLY_RCEPT_ENDDE)].filter(Boolean).sort().at(-1) ?? '';
  const dtl = s(r.HOUSE_DTL_SECD_NM), rent = s(r.RENT_SECD_NM);
  keep({ id: `A${s(r.HOUSE_MANAGE_NO)}`, name: s(r.HOUSE_NM), kind: [dtl || '아파트', /임대/.test(rent) ? rent : ''].filter(Boolean).join(' · '), area: s(r.SUBSCRPT_AREA_CODE_NM), addr: s(r.HSSPLY_ADRES),
    hh: n(r.TOT_SUPLY_HSHLDCO), begin, end, ann: ymd(r.PRZWNER_PRESNATN_DE), mv: s(r.MVN_PREARNGE_YM).replace(/\D/g, '').slice(0, 6), url: s(r.PBLANC_URL), units: [] }, s(r.SUBSCRPT_AREA_CODE_NM));
}
// ---- 오피스텔·도시형·민간임대 ----
const ofc = await all('getUrbtyOfctlLttotPblancDetail', { 'RCRIT_PBLANC_DE::GTE': from });
for (const r of ofc ?? []) {
  keep({ id: `O${s(r.HOUSE_MANAGE_NO)}`, name: s(r.HOUSE_NM), kind: s(r.HOUSE_DTL_SECD_NM) || s(r.HOUSE_SECD_NM) || '오피스텔', area: s(r.SUBSCRPT_AREA_CODE_NM), addr: s(r.HSSPLY_ADRES),
    hh: n(r.TOT_SUPLY_HSHLDCO), begin: ymd(r.SUBSCRPT_RCEPT_BGNDE), end: ymd(r.SUBSCRPT_RCEPT_ENDDE), ann: ymd(r.PRZWNER_PRESNATN_DE), mv: s(r.MVN_PREARNGE_YM).replace(/\D/g, '').slice(0, 6), url: s(r.PBLANC_URL), units: [] }, s(r.SUBSCRPT_AREA_CODE_NM));
}
console.log(`받은 공고: 아파트 ${apt.length}건 · 오피스텔 등 ${ofc?.length ?? '실패'}건 → 수도권 접수 전·접수 중 ${aps.size}건`);
if (PROBE) { for (const op of ['getAPTLttotPblancMdl', 'getUrbtyOfctlLttotPblancMdl']) await page(op, {}, 1); process.exit(0); }

// ---- 형별 금액(남긴 공고만) ----
for (const a of aps.values()) {
  const apt1 = a.id[0] === 'A';
  const rows = await all(apt1 ? 'getAPTLttotPblancMdl' : 'getUrbtyOfctlLttotPblancMdl', { 'HOUSE_MANAGE_NO::EQ': a.id.slice(1) });
  for (const r of rows ?? []) {
    const amt = n(apt1 ? r.LTTOT_TOP_AMOUNT : r.SUPLY_AMOUNT), ar = Math.round(n(apt1 ? r.SUPLY_AR : r.EXCLUSE_AR) * 10) / 10, ty = s(apt1 ? r.HOUSE_TY : r.TP).replace(/^0+/, '');
    if (amt > 0 && ar > 0 && !a.units.some((u) => u[1] === ar && u[2] === amt)) a.units.push([ty, ar, amt]);
  }
  a.units.sort((x, y) => x[1] - y[1] || x[2] - y[2]);
  await sleep(150);
}

// ---- 좌표 ----
const geo = applyGeo(pubGeo().find);
let exact = 0, dong = 0, none = 0;
const sidoOf = (t: string) => (/^서울/.test(t) ? '서울' : /^인천/.test(t) ? '인천' : /^경기/.test(t) ? '경기' : '');
const rows = [...aps.values()].sort((a, b) => a.end.localeCompare(b.end) || a.id.localeCompare(b.id)).map((a) => {
  const g = geo.find(a.addr);
  if (!g) none++; else if (g[2]) exact++; else dong++;
  const sgg = a.addr.replace(/^\S+\s+/, '').match(/^((?:\S+시\s+)?\S+[구군]|\S+시)/)?.[1] ?? '';
  /** [id, 이름, 종류, 시·도, 시·군·구, 공급 위치, 위도, 경도, 자리 정확(1)/동 가운데(0), 세대 수, 접수 시작, 접수 끝, 발표일, 입주 예정 YYYYMM, 공고 링크, 형별 금액] */
  return [a.id, a.name, a.kind, sidoOf(a.addr) || sidoOf(a.area), sgg, a.addr, g?.[0] ?? 0, g?.[1] ?? 0, g?.[2] ?? 0, a.hh, a.begin, a.end, a.ann, a.mv, a.url, a.units];
});
console.log(`좌표: 건물 자리 ${exact}곳 · 동 가운데 ${dong}곳 · 못 찾음 ${none}곳(목록에만)`);
// 한 건도 없을 수는 있다(접수 중 공고가 없는 날). 다만 받은 공고가 0건이면(응답 모양이 바뀜) 예전 파일을 지킨다
if (!apt.length) { console.log('아파트 공고가 0건이라 저장하지 않아요(예전 파일 유지)'); process.exit(existsSync(OUT) ? 0 : 1); }
const next = JSON.stringify({ at: today, a: rows });
if (existsSync(OUT) && JSON.stringify({ ...JSON.parse(readFileSync(OUT, 'utf8')), at: today }) === next) { console.log('바뀐 것이 없어요'); process.exit(0); }
writeFileSync(OUT, next);
console.log(`저장: ${OUT} ${rows.length}건`);
