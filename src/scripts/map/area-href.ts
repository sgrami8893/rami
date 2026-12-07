// 지도 가운데가 든 지역 화면 주소(2026-12-07 사용자 "주차·화장실 하위 동작들이 부자연스러워").
// 첫 화면에서 장소 층(약국·주차장…)을 누르면 예전엔 /parking/(수도권 전체)을 먼저 열고, 0.5~0.9초 뒤 지도 자리를 따라 /parking/seoul/mapo-gu/로
// 한 번 더 바꿨다(제목·목록·핀이 두 번 바뀜). 누르는 순간 이 주소를 셈해서 한 번에 간다. pins.ts의 '지도 따라 주소 옮기기'도 같은 셈을 쓴다.
import type * as Leaflet from 'leaflet';
import { dv } from '../dv.ts';
import { inPoly, syncLevel } from './base.ts';

type FC = { features: { properties: Record<string, string>; geometry: GeoJSON.Geometry }[] };
let sggFc: Promise<FC | null> | null = null;
export const sggAreas = () => (sggFc ??= fetch(dv('/geo/area/sgg.json')).then((r) => (r.ok ? (r.json() as Promise<FC>) : null)).catch(() => null));

/** 지도 가운데의 시·군·구 키('seoul__mapo-gu'), 단계(시도·시군구·동) */
export async function areaAt(map: Leaflet.Map): Promise<{ f: string | null; lv: ReturnType<typeof syncLevel> }> {
  const fc = await sggAreas();
  const c = map.getCenter();
  const f = fc?.features.find((x) => inPoly([c.lng, c.lat], x.geometry))?.properties.f ?? null;
  return { f, lv: syncLevel(map.getZoom()) };
}

/** /{tool}/ 아래에서 지도 가운데 지역 화면 주소. 수도권 전체 단계거나 지역을 못 찾으면 /{tool}/ */
export async function toolAreaHref(map: Leaflet.Map, tool: string): Promise<string> {
  const { f, lv } = await areaAt(map);
  if (!f || lv === 'home') return `/${tool}/`;
  const [sd, sg] = f.split('__');
  return lv === 'sido' ? `/${tool}/${sd}/` : `/${tool}/${sd}/${sg}/`;
}
