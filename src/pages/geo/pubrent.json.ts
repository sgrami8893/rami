// 공공임대 접수 중(2026-12-05): 집값 판 '공공임대' 줄을 누를 때 한 번 받는다. 접수 중 공고가 걸린 단지만(나머지 단지·need는 뺌)
import type { APIRoute } from 'astro';
import { PUB } from '../../lib/pubrent.ts';
export const GET: APIRoute = () => new Response(JSON.stringify(PUB ? { at: PUB.at, sample: PUB.sample ?? false, h: PUB.h.filter((r) => r[10]), n: PUB.n, buy: PUB.buy } : { at: '', h: [], n: [], buy: {} }), { headers: { 'Content-Type': 'application/json' } });
