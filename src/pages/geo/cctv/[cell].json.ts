// 밤길 CCTV 점(2026-12-03): 지도에서 보이는 칸만 받게 0.05도(약 5km) 칸으로 나눈다. 칸 이름 = floor(위도*20)_floor(경도*20).
// 한 줄 [위도, 경도, 카메라 대수]. 위치만 — 개수 세기·점수 없음. 자료 scripts/build-cctv.ts → src/data/cctv.json.
import type { APIRoute } from 'astro';
const files = import.meta.glob<{ default: { base: string; rows: [number, number, number][] } }>('../../../data/cctv.json', { eager: true });
const data = Object.values(files)[0]?.default ?? { base: '', rows: [] };
export const cellOf = (lat: number, lng: number) => `${Math.floor(lat * 20)}_${Math.floor(lng * 20)}`;
const cells = new Map<string, [number, number, number][]>();
for (const r of data.rows) { const k = cellOf(r[0], r[1]); (cells.get(k) ?? cells.set(k, []).get(k)!).push(r); }
export function getStaticPaths() { return [...cells.keys()].map((cell) => ({ params: { cell } })); }
export const GET: APIRoute = ({ params }) => new Response(JSON.stringify(cells.get(params.cell!) ?? []), { headers: { 'Content-Type': 'application/json' } });
