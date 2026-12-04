// 지도 위 도구 전환(2026-11-26 사용자 '도구 버튼이 너무 많다', '누르면 바로 지도 전환'): PC는 지도 도구 막대 맨 앞의 [전월세|주차장|발급기] 하나만.
// 지금 보는 지역(시·도, 시·군·구)에 맞는 각 도구 페이지 주소를 고른다. 그 지역 페이지가 없으면 시·도, 그것도 없으면 도구 첫 화면.
import { TOOLS } from '../config.ts';
import { HAS_PAGES, SIDOS as RENT_SIDOS, sigunguOf, rentPath } from './rent.ts';
import { SIDOS as PARKING_SIDOS, regionsOf, parkingPath, lots } from './parking.ts';
import { SIDO_ORDER, regionsIn, regionPath } from './data.ts';
import { PHARM, CLINIC, SPORT, TOILET, DAYCARE, LIFE_SIDOS, regions as lifeRegions, pharmPath, clinicPath, sportPath, toiletPath, daycarePath } from './life-places.ts';
import type { SidoSlug } from '../../scripts/lib/regions.ts';

export type ToolKey = 'rent' | 'parking' | 'muin' | 'pharmacy' | 'clinic' | 'sports' | 'toilet' | 'childcare';
type Table = { root: string; sido: Record<string, string>; sgg: Record<string, string> };
const live = new Set<string>(TOOLS.filter((t) => t.status === 'live').map((t) => t.slug));
export const TOOL_LABEL: Record<ToolKey, string> = { rent: '전월세', parking: '주차장', muin: '발급기', pharmacy: '약국', clinic: '병원', sports: '체육관', toilet: '화장실', childcare: '어린이집' };
/** 생활 지도 한 칸으로 묶는 도구(2026-12-01 사용자 '메뉴 묶을 수 있는 건 묶으면서'): 안에서 칩으로 고른다 */
export const LIFE_TOOLS: ToolKey[] = ['pharmacy', 'clinic', 'sports', 'parking', 'toilet', 'childcare', 'muin']; // 어린이집(2026-12-04 개선 11)은 화장실 뒤 // 약국 먼저(2026-12-03 사용자), 밤·주말 병원은 약국 옆, 체육관·수영장은 병원 옆(2026-12-03)

let memo: Partial<Record<ToolKey, Table>> | null = null;
export function toolTables() {
  if (memo) return memo;
  const t: Partial<Record<ToolKey, Table>> = {};
  if (live.has('rent') && HAS_PAGES) {
    const x: Table = { root: '/', sido: {}, sgg: {} };
    for (const s of RENT_SIDOS) { x.sido[s] = rentPath(s); for (const a of sigunguOf(s)) x.sgg[`${s}__${a.sigungu}`] = rentPath(s, a.sigungu); }
    t.rent = x;
  }
  if (live.has('parking') && lots.length) {
    // 지역을 모르면 수도권 전체(/parking/, 지도 있음). 예전엔 서울로 보내 '누르면 기본이 서울'이었다(2026-12-01 사용자)
    const x: Table = { root: parkingPath(), sido: {}, sgg: {} };
    for (const s of PARKING_SIDOS) { x.sido[s] = parkingPath(s); for (const r of regionsOf(s)) x.sgg[`${s}__${r.sigungu}`] = parkingPath(s, r.sigungu); }
    t.parking = x;
  }
  if (live.has('muin')) {
    const x: Table = { root: regionPath(), sido: {}, sgg: {} };
    for (const s of SIDO_ORDER) { x.sido[s] = regionPath(s); for (const r of regionsIn(s)) x.sgg[`${s}__${r.sigungu}`] = regionPath(s, r.sigungu); }
    t.muin = x;
  }
  for (const [k, list, path] of [['pharmacy', PHARM, pharmPath], ['clinic', CLINIC, clinicPath], ['sports', SPORT, sportPath], ['toilet', TOILET, toiletPath], ['childcare', DAYCARE, daycarePath]] as const) {
    if (!list.length) continue;
    const x: Table = { root: path(), sido: {}, sgg: {} };
    for (const s of LIFE_SIDOS) { const rs = lifeRegions(list as { sido: SidoSlug; sg: string }[], s); if (!rs.length) continue; x.sido[s] = path(s); for (const r of rs) x.sgg[`${s}__${r.sg}`] = path(s, r.sg); }
    t[k] = x;
  }
  return (memo = t);
}
export function toolHref(tool: ToolKey, sido?: string | null, sgg?: string | null) {
  const x = toolTables()[tool];
  if (!x) return null;
  return (sido && sgg && x.sgg[`${sido}__${sgg}`]) || (sido && x.sido[sido]) || x.root;
}
export const toolKeys = () => (['rent', 'parking', 'muin', 'pharmacy', 'toilet'] as ToolKey[]).filter((k) => toolTables()[k]);
