// 공중화장실 지도(2026-12-01): 좌표가 있는 곳만(PC에서 geo-toilets로 채움). 발급기와 같은 모양 + 9번째 칸 시설 글자(d 기저귀 교환대, a 장애인용 칸 …)
import type { APIRoute } from 'astro';
import { TOILET, toiletPath, toiletTag } from '../../lib/life-places.ts';
export const GET: APIRoute = () => new Response(JSON.stringify(TOILET.filter((t) => t.lat != null).map((t) => [t.lat, t.lng, t.name, `${toiletPath(t.sido, t.sg)}#p-${t.id}`, toiletTag(t.open), 'info', '', t.open === '24시간' ? 1 : 0, t.flags])), { headers: { 'Content-Type': 'application/json' } });
