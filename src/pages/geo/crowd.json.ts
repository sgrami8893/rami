// 동네 콕보기 '출근길 붐빔' 계산용 지하철 혼잡도(scripts/geo/build-crowd.py가 만든 src/data/crowd.json)
import type { APIRoute } from 'astro';
import g from '../../data/crowd.json';
export const GET: APIRoute = () => new Response(JSON.stringify(g), { headers: { 'Content-Type': 'application/json' } });
