// 약국 지도(2026-12-01): 수도권 약국 전체를 작게. 발급기(/geo/muin.json)와 같은 모양.
// [위도, 경도, 이름, 상세 주소(목록 칸), 핀 글자(~22시), 구분 키(info), 운영시간('평일|토요일|공휴일|일요일', 'HHMM-HHMM' 또는 빈칸), 24시간(0)]
import type { APIRoute } from 'astro';
import { PHARM, pharmPath, pharmTag, pharmHours } from '../../lib/life-places.ts';
export const GET: APIRoute = () => new Response(JSON.stringify(PHARM.map((p) => [p.lat, p.lng, p.name, `${pharmPath(p.sido, p.sg)}#p-${p.id}`, pharmTag(p), 'info', pharmHours(p), 0])), { headers: { 'Content-Type': 'application/json' } });
