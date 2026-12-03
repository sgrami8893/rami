// 전월세 지도: 시·군·구 하나의 건물별 실거래 이력. 동을 고르거나 아주 가까이 확대할 때 브라우저가 받는다(src/lib/rent-buildings.ts).
// 2026-12-01: 건축물대장 요약은 10번째 칸, 전세 재계약 요약은 11번째 칸.
// 2026-11-30: 매매 실거래가 있으면 건물마다 9번째 칸에 매매 면적들([㎡, 월 순번, 매매가, …])을 붙인다(없으면 0). 파일 수는 그대로.
import type { APIRoute, GetStaticPaths } from 'astro';
import { buildingCollection, buildingFiles } from '../../../lib/rent-buildings.ts';
import { HAS_SALE, saleUnits } from '../../../lib/sale.ts';
import { HAS_PAGES } from '../../../lib/rent.ts';
import { regOf, BLD_REG_UPDATED } from '../../../lib/bld-reg.ts';
import { nearOf } from '../../../lib/bld-near.ts';
import { nightAt, NIGHT_AT } from '../../../lib/bld-night.ts';
export const getStaticPaths: GetStaticPaths = () => (HAS_PAGES ? buildingFiles().map((file) => ({ params: { file } })) : []);
export const GET: APIRoute = ({ params }) => {
  const c = buildingCollection(params.file!);
  if (c && HAS_SALE) for (const r of c.b) r.push(saleUnits(params.file!, r[0] as string, r[1] as string, r[3] as number, c.from) as never);
  // 2026-12-01: 10번째 칸 = 건축물대장 요약(없으면 0). 매매 칸이 없으면 0으로 채워 자리를 맞춘다
  if (c && BLD_REG_UPDATED) { for (const r of c.b) { while (r.length < 9) r.push(0 as never); r.push(regOf(params.file!, r[0] as string, r[1] as string) as never); } (c as { reg?: string }).reg = BLD_REG_UPDATED; }
  // 2026-12-01: 11번째 칸 = 전세 재계약 요약 [건수, 변화율 중위 %, 그대로, 5% 넘게, 내림](없으면 0). 요약 있는 건물이 하나도 없으면 칸을 안 붙인다
  // 2026-12-03: 13번째 칸 = 창밖·밤길 [철길 m, 철길 이름, 철길 점 위도, 경도, 큰 도로 m, 도로 이름, 200m 안 유흥·단란주점](src/lib/bld-night.ts, 없으면 0)
  // 2026-12-03: 12번째 칸 = 건물에서 걸어서 [역 분, 역 이름, 편의점, 빨래방, 헬스장, 소아과](src/lib/bld-near.ts, 좌표 없으면 0)
  if (c) { const { rn, ...rest } = c; rest.b.forEach((r, i) => { while (r.length < 10) r.push(0 as never); r.push((rn[i] ?? 0) as never); r.push(nearOf(r[5] as number | null, r[6] as number | null) as never); r.push(nightAt(r[5] as number | null, r[6] as number | null, params.file!, r[0] as string, r[1] as string) as never); }); if (NIGHT_AT) (rest as { night?: string }).night = NIGHT_AT.barsAt || NIGHT_AT.at; return new Response(JSON.stringify(rest), { headers: { 'Content-Type': 'application/json' } }); }
  return new Response(JSON.stringify(c), { headers: { 'Content-Type': 'application/json' } });
};
