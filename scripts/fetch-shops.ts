// 생활 가게 받기(2026-12-01 사용자 '젊은 1인·신혼부부 세입자 위주'): 편의점·다이소·마트·코인빨래방·헬스장·카페·어린이집·소아과.
// 자료: 소상공인시장진흥공단 상가(상권)정보 API(공공데이터포털, B553077 sdsc2). 키 DATA_GO_KR_KEY(GitHub 비밀값).
//   npm run fetch-shops -- --probe   # 업종 코드 목록에서 찾을 이름과 응답 모양만 보여 준다(저장 안 함)
import { writeFileSync } from 'node:fs';

const KEY = process.env.DATA_GO_KR_KEY ?? '';
const BASE = 'https://apis.data.go.kr/B553077/api/open/sdsc2';
const WANT = /편의점|슈퍼|마트|생활용품|잡화|균일가|세탁|빨래|헬스|체력|피트니스|카페|커피|어린이집|유치원|소아|의원|약국/;

async function call(op: string, q: Record<string, string>) {
  const u = `${BASE}/${op}?serviceKey=${encodeURIComponent(KEY)}&type=json&${new URLSearchParams(q)}`;
  const r = await fetch(u, { signal: AbortSignal.timeout(60_000) });
  const t = await r.text();
  try { return { status: r.status, j: JSON.parse(t) as { header?: { resultCode?: string; resultMsg?: string }; body?: { items?: Record<string, string>[]; totalCount?: number } } }; }
  catch { return { status: r.status, j: null, t: t.slice(0, 400) }; }
}

if (process.argv.includes('--probe')) {
  if (!KEY) throw new Error('DATA_GO_KR_KEY가 없어요');
  for (const op of ['largeUpjongList', 'middleUpjongList', 'smallUpjongList']) {
    const r = await call(op, {});
    console.log(`\n## ${op} → HTTP ${r.status} ${r.j?.header?.resultCode ?? ''} ${r.j?.header?.resultMsg ?? ''} ${'t' in r ? r.t : ''}`);
    const items = r.j?.body?.items ?? [];
    console.log(`전체 ${items.length}개`);
    if (op === 'largeUpjongList') for (const it of items) console.log(JSON.stringify(it));
    else for (const it of items) if (WANT.test(JSON.stringify(it))) console.log(JSON.stringify(it));
  }
  const r = await call('storeListInDong', { divId: 'adongCd', key: '11440690', numOfRows: '3', pageNo: '1' });
  console.log(`\n## storeListInDong(망원1동) → HTTP ${r.status} ${r.j?.header?.resultCode ?? ''} ${r.j?.header?.resultMsg ?? ''} 전체 ${r.j?.body?.totalCount ?? '?'}`);
  for (const it of r.j?.body?.items ?? []) console.log(JSON.stringify(it));
  // 소아과: 건강보험심사평가원 병원정보서비스(진료과목 11 = 소아청소년과), 서울
  const h = await fetch(`https://apis.data.go.kr/B551182/hospInfoServicev2/getHospBasisList?ServiceKey=${encodeURIComponent(KEY)}&_type=json&dgsbjtCd=11&sidoCd=110000&numOfRows=3&pageNo=1`, { signal: AbortSignal.timeout(60_000) });
  console.log(`\n## 병원정보(소아청소년과, 서울) → HTTP ${h.status}`);
  console.log((await h.text()).slice(0, 1500));
  process.exit(0);
}
writeFileSync('/dev/null', '');
console.log('아직 --probe만 있어요');
