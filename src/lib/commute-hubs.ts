// 출퇴근지 페이지(2026-12-02 사용자 '다 공략해' → 첫 직장으로 수도권 오는 사람 · A안 '지도 + 목록 나란히').
// 큰 직장 지역마다 '대중교통 45분 안 동네'를 빌드 때 한 번 계산해 둔다(동네 찾기와 같은 계산: kok-transit.ts).
// 사실 숫자(출퇴근 어림 분·월세 실거래 가운데값)만. 줄은 출퇴근 짧은 순, 추천·순위·띄우기 없음.
import { fromPlaceTransit, modeLabel, legText, type Bus } from '../scripts/kok-transit.ts';
import type { Subway } from '../scripts/kok-commute.ts';
import { KOK_PAGES, kokPath } from './kok.ts';
import { dongCode, dongCenter } from './move.ts';
import type { RentArea } from './rent.ts';
import subwayJson from '../data/subway.json' with { type: 'json' };
import busJson from '../data/bus.json' with { type: 'json' };

export type Hub = { slug: string; name: string; st: string; line?: string; about: string };
// 역 이름은 subway.json 이름 그대로(뒤 '역' 없이). about은 제목 아래 한 줄(지역 설명, 판단 없음)
export const HUBS: Hub[] = [
  { slug: 'gangnam', name: '강남역', st: '강남', about: '테헤란로 사무실 거리 시작' },
  { slug: 'yeoksam', name: '역삼역', st: '역삼', about: '테헤란로 가운데' },
  { slug: 'samseong', name: '삼성역', st: '삼성', about: '코엑스·테헤란로 끝' },
  { slug: 'yeouido', name: '여의도역', st: '여의도', about: '금융·방송 회사 거리' },
  { slug: 'gwanghwamun', name: '광화문역', st: '광화문', about: '정부·언론 회사 거리' },
  { slug: 'cityhall', name: '시청역', st: '시청', about: '중구 사무실 거리' },
  { slug: 'euljiro', name: '을지로입구역', st: '을지로입구', about: '을지로·명동 사무실 거리' },
  { slug: 'pangyo', name: '판교역', st: '판교', about: '판교 테크노밸리' },
  { slug: 'gasan', name: '가산디지털단지역', st: '가산디지털단지', about: 'G밸리 가산 쪽' },
  { slug: 'guro', name: '구로디지털단지역', st: '구로디지털단지', about: 'G밸리 구로 쪽' },
  { slug: 'magok', name: '마곡나루역', st: '마곡나루', about: '마곡 연구 단지' },
  { slug: 'dmc', name: '디지털미디어시티역', st: '디지털미디어시티', about: '상암 방송·미디어 단지' },
  { slug: 'seongsu', name: '성수역', st: '성수', about: '성수 사무실·공장 거리' },
  { slug: 'jamsil', name: '잠실역', st: '잠실', about: '잠실 사무실·상가' },
  { slug: 'gwacheon', name: '정부과천청사역', st: '정부과천청사', about: '과천 정부청사' },
];

export const MAX_MIN = 45;
const g = subwayJson as unknown as Subway;
const b = busJson as unknown as Bus;

export const hubLL = (h: Hub): [number, number] | null => {
  const s = g.s.find((x) => x[0] === h.st && (!h.line || x[1] === h.line));
  return s ? [s[2], s[3]] : null;
};
/** 동네 찾기 링크: 같은 역을 출퇴근 곳으로 넣은 채 시작(kok-page.ts 역 id 모양 그대로) */
export const hubKokHref = (h: Hub) => { const ll = hubLL(h); return ll ? `/kok/?by=s&to=${encodeURIComponent(`s${h.st}@${ll[0].toFixed(3)}`)}` : '/kok/'; };

type W = { dep: number | null; mon: number; n: number };
const wol = (a: RentArea, t: 'villa' | 'officetel' | 'house'): W | null => {
  const x = a.byType[t]?.wolse;
  return x && x.n >= 5 && x.monthly?.median != null ? { dep: x.deposit?.median ?? null, mon: x.monthly.median, n: x.n } : null;
};
export type HubRow = { code: string; dong: string; sgg: string; href: string; ll: [number, number]; min: number; how: string; route: string; villa: W | null; off: W | null; room: W | null };

const memo = new Map<string, HubRow[]>();
export function hubRows(h: Hub): HubRow[] {
  const hit = memo.get(h.slug); if (hit) return hit;
  const to = hubLL(h); if (!to) return [];
  const f = fromPlaceTransit(g, b, to);
  const out: HubRow[] = [];
  for (const a of KOK_PAGES) {
    const code = dongCode(a.sido, a.sigungu, a.dong!), ll = dongCenter(a.sido, a.sigungu, a.dong!) as [number, number] | null;
    if (!code || !ll) continue;
    const t = f(ll);
    if (t.min == null || t.min > MAX_MIN) continue;
    out.push({ code, dong: a.dong!, sgg: a.sigunguName, href: kokPath(a.sido, a.sigungu, a.dong), ll, min: t.min, how: modeLabel(t.mode), route: t.walk ? '' : legText(t.legs), villa: wol(a, 'villa'), off: wol(a, 'officetel'), room: wol(a, 'house') });
  }
  out.sort((x, y) => x.min - y.min || x.dong.localeCompare(y.dong, 'ko'));
  memo.set(h.slug, out);
  return out;
}
