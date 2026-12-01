// 공중화장실 지도(2026-12-01): 좌표가 있는 곳만(PC에서 geo-toilets로 채움). 발급기와 같은 모양.
import type { APIRoute } from 'astro';
import { TOILET, toiletPath } from '../../lib/life-places.ts';
export const GET: APIRoute = () => new Response(JSON.stringify(TOILET.filter((t) => t.lat != null).map((t) => [t.lat, t.lng, t.name, `${toiletPath(t.sido, t.sg)}#p-${t.id}`, t.open === '24시간' ? '24시간' : '화장실', 'info', '', t.open === '24시간' ? 1 : 0])), { headers: { 'Content-Type': 'application/json' } });
