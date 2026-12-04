// 공공임대 지도(2026-12-04): 전월세 지도 '공공임대' 칩을 켤 때 한 번 받는다. 모양은 src/lib/pubrent.ts PubFile(need 목록은 뺌)
import type { APIRoute } from 'astro';
import { PUB } from '../../lib/pubrent.ts';
export const GET: APIRoute = () => new Response(JSON.stringify(PUB ? { at: PUB.at, sample: PUB.sample ?? false, h: PUB.h, n: PUB.n, buy: PUB.buy } : { at: '', h: [], n: [], buy: {} }), { headers: { 'Content-Type': 'application/json' } });
