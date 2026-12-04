// 청년 주거 지원 정책 받기(2026-12-04). 온통청년 청년정책 오픈API(키 YOUTH_KEY, 2026-12-04 발급).
//   https://www.youthcenter.go.kr/go/ythip/getPlcy?apiKeyNm=…&pageNum=1&pageSize=100&rtnType=json
// 모든 정책을 쪽마다 받아 '주거' 분류이고 서울(11)·인천(28)·경기(41) 지역 코드가 붙은 것만 남긴다.
// 결과 src/data/youth.json: { at, rows: [[번호, 이름, 중분류, 한 줄, 지원 내용, 주관 기관, 사업 시작일, 끝일, 신청 기간, 링크, 나이 아래, 나이 위, 지역 코드들, 고친 날], …] }
// 판정·추천 없음, 이름·한 줄·링크만. 받은 게 너무 적으면 저장하지 않는다.
import { writeFileSync } from 'node:fs';
const KEY = process.env.YOUTH_KEY ?? '';
if (!KEY) throw new Error('YOUTH_KEY가 없어요');
const mask = (s: string) => s.replaceAll(KEY, 'KEY');
const sleep = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
async function page(n: number): Promise<{ list: any[]; total: number }> {
  const u = `https://www.youthcenter.go.kr/go/ythip/getPlcy?${new URLSearchParams({ apiKeyNm: KEY, pageNum: String(n), pageSize: '100', rtnType: 'json' })}`;
  for (let i = 0; i < 4; i++) {
    try {
      const r = await fetch(u, { signal: AbortSignal.timeout(120_000) }); const t = await r.text();
      if (n === 1) console.log(`첫 응답 HTTP ${r.status}: ${mask(t.slice(0, 1500))}`);
      if (r.ok) {
        const j = JSON.parse(t);
        const res = j.result ?? j;
        const list = res.youthPolicyList ?? res.list ?? [];
        const total = Number(res.pagging?.totCount ?? res.totalCount ?? 0);
        return { list: Array.isArray(list) ? list : [], total };
      }
    } catch (e) { console.log(`다시 시도: ${(e as Error).message}`); }
    await sleep(3000 * (i + 1));
  }
  throw new Error(`온통청년을 받지 못했어요 ${n}쪽`);
}
const first = await page(1);
const all = [...first.list];
if (first.list[0]) console.log('칸 이름', Object.keys(first.list[0]).join(','));
const pages = Math.ceil(first.total / 100);
console.log(`모두 ${first.total}개, ${pages}쪽`);
for (let n = 2; n <= Math.min(pages, 200); n++) { const p = await page(n); all.push(...p.list); await sleep(150); }
const cls = new Map<string, number>(); for (const p of all) { const k = `${p.lclsfNm}>${p.mclsfNm}`; cls.set(k, (cls.get(k) ?? 0) + 1); }
console.log('분류', [...cls].sort((a, b) => b[1] - a[1]).slice(0, 40).map(([k, v]) => `${k} ${v}`).join(' · '));
const s = (v: unknown) => String(v ?? '').trim();
const metro = (z: string) => z.split(',').map((x) => x.trim()).filter((x) => /^(11|28|41)\d{3}$/.test(x));
// 누가 하는 정책인지: 서울·인천·경기(와 그 시군구·공사)만 남긴다. 나라 정책(부·위원회 등)은 어디서나 같아서 동 화면에선 링크 한 줄로 대신하고,
// 다른 지역 정책이 전국 코드로 잘못 붙은 것(대구·경북 등)은 뺀다
const inst = (p: any) => [s(p.sprvsnInstCdNm), s(p.operInstCdNm), s(p.rgtrHghrkInstCdNm), s(p.rgtrInstCdNm)].join(' ');
const LOCAL = /(서울특별시|인천광역시|경기도|경기주택도시공사|인천도시공사|서울주택도시공사|SH공사)/;
const OTHER = /(부산|대구|광주|대전|울산|세종|강원|충청|충북|충남|전라|전북|전남|경상|경북|경남|제주)/;
const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10).replace(/-/g, '');
const ymdEnd = (v: string) => { const m = v.match(/(\d{8})\s*$/); return m ? m[1] : ''; };
const seenName = new Map<string, string[]>();
const rows: string[][] = [];
let other = 0, nation = 0, old = 0;
for (const p of all) {
  if (!/주거/.test(s(p.lclsfNm))) continue;
  const z = metro(s(p.zipCd)); if (!z.length) continue;
  const who = inst(p);
  if (!LOCAL.test(who)) { if (OTHER.test(who)) other++; else nation++; continue; }
  if (OTHER.test(s(p.sprvsnInstCdNm))) { other++; continue; }
  const end = s(p.bizPrdEndYmd) || ymdEnd(s(p.aplyYmd));
  if (end && end < today) { old++; continue; }
  // 같은 이름(연도만 다른 것 포함)은 고친 날이 늦은 것 하나
  const key = s(p.plcyNm).replace(/^\(?\d{4}년?\)?\s*/, '').replace(/\s+/g, '') + '|' + z.join(',');
  const row = [s(p.plcyNo), s(p.plcyNm).replace(/\s+/g, ' '), s(p.mclsfNm), s(p.plcyExplnCn).slice(0, 160), s(p.plcySprtCn).slice(0, 300), s(p.sprvsnInstCdNm), s(p.bizPrdBgngYmd), s(p.bizPrdEndYmd), s(p.aplyYmd), s(p.aplyUrlAddr) || s(p.refUrlAddr1), s(p.sprtTrgtMinAge), s(p.sprtTrgtMaxAge), z.join(','), s(p.lastMdfcnDt).slice(0, 10)];
  const prev = seenName.get(key);
  if (prev && prev[13] >= row[13]) continue;
  if (prev) rows.splice(rows.indexOf(prev), 1);
  seenName.set(key, row); rows.push(row);
}
console.log(`남김 ${rows.length}개 · 나라 정책 ${nation}개 · 다른 지역 ${other}개 · 끝난 것 ${old}개 뺌`);
const sg = new Map<string, number>(); for (const r of rows) for (const z of r[12].split(',')) sg.set(z, (sg.get(z) ?? 0) + 1);
console.log('시군구별', [...sg].sort().map(([k, v]) => `${k}:${v}`).join(' '));
for (const r of rows) console.log(`- ${r[1]} | ${r[2]} | ${r[5]} | ${r[6]}~${r[7]} | 신청 ${r[8]} | ${r[12].split(',').length}곳 | ${r[10]}-${r[11]}`);
if (rows.length < 15) throw new Error(`너무 적어요(${rows.length}). 저장하지 않아요`);
const now = new Date(Date.now() + 9 * 3600e3);
writeFileSync('src/data/youth.json', JSON.stringify({ at: now.toISOString().slice(0, 10), rows }));
// 시험: 링크가 없는 정책에 쓰는 온통청년 상세 주소가 열리는지(병합 전 지움)
for (const r of rows.filter((x) => !x[9]).slice(0, 2)) {
  const u = `https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/${r[0]}`;
  try { const x = await fetch(u, { redirect: 'manual' }); const t = await x.text(); console.log(`상세 주소 ${x.status} ${x.headers.get('location') ?? ''} ${(t.match(/<title>[^<]*/) ?? [''])[0]} 이름 있음=${t.includes(r[1].slice(0, 8))}`); } catch (e) { console.log(`상세 주소 실패 ${(e as Error).message}`); }
}

