// 청년 주거 지원 정책 받기(2026-12-04). 온통청년 청년정책 오픈API(키 YOUTH_KEY, 2026-12-04 발급).
//   https://www.youthcenter.go.kr/go/ythip/getPlcy?apiKeyNm=…&pageNum=1&pageSize=100&rtnType=json
// 모든 정책을 쪽마다 받아 '주거' 분류이고 서울(11)·인천(28)·경기(41) 지역 코드가 붙은 것만 남긴다.
// 결과 src/data/youth.json: { at, rows: [[번호, 이름, 중분류, 한 줄, 지원 내용, 주관 기관, 시작일, 끝일, 신청 기간, 링크, 나이 아래, 나이 위, 지역 코드들], …] }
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
const rows = all.filter((p) => /주거/.test(s(p.lclsfNm))).flatMap((p) => {
  const z = metro(s(p.zipCd)); if (!z.length) return [];
  return [[s(p.plcyNo), s(p.plcyNm), s(p.mclsfNm), s(p.plcyExplnCn).slice(0, 200), s(p.plcySprtCn).slice(0, 400), s(p.sprvsnInstCdNm), s(p.bizPrdBgngYmd), s(p.bizPrdEndYmd), s(p.aplyYmd), s(p.aplyUrlAddr) || s(p.refUrlAddr1), s(p.sprtTrgtMinAge), s(p.sprtTrgtMaxAge), z.join(',')]];
});
const sg = new Map<string, number>(); for (const r of rows) for (const z of r[12].split(',')) sg.set(z, (sg.get(z) ?? 0) + 1);
console.log(`주거·수도권 ${rows.length}개, 걸린 시군구 ${sg.size}곳`);
console.log('시군구별', [...sg].sort().map(([k, v]) => `${k}:${v}`).join(' '));
for (const r of rows.slice(0, 15)) console.log(`- ${r[1]} | ${r[2]} | ${r[5]} | ${r[6]}~${r[7]} | 신청 ${r[8]} | ${r[12].split(',').length}곳`);
if (rows.length < 20) throw new Error(`너무 적어요(${rows.length}). 저장하지 않아요`);
const now = new Date(Date.now() + 9 * 3600e3);
writeFileSync('src/data/youth.json', JSON.stringify({ at: now.toISOString().slice(0, 10), rows }));
