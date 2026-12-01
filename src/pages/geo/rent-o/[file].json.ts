// 전월세 지도: 시·군·구 하나의 건물 외곽선·단지 경계. 건물 단계(줌 15+)에서 브라우저가 받는다(src/lib/rent-outlines.ts).
import type { APIRoute, GetStaticPaths } from 'astro';
import { outlineCollection, outlineFiles } from '../../../lib/rent-outlines.ts';
import { buildingFiles } from '../../../lib/rent-buildings.ts';
import { HAS_PAGES } from '../../../lib/rent.ts';
export const getStaticPaths: GetStaticPaths = () => {
  if (!HAS_PAGES) return [];
  const has = new Set(buildingFiles());
  return outlineFiles().filter((f) => has.has(f)).map((file) => ({ params: { file } }));
};
export const GET: APIRoute = ({ params }) => new Response(JSON.stringify(outlineCollection(params.file!)), { headers: { 'Content-Type': 'application/json' } });
