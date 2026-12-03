// 지도 핀 데이터 공통(주차장·무인민원발급기). 페이지는 mapOn()이 참일 때만 BaseLayout의 'map' 슬롯을 채운다
// (지도 설정이 없거나 좌표 있는 곳이 없으면 2단으로 나누지 않고 기존 한 줄 화면 그대로).
import { MAP } from '../config.ts';
import { kioskPath, type Kiosk } from './data.ts';
import { hoursLine } from './format.ts';

export interface MapPoint {
  id: string; name: string; lat: number; lng: number; href: string;
  /** 요약 카드 1줄(예: 평일 9~18 · 120면) */ meta?: string;
  /** 이름 위 작은 표시(예: 무료, 24시간) */ badge?: string;
  /** 도로명(없으면 지번) 주소: 카드 표시·주소 복사·네이버 지도 검색에 쓴다 */ addr?: string;
  /** 핀 알약에 쓰는 짧은 사실(예: 무료, 1시간 600원, 24시간). 없으면 이름 첫 글자 대신 '·' */ tag?: string;
  /** 핀 색: free 초록, paid·mixed·info 짙은 회색 */ tone?: 'free' | 'paid' | 'mixed' | 'unknown' | 'info';
}

export const validPoints = <T extends { lat: number | null; lng: number | null }>(ps: T[]) =>
  ps.filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng) && p.lat! > 33 && p.lat! < 39 && p.lng! > 124 && p.lng! < 132);

export const mapOn = (ps: { lat: number | null; lng: number | null }[]) => MAP.enabled && validPoints(ps).length > 0;

const hh = (t: string) => { const [h, m] = t.split(':'); return `${Number(h)}${m && m !== '00' ? `:${m}` : ''}`; };
// '8:30~18:30시'처럼 분 뒤에 '시'가 붙지 않게: 정각이면 '9~18시', 분이 있으면 '8:30~18:30'
const hs = (t: string) => (hh(t).includes(':') ? hh(t) : `${hh(t)}시`);
const hhRange = (r: [string, string]) => (r[1].startsWith('24') ? `${hs(r[0])}~자정` : hh(r[1]).includes(':') ? `${hh(r[0])}~${hh(r[1])}` : `${hh(r[0])}~${hh(r[1])}시`);
/** 무인민원발급기 → 지도 핀 */
export const kioskPoint = (k: Kiosk): MapPoint => ({
  id: k.id, name: k.name, lat: k.lat as number, lng: k.lng as number, href: kioskPath(k),
  badge: k.is24h ? '24시간' : undefined,
  // 핀 글자: 24시간이 아니면 평일 운영시간(예: 9~18시) — '발급기'만 적힌 핀은 정보가 없어 밋밋했다(2026-12-01 사용자)
  tag: k.is24h ? '24시간' : (k.hoursConfidence !== 'unknown' && k.hours.weekday ? hhRange(k.hours.weekday) : '발급기'), tone: 'info',
  meta: [k.hoursConfidence === 'unknown' ? '운영시간 확인 필요' : hoursLine(k.hours), k.locationDetail].filter(Boolean).join(' · '),
  addr: k.roadAddress || undefined,
});
