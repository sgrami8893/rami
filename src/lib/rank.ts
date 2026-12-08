// '내 집값, 이 동에서 어디쯤?'(2026-12-07) 자료: 시·군·구 하나의 동마다, 집 종류·넓이 띠마다 최근 12개월 계약 금액을 낮은 값부터 줄 세운 것.
// 빌라·오피스텔·아파트는 건물별 이력(rent-buildings)과 매매(sale-buildings)에서, 원룸·다가구는 동별 칸 세기(rent-house-hist, 넓이 구분 없음·칸 가운데 값 어림)에서.
// 금액만 남긴다: 건물·지번·층·계약한 달은 넣지 않는다. 내 값을 넣은 사람의 브라우저만 받고(넣은 값은 보내지 않음), 자리는 브라우저가 센다(rank-core.ts).
import { buildingRows } from './rent-buildings.ts';
import { saleDeals } from './sale.ts';
import { BASE_RATE, conversionRate } from '../../scripts/lib/rent-calc.ts';
import { KOK, HOUSE_V, HOUSE_V1_DSTEP, type KokHist } from '../../scripts/lib/kok-hist.ts';
import { bandIdx, monthOf } from './rank-core.ts';

export const RANK_RATE = conversionRate(BASE_RATE);
type HouseFile = { v?: number; d: Record<string, KokHist> };
const house = Object.values(import.meta.glob<HouseFile>('../data/rent-house-hist.json', { eager: true, import: 'default' }))[0];

/** 띠 하나: [전세 보증금들, 월세 한 달 값들, 매매가들] (모두 오름차순, 만 원) */
export type RankBand = [number[], number[], number[]];
/** 동 하나: [빌라, 오피스텔, 아파트] 저마다 띠 5개(없으면 0) + 원룸·다가구 [전세, 한 달 값](없으면 0) */
export type RankDong = [(RankBand[] | 0), (RankBand[] | 0), (RankBand[] | 0), ([number[], number[]] | 0)];
export type RankFile = { to: string; rate: number; d: Record<string, RankDong> };

const asc = (a: number, b: number) => a - b;
export function rankFile(file: string): RankFile | null {
  const g = buildingRows(file);
  if (!g) return null;
  const span = (Number(g.to.slice(0, 4)) - Number(g.from.slice(0, 4))) * 12 + Number(g.to.slice(5, 7)) - Number(g.from.slice(5, 7));
  const min = span - 11;
  const d: Record<string, RankDong> = {};
  const band = (dong: string, t: number, a: number) => {
    const x = (d[dong] ??= [0, 0, 0, 0]);
    const bs = ((x[t as 0 | 1 | 2] as RankBand[] | 0) || (x[t as 0 | 1 | 2] = Array.from({ length: 5 }, () => [[], [], []] as RankBand)));
    return bs[bandIdx(a)];
  };
  for (const r of g.rows) {
    const dong = r[1] as string, t = r[4] as number;
    if (!(t >= 0 && t <= 2)) continue;
    for (const u of r[8] as number[][]) for (let i = 1; i + 2 < u.length; i += 3) {
      if (u[i] < min) continue;
      const b = band(dong, t, u[0]);
      if (u[i + 2] === 0) b[0].push(u[i + 1]); else b[1].push(monthOf(u[i + 1], u[i + 2], RANK_RATE));
    }
  }
  for (const [dong, t, a, price] of saleDeals(file)) if (t >= 0 && t <= 2) band(dong, t, a)[2].push(price);
  // 원룸·다가구: 칸 가운데 값으로 어림(전세 1천만 칸, 월세 보증금 500만 × 월세 5만 칸)
  const pre = `${file.replace('__', '|')}|`;
  const HDS = (house?.v ?? 1) >= HOUSE_V ? KOK.W_DSTEP : HOUSE_V1_DSTEP; // 원룸 파일 판에 맞는 보증금 칸 폭
  for (const [k, h] of Object.entries(house?.d ?? {})) {
    if (!k.startsWith(pre)) continue;
    const j: number[] = [], w: number[] = [];
    for (let i = 0; i < h.j.length; i += 2) for (let c = 0; c < h.j[i + 1]; c++) j.push(Math.max(0, h.j[i] * KOK.J_STEP - KOK.J_STEP / 2));
    for (let i = 0; i < h.w.length; i += 3) for (let c = 0; c < h.w[i + 2]; c++) w.push(monthOf(Math.max(0, h.w[i] * HDS - HDS / 2), Math.max(1, h.w[i + 1] * KOK.W_MSTEP - 2), RANK_RATE));
    (d[k.slice(pre.length)] ??= [0, 0, 0, 0])[3] = [j, w];
  }
  for (const x of Object.values(d)) {
    for (const t of [0, 1, 2] as const) { const bs = x[t]; if (bs) for (const b of bs) { b[0].sort(asc); b[1].sort(asc); b[2].sort(asc); } }
    if (x[3]) { x[3][0].sort(asc); x[3][1].sort(asc); }
  }
  return { to: g.to, rate: RANK_RATE, d };
}
