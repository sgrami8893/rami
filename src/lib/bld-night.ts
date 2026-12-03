// 건물 '창밖·밤길'(2026-12-03 사용자 B안): 건물에서 가장 가까운 지상 철길·큰 도로까지 직선 m, 200m 안 영업 중인 유흥·단란주점 수.
// 자료 src/data/life/night.json(night-data.yml 매달). 빌드 때 계산해 건물 이력 파일(/geo/rent-b/) 13번째 칸에 넣는다. 자료가 없으면 0.
import { outlineCollection } from './rent-outlines.ts';
import { LineIndex, PointIndex, nightOf, cleanName, type Night, type NightData } from '../../scripts/lib/night.ts';
export type { Night };
const files = import.meta.glob<{ default: NightData }>('../data/life/night.json', { eager: true });
const data = files['../data/life/night.json']?.default ?? null;
/** 자료 기준일(철길·도로 받은 날, 업소 받은 날) */
export const NIGHT_AT = data ? { at: data.at, barsAt: data.barsAt } : null;
let ix: { rail: LineIndex; road: LineIndex; bars: PointIndex | null } | null = null;
/** 외곽선 칸([경도0, 위도0, d경도, d위도, …] 1e-6도 정수) → [[위도, 경도], …] */
const ringLL = (r: number[]) => { const out: [number, number][] = []; let x = 0, y = 0; for (let i = 0; i + 1 < r.length; i += 2) { x += r[i]; y += r[i + 1]; out.push([y / 1e6, x / 1e6]); } return out; };
/** file = '{sido}__{slug}', 건물(단지) 외곽선이 있으면 거리·업소 수를 외곽선에서 잰다 */
export function nightAt(lat: number | null, lng: number | null, file?: string, dong?: string, jibun?: string): Night | 0 {
  if (!data || lat == null || lng == null) return 0;
  ix ??= { rail: new LineIndex(data.rail.map((l) => ({ ...l, n: cleanName(l.n) }))), road: new LineIndex(data.road.map((l) => ({ ...l, n: cleanName(l.n) }))), bars: data.bars.length ? new PointIndex(data.bars) : null };
  const oc = file ? outlineCollection(file) : null, k = `${dong}|${jibun}`;
  // 아파트는 단지 경계, 아니면 건물 외곽선(단지가 커서 가운데 점 하나로는 안 맞는다, 2026-12-03 사용자)
  const rings = oc ? (oc.og[k] && oc.g[oc.og[k]]?.o?.length ? oc.g[oc.og[k]].o : oc.o[k]) : undefined;
  return nightOf(ix, lat, lng, rings?.map(ringLL));
}
