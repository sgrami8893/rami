// '내 주변'(2026-11-26): 좌표 있는 공영주차장 전체를 작게. 브라우저가 내 위치와의 거리를 직접 계산한다(위치는 서버로 보내지 않음).
// [위도, 경도, 이름, 상세 주소, 핀 글자(무료·1시간 600원 등), 요금 구분 키(free|paid|mixed|unknown), 운영시간, 24시간(1|0), 조건 표시(빈칸), 머물 시간별 요금(30분·1시간·2시간·3시간·종일, 없으면 0개)]
// 운영시간: '평일|토요일|공휴일'(일요일은 공휴일과 같음), 요일마다 'HHMM-HHMM' 또는 빈칸(정보 없음). 지도 위 조건 칩(지금 운영시간 내·나올 때까지)이 다른 지역에도 걸리게
import type { APIRoute } from 'astro';
import { lots, toPoint, is24hLot } from '../../lib/parking.ts';
import { lotHours } from '../../../scripts/lib/parking.ts';
const hrs = (l: Parameters<typeof lotHours>[0]) => { const h = lotHours(l); return [h.weekday, h.sat, h.holiday].map((r) => (r ? r.map((t) => t.replace(':', '')).join('-') : '')).join('|'); };
export const GET: APIRoute = () => {
  const rows = lots.filter((l) => l.lat !== null && l.lng !== null).map((l) => { const p = toPoint(l); return [Math.round(p.lat * 1e5) / 1e5, Math.round(p.lng * 1e5) / 1e5, p.name, p.href, p.tag, l.fee.type, hrs(l), is24hLot(l) ? 1 : 0, '', p.fees?.some((v) => v !== null) ? p.fees : 0]; });
  return new Response(JSON.stringify(rows), { headers: { 'Content-Type': 'application/json' } });
};
