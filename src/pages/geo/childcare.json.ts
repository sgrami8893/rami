// 어린이집 지도(2026-12-04 개선 11): 체육관(/geo/sports.json)과 같은 모양. 운영시간은 자료에 없어 비우고, 핀 글자는 유형, 조건 칩용 표시(u 국공립 · m 민간 · h 가정 · w 직장)
// [위도, 경도, 이름, 상세 주소(목록 칸), 핀 글자(유형), 구분 키(info), 운영시간(''), 24시간(0), 표시]
import type { APIRoute } from 'astro';
import { DAYCARE, daycarePath, daycareKind, daycareFlag } from '../../lib/life-places.ts';
export const GET: APIRoute = () => new Response(JSON.stringify(DAYCARE.map((p) => [p.lat, p.lng, p.name, `${daycarePath(p.sido, p.sg)}#p-${p.id}`, daycareKind(p.kind), 'info', '', 0, daycareFlag(p.kind)])), { headers: { 'Content-Type': 'application/json' } });
