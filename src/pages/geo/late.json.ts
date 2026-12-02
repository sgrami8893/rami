// 동네 콕보기 '회사에서 막차' 계산용 밤 늦은 열차 정차 순서(scripts/geo/build-lasttrain.py가 만든 src/data/late.json)
import type { APIRoute } from 'astro';
import g from '../../data/late.json';
export const GET: APIRoute = () => new Response(JSON.stringify(g), { headers: { 'Content-Type': 'application/json' } });
