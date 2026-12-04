// 대형폐기물 수수료 받기(2026-12-04 '꼭 필요한 것' ⑥, 사용자 활용신청 2026-12-04).
// 자료: 공공데이터포털 전국대형폐기물수거수수료정보표준데이터(15114146, 연 1회 갱신)
//   https://api.data.go.kr/openapi/tn_pubr_public_lar_was_fee_api?serviceKey=…&type=json&pageNo=1&numOfRows=1000
// 서울·경기·인천만 남기고, 1인·신혼 이사에 흔한 짐 몇 가지(매트리스·침대 틀·책상·의자·옷장·소파·서랍장)로 묶는다.
// 품목 이름·규격이 구마다 제각각이라 규격 글자를 그대로 두고(판정·환산 없음) 묶음마다 최저~최고만 계산한다.
// 결과 src/data/life/waste-fee.json: { at, src, sgg: { '서울특별시 관악구': { base, n, g: { mat: [[규격, 원], …], … } } } }
// 받은 시군구가 너무 적으면 저장하지 않는다(예전 파일 유지).
import { writeFileSync, mkdirSync } from 'node:fs';
const KEY = process.env.DATA_GO_KR_KEY ?? '';
const API = 'https://api.data.go.kr/openapi/tn_pubr_public_lar_was_fee_api';
const sleep = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
const hide = (s: string) => s.replaceAll(KEY, 'KEY').replaceAll(encodeURIComponent(KEY), 'KEY');

async function page(no: number): Promise<{ items: any[]; total: number }> {
  const u = `${API}?${new URLSearchParams({ serviceKey: KEY, type: 'json', pageNo: String(no), numOfRows: '1000' })}`;
  for (let i = 0; i < 4; i++) {
    try {
      const r = await fetch(u, { signal: AbortSignal.timeout(120_000) }); const t = await r.text();
      if (r.ok) {
        let j: any; try { j = JSON.parse(t); } catch { throw new Error(`JSON 아님: ${hide(t.slice(0, 300))}`); }
        const root = j?.response ?? j; const body = root?.body, head = root?.header;
        if (head && head.resultCode && head.resultCode !== '00') throw new Error(`응답 코드 ${head.resultCode} ${head.resultMsg}`);
        const it = body?.items; const items = Array.isArray(it) ? it : Array.isArray(it?.item) ? it.item : it?.item ? [it.item] : [];
        if (!items.length) console.log(`빈 응답 내용: ${hide(t.slice(0, 400))}`);
        return { items, total: Number(body?.totalCount ?? 0) };
      }
      console.log(`HTTP ${r.status} ${hide(t.slice(0, 200))}`);
    } catch (e) { const m = (e as Error).message; if (/응답 코드|JSON 아님/.test(m)) throw e; console.log(`다시 시도: ${m}`); }
    await sleep(3000 * (i + 1));
  }
  throw new Error(`대형폐기물 수수료를 받지 못했어요(쪽 ${no})`);
}

const pick = (o: any, re: RegExp) => Object.keys(o).find((k) => re.test(k));
export const GROUPS: [string, string, (t: string) => boolean][] = [
  ['mat', '매트리스(1인용)', (t) => /매트리스|메트리스/.test(t) && /1인|싱글|일인|SS|슈퍼싱글/i.test(t) && !/유아|신생아|어린이|라꾸|접이/.test(t)],
  ['frame', '침대 틀(1인용)', (t) => /침대/.test(t) && /틀|프레임|받침/.test(t) && /1인|싱글|일인|SS/i.test(t) && !/유아|신생아|2층|벙커|돌|황토|의료/.test(t)],
  ['desk', '책상', (t) => /책상/.test(t) && !/유아|어린이/.test(t)],
  ['chair', '의자', (t) => /의자/.test(t) && !/안마|변기|유아|어린이|미용|이발/.test(t)],
  ['wardrobe', '옷장', (t) => /옷장|장롱/.test(t)],
  ['sofa', '소파', (t) => /소파|쇼파/.test(t) && !/침대/.test(t)],
  ['drawer', '서랍장', (t) => /서랍장/.test(t)],
];
export function groupOf(name: string, spec: string) { const t = `${name} ${spec}`; return GROUPS.find(([, , f]) => f(t))?.[0] ?? null; }

if (import.meta.url === `file://${process.argv[1]}`) {
  if (!KEY) throw new Error('DATA_GO_KR_KEY가 없어요');
  const first = await page(1);
  if (!first.items.length) throw new Error('빈 응답이에요(활용신청 승인 전이면 키가 아직 안 열렸을 수 있어요)');
  const k0 = first.items[0]; console.log('칸 이름', Object.keys(k0).join(','));
  // 칸 이름(2026-12-04 응답): ctpvNm·sggNm·larWasNm·larWasSeNm·larWasSpcfct·paidFreeYn·fee·crtrYmd. 바뀌면 비슷한 이름으로 찾는다
  const kSido = 'ctpvNm' in k0 ? 'ctpvNm' : pick(k0, /ctp|ctprvn|sido/i)!, kSgg = 'sggNm' in k0 ? 'sggNm' : pick(k0, /signgu|sgg/i)!;
  const kName = 'larWasNm' in k0 ? 'larWasNm' : pick(k0, /was.*nm$/i)!, kSpec = 'larWasSpcfct' in k0 ? 'larWasSpcfct' : pick(k0, /spcfct|stndrd|spec/i);
  const kFee = 'fee' in k0 ? 'fee' : pick(k0, /fee|amt/i)!, kFree = 'paidFreeYn' in k0 ? 'paidFreeYn' : pick(k0, /free|yn$/i), kDate = 'crtrYmd' in k0 ? 'crtrYmd' : pick(k0, /ymd|date/i);
  console.log('쓰는 칸', { kSido, kSgg, kName, kSpec, kFee, kFree, kDate });
  const pages = Math.ceil(first.total / 1000); let all = first.items;
  for (let p = 2; p <= pages; p++) { all = all.concat((await page(p)).items); await sleep(300); }
  console.log(`전체 ${all.length}줄(보고 ${first.total})`);
  const sgg: Record<string, { base: string; n: number; g: Record<string, [string, number][]> }> = {};
  for (const r of all) {
    const sido = String(r[kSido] ?? '').trim(); if (!/^(서울|경기|인천)/.test(sido)) continue;
    const key = `${sido} ${String(r[kSgg] ?? '').trim()}`;
    const s = (sgg[key] ??= { base: '', n: 0, g: {} }); s.n++;
    const d = kDate ? String(r[kDate] ?? '') : ''; if (d > s.base) s.base = d;
    const name = String(r[kName] ?? '').trim(), spec = kSpec ? String(r[kSpec] ?? '').trim() : '';
    const fee = Number(String(r[kFee] ?? '').replace(/[^\d]/g, '')); const free = kFree ? /무료/.test(String(r[kFree])) : false;
    const g = groupOf(name, spec); if (!g) continue;
    const label = spec && spec !== name ? spec : name;
    if (!free && !(fee > 0)) continue;
    const arr = (s.g[g] ??= []); if (!arr.some(([l]) => l === label)) arr.push([label, free ? 0 : fee]);
  }
  for (const s of Object.values(sgg)) for (const k of Object.keys(s.g)) s.g[k] = s.g[k].sort((a, b) => a[1] - b[1]).slice(0, 8);
  const n = Object.keys(sgg).length; console.log(`수도권 시군구 ${n}곳`);
  for (const [k, v] of Object.entries(sgg).slice(0, 3)) console.log(k, JSON.stringify(v).slice(0, 400));
  if (n < 30) throw new Error(`수도권 시군구가 ${n}곳뿐이라 저장하지 않아요`);
  mkdirSync('src/data/life', { recursive: true });
  const now = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  writeFileSync('src/data/life/waste-fee.json', JSON.stringify({ at: now, src: '공공데이터포털 전국대형폐기물수거수수료정보표준데이터', sgg }));
  console.log('저장 src/data/life/waste-fee.json');
}
