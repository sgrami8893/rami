// 우리가 직접 그리는 배경지도(시안). 공개 자료(Overture Maps: OSM 기반 ODbL + CDLA) → PMTiles 한 파일 → 브라우저에서 우리 색으로 그린다.
import type * as Leaflet from 'leaflet';
import { leafletLayer, PolygonSymbolizer, LineSymbolizer, CenteredTextSymbolizer, LineLabelSymbolizer, type PaintRule, type LabelRule } from 'protomaps-leaflet';

type Pal = { bg: string; water: string; waterTxt: string; forest: string; park: string; campus: string; bld: string; bldLine: string;
  road: string; roadCase: string; major: string; majorCase: string; rail: string; txt: string; halo: string; stn: string };
export const PALETTES: Record<string, Pal> = {
  // A 맑은 흰: 흰 바탕에 아주 옅은 유칼립투스 물·녹지. 길은 흰 선 + 아주 옅은 회색 테
  A: { bg: '#F7F8F7', water: '#DCE8E5', waterTxt: '#6E8F88', forest: '#ECF2EE', park: '#E6EFE9', campus: '#F1F2F0', bld: '#EDEEEC', bldLine: '#E1E3E0',
    road: '#FFFFFF', roadCase: '#E4E7E5', major: '#FFFFFF', majorCase: '#D9DEDB', rail: '#D3D8D5', txt: '#7A8480', halo: '#FFFFFF', stn: '#55625E' },
  // B 유칼립투스 옅은 톤: 땅에 아주 살짝 초록 기운, 물·녹지가 조금 더 또렷
  B: { bg: '#F1F5F3', water: '#C4DBD4', waterTxt: '#4F7D72', forest: '#DDE9E1', park: '#D3E5DA', campus: '#EAF0EC', bld: '#E4EBE7', bldLine: '#D3DDD8',
    road: '#FFFFFF', roadCase: '#D8E3DE', major: '#FFFFFF', majorCase: '#C2D3CC', rail: '#BCCBC5', txt: '#5F716B', halo: '#F5F8F6', stn: '#3F524C' },
  // C 거의 무채색: 색은 우리 카드·핀에만. 물만 아주 옅은 회녹
  C: { bg: '#FAFAFA', water: '#E6E8E8', waterTxt: '#8E9493', forest: '#F3F4F3', park: '#F1F2F1', campus: '#F6F6F6', bld: '#F0F0F0', bldLine: '#E3E3E3',
    road: '#FFFFFF', roadCase: '#E6E6E6', major: '#FFFFFF', majorCase: '#DADADA', rail: '#D6D6D6', txt: '#8C9090', halo: '#FFFFFF', stn: '#5E6362' },
};

const FONT = '"Pretendard", "Pretendard Fallback", "Noto Sans CJK KR", sans-serif';
// 확대 단계별 굵기(z → px): 사이 값은 직선 보간
const lin = (pts: [number, number][]) => (z: number) => {
  if (z <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) if (z <= pts[i][0]) { const [z0, a] = pts[i - 1], [z1, b] = pts[i]; return a + ((b - a) * (z - z0)) / (z1 - z0); }
  return pts[pts.length - 1][1];
};
const kOf = (f: { props: Record<string, unknown> } | undefined) => f?.props.k as string;

export function rules(p: Pal) {
  const W = { major: lin([[8, 0.8], [11, 1.6], [14, 4], [17, 11]]), mid: lin([[11, 0.6], [13, 1.4], [15, 3.5], [17, 8]]), minor: lin([[14, 0.8], [15, 1.6], [17, 5]]), path: lin([[16, 0.6], [17, 1.2]]) };
  const road = (k: keyof typeof W, min: number): PaintRule[] => [
    { dataLayer: 'roads', minzoom: Math.max(min, 11), filter: (_z, f) => kOf(f) === k, symbolizer: new LineSymbolizer({ color: k === 'major' ? p.majorCase : p.roadCase, width: (z) => W[k](z) + (z >= 13 ? 1.6 : 1), lineCap: 'round', lineJoin: 'round' }) },
    { dataLayer: 'roads', minzoom: min, filter: (_z, f) => kOf(f) === k, symbolizer: new LineSymbolizer({ color: (z) => (z < 11 ? p.majorCase : k === 'major' ? p.major : p.road), width: W[k], lineCap: 'round', lineJoin: 'round' }) },
  ];
  const paint: PaintRule[] = [
    { dataLayer: 'green', filter: (_z, f) => kOf(f) === 'forest', symbolizer: new PolygonSymbolizer({ fill: p.forest }) },
    { dataLayer: 'green', filter: (_z, f) => kOf(f) === 'park', symbolizer: new PolygonSymbolizer({ fill: p.park }) },
    { dataLayer: 'campus', symbolizer: new PolygonSymbolizer({ fill: p.campus }) },
    { dataLayer: 'water', symbolizer: new PolygonSymbolizer({ fill: p.water }) },
    { dataLayer: 'waterway', symbolizer: new LineSymbolizer({ color: p.water, width: lin([[12, 0.8], [16, 2.5]]) }) },
    { dataLayer: 'building', minzoom: 15, symbolizer: new PolygonSymbolizer({ fill: p.bld, stroke: p.bldLine, width: 0.6 }) },
    ...road('path', 16), ...road('minor', 14), ...road('mid', 11), ...road('major', 8),
    { dataLayer: 'rail', minzoom: 11, symbolizer: new LineSymbolizer({ color: p.rail, width: lin([[11, 0.8], [16, 1.8]]), dash: [3, 3], dashColor: p.rail }) },
  ];
  const label: LabelRule[] = [
    { dataLayer: 'water', minzoom: 12, filter: (_z, f) => !!f?.props.n, symbolizer: new CenteredTextSymbolizer({ labelProps: ['n'], fill: p.waterTxt, stroke: p.halo, width: 2, fontFamily: FONT, fontSize: 12, fontWeight: 500 }) },
    { dataLayer: 'station', minzoom: 14, symbolizer: new CenteredTextSymbolizer({ labelProps: ['n'], fill: p.stn, stroke: p.halo, width: 3, fontFamily: FONT, fontSize: 11.5, fontWeight: 600 }) },
    { dataLayer: 'roads', minzoom: 14, filter: (_z, f) => !!f?.props.n && kOf(f) !== 'minor', symbolizer: new LineLabelSymbolizer({ labelProps: ['n'], fill: p.txt, stroke: p.halo, width: 3, fontFamily: FONT, fontSize: 11, fontWeight: 400 }) },
    { dataLayer: 'peak', minzoom: 13, symbolizer: new CenteredTextSymbolizer({ labelProps: ['n'], fill: p.txt, stroke: p.halo, width: 2, fontFamily: FONT, fontSize: 11, fontWeight: 400 }) },
  ];
  return { paint, label };
}

export function addOwnBase(map: Leaflet.Map, url: string, attribution: string, opts: Leaflet.GridLayerOptions, style = 'A') {
  const p = PALETTES[style] ?? PALETTES.A;
  map.getContainer().style.background = p.bg;
  const { paint, label } = rules(p);
  const layer = leafletLayer({ url, paintRules: paint, labelRules: label, backgroundColor: p.bg, maxDataZoom: 15, attribution, ...opts } as never);
  (layer as unknown as Leaflet.Layer).addTo(map);
  return layer as unknown as Leaflet.GridLayer;
}
