// 건물 '창밖·밤길'(2026-12-03 사용자 B안): 건물에서 가장 가까운 지상 철길·큰 도로까지 직선 m, 200m 안 영업 중인 유흥·단란주점 수.
// 자료 src/data/life/night.json(night-data.yml 매달). 빌드 때 계산해 건물 이력 파일(/geo/rent-b/) 13번째 칸에 넣는다. 자료가 없으면 0.
import { LineIndex, PointIndex, nightOf, cleanName, type Night, type NightData } from '../../scripts/lib/night.ts';
export type { Night };
const files = import.meta.glob<{ default: NightData }>('../data/life/night.json', { eager: true });
const data = files['../data/life/night.json']?.default ?? null;
/** 자료 기준일(철길·도로 받은 날, 업소 받은 날) */
export const NIGHT_AT = data ? { at: data.at, barsAt: data.barsAt } : null;
let ix: { rail: LineIndex; road: LineIndex; bars: PointIndex | null } | null = null;
export function nightAt(lat: number | null, lng: number | null): Night | 0 {
  if (!data || lat == null || lng == null) return 0;
  ix ??= { rail: new LineIndex(data.rail.map((l) => ({ ...l, n: cleanName(l.n) }))), road: new LineIndex(data.road.map((l) => ({ ...l, n: cleanName(l.n) }))), bars: data.bars.length ? new PointIndex(data.bars) : null };
  return nightOf(ix, lat, lng);
}
