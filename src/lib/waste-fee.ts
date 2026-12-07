// 대형폐기물 수수료(2026-12-04 사용자 '자료 있는 곳만'). 받은 표(src/data/life/waste-fee.json, scripts/fetch-waste-fee.ts)를
// 이사 차례 '버릴 큰 짐' 칸에서 쓰는 모양으로 줄인다: 시·군·구 → 품목마다 가장 싼~비싼 값. 자료를 내지 않은 구는 아예 넣지 않는다.
import raw from '../data/life/waste-fee.json';
import { SIDO, SIGUNGU, type SidoSlug } from '../../scripts/lib/regions.ts';
import { WASTE_LINKS } from './waste-links.ts';

export const WASTE_ITEMS: [string, string][] = [
  ['mat', '매트리스(1인용)'], ['frame', '침대 틀(1인용)'], ['desk', '책상'], ['chair', '의자'],
  ['wardrobe', '옷장'], ['sofa', '소파'], ['drawer', '서랍장'],
];
export type WasteGu = { k: string; nm: string; base: string; rows: [string, number, number][]; url?: string; direct?: boolean };

type Raw = { at: string; sgg: Record<string, { base: string; n: number; g: Record<string, [string, number][]> }> };
export function wasteTable(src: Raw = raw as unknown as Raw): WasteGu[] {
  const out: WasteGu[] = [];
  for (const [key, v] of Object.entries(src.sgg)) {
    const [sidoNm, nm] = key.split(' ');
    const sido = (Object.keys(SIDO) as SidoSlug[]).find((s) => SIDO[s].name === sidoNm);
    const gu = sido && SIGUNGU[sido].find((g) => g.name === nm);
    if (!sido || !gu) continue;
    const rows: [string, number, number][] = [];
    for (const [id, label] of WASTE_ITEMS) {
      const fees = (v.g[id] ?? []).map((x) => x[1]).filter((n) => n > 0);
      if (fees.length) rows.push([label, Math.min(...fees), Math.max(...fees)]);
    }
    const k = `${sido}/${gu.slug}`, ln = WASTE_LINKS[k];
    if (rows.length >= 3) out.push({ k, nm, base: v.base, rows, ...(ln ? { url: ln[0], direct: ln[1] } : {}) });
  }
  return out.sort((a, b) => a.nm.localeCompare(b.nm, 'ko'));
}
