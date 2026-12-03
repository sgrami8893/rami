// 체육관·수영장 지도(2026-12-03): 화장실(/geo/toilet.json)과 같은 모양. 운영시간은 자료에 없어 비우고, 조건 칩용 표시(g 체육관 · p 수영장)
// [위도, 경도, 이름, 상세 주소(목록 칸), 핀 글자(체육관|수영장), 구분 키(info), 운영시간(''), 24시간(0), 표시]
import type { APIRoute } from 'astro';
import { SPORT, sportPath } from '../../lib/life-places.ts';
export const GET: APIRoute = () => new Response(JSON.stringify(SPORT.map((p) => [p.lat, p.lng, p.name, `${sportPath(p.sido, p.sg)}#p-${p.id}`, p.kind, 'info', '', 0, p.kind === '수영장' ? 'p' : 'g'])), { headers: { 'Content-Type': 'application/json' } });
