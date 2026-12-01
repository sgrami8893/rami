// 동네 콕보기 출퇴근 어림용 수도권 전철 그래프(scripts/geo/build-subway.py가 만든 src/data/subway.json)
import type { APIRoute } from 'astro';
import g from '../../data/subway.json';
export const GET: APIRoute = () => new Response(JSON.stringify(g), { headers: { 'Content-Type': 'application/json' } });
