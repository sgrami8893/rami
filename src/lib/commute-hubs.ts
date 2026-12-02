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

import { HUBS, type Hub } from './commute-hub-list.ts';
export { HUBS, type Hub };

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
