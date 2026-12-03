// 응급실(2026-12-03 개선 10): 동 집들 가운데에서 가장 가까운 응급실까지 거리(곧은 거리 km). 응급실은 24시간 연다.
// 자료: scripts/fetch-er.ts → src/data/life/er.json(국립중앙의료원 병·의원 찾기의 응급실 운영 여부). 실시간 빈 병상은 없음.
type Row = [string, string, number, number, string, string, string];
const files = import.meta.glob<{ default: { at: string; rows: Row[] } }>('../data/life/er.json', { eager: true });
const data = Object.values(files)[0]?.default ?? null;
export const ER_AT = data?.at ?? null;
const km = (p: [number, number], q: [number, number]) => Math.hypot((p[0] - q[0]) * 111.32, (p[1] - q[1]) * 111.32 * Math.cos((p[0] * Math.PI) / 180));
export type ErNear = { name: string; km: number; kind: string; tel: string; lat: number; lng: number };
/** 가장 가까운 응급실. 10km 넘게 멀면 null */
export function erNear(c: [number, number] | null): ErNear | null {
  if (!c || !data) return null;
  let best: Row | null = null, bd = Infinity;
  for (const r of data.rows) { const d = km(c, [r[2], r[3]]); if (d < bd) { bd = d; best = r; } }
  return best && bd <= 10 ? { name: best[1], km: Math.round(bd * 10) / 10, kind: best[4], tel: best[5], lat: best[2], lng: best[3] } : null;
}
