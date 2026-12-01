// 무인민원발급기 지도(2026-12-01): 좌표 있는 발급기 전체를 작게. 주차장(/geo/parking.json)과 같은 모양.
// [위도, 경도, 이름, 상세 주소, 핀 글자(24시간·발급기), 구분 키(info), 운영시간('평일|토요일|공휴일|일요일', 요일마다 'HHMM-HHMM' 또는 빈칸), 24시간(1|0)]
import type { APIRoute } from 'astro';
import { kiosks, hasCoords } from '../../lib/data.ts';
import { kioskPoint } from '../../lib/map.ts';
type R = [string, string] | null | undefined;
const hm = (r: R) => (r ? r.map((t) => t.replace(':', '')).join('-') : '');
export const GET: APIRoute = () => {
  const rows = kiosks.filter(hasCoords).map((k) => {
    const p = kioskPoint(k), h = (k.hoursConfidence === 'unknown' ? {} : k.hours) as Record<string, R>;
    return [Math.round(p.lat * 1e5) / 1e5, Math.round(p.lng * 1e5) / 1e5, p.name, p.href, p.tag, p.tone, [h.weekday, h.sat, h.holiday, h.sun].map(hm).join('|'), k.is24h ? 1 : 0];
  });
  return new Response(JSON.stringify(rows), { headers: { 'Content-Type': 'application/json' } });
};
