// 걸어서 10분 원을 다른 자리로 옮길 때만 받는다(2026-12-03): 밤·휴일 병원, 마트, 공원(경계). 약국은 /geo/pharmacy.json.
import type { APIRoute } from 'astro';
import { nearLifeAll } from '../../lib/near-life.ts';
export const GET: APIRoute = () => new Response(JSON.stringify(nearLifeAll()), { headers: { 'Content-Type': 'application/json' } });
