// 밤·주말 병원 지도(2026-12-03): 약국(/geo/pharmacy.json)과 같은 모양.
// [위도, 경도, 이름, 상세 주소(목록 칸), 핀 글자(~22시), 구분 키(info), 운영시간('평일|토요일|공휴일|일요일'), 24시간(0)]
import type { APIRoute } from 'astro';
import { CLINIC, clinicPath, pharmTag, pharmHours } from '../../lib/life-places.ts';
export const GET: APIRoute = () => new Response(JSON.stringify(CLINIC.map((p) => [p.lat, p.lng, p.name, `${clinicPath(p.sido, p.sg)}#p-${p.id}`, pharmTag(p), 'info', pharmHours(p), 0])), { headers: { 'Content-Type': 'application/json' } });
