// 동네 찾기 버스+지하철 출퇴근 어림용 수도권 버스 노선(scripts/geo/build-bus.py가 만든 src/data/bus.json)
import type { APIRoute } from 'astro';
import g from '../../data/bus.json';
export const GET: APIRoute = () => new Response(JSON.stringify(g), { headers: { 'Content-Type': 'application/json' } });
