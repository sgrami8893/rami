// '내 집값, 이 동에서 어디쯤?'(2026-12-07): 시·군·구 하나의 동·집 종류·넓이 띠마다 최근 12개월 계약 금액 줄(src/lib/rank.ts).
// 내 값을 넣은 사람의 브라우저만 받는다. 넣은 값은 어디로도 보내지 않는다.
import type { APIRoute, GetStaticPaths } from 'astro';
import { buildingFiles } from '../../../lib/rent-buildings.ts';
import { HAS_PAGES } from '../../../lib/rent.ts';
import { rankFile } from '../../../lib/rank.ts';
export const getStaticPaths: GetStaticPaths = () => (HAS_PAGES ? buildingFiles().map((file) => ({ params: { file } })) : []);
export const GET: APIRoute = ({ params }) => new Response(JSON.stringify(rankFile(params.file!)), { headers: { 'Content-Type': 'application/json' } });
