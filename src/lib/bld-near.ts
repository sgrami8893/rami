// 건물에서 걸어서(2026-12-03 사용자 '건물로 하면 거리가 더 정확'): 건물 좌표에서 가장 가까운 지하철역·편의점·코인빨래방·헬스장·소아과까지 걸어서 약 N분.
// 동 화면 '걸어서 닿는 생활'(shops.ts)과 같은 자료·같은 어림(직선 × 1.3 ÷ 분당 67m). 마트는 뺀다(자료에 큰 마트가 빠진 곳이 많아 틀린 숫자가 될 수 있음).
// 빌드 때 계산해 건물 이력 파일(/geo/rent-b/) 12번째 칸에 [역 분, 역 이름, 편의점, 빨래방, 헬스장, 소아과] — 15분 밖이면 0(역은 30분까지).
import { shopsNear } from './shops.ts';
import { walkMin } from '../../scripts/lib/tour.ts';
import g from '../data/subway.json';
export type Near = [number, string, number, number, number, number];
const ST = (g as unknown as { s: [string, string, number, number][] }).s;
const meters = (a: [number, number], b: [number, number]) => { const k = Math.cos((a[0] * Math.PI) / 180); return Math.hypot(b[0] - a[0], (b[1] - a[1]) * k) * 111_320; };
export const ST_MAX = 30;
export function nearOf(lat: number | null, lng: number | null): Near | 0 {
  if (lat == null || lng == null) return 0;
  const c: [number, number] = [lat, lng];
  let bd = Infinity, bn = '';
  for (const s of ST) { if (Math.abs(s[2] - lat) > 0.03 || Math.abs(s[3] - lng) > 0.04) continue; const d = meters(c, [s[2], s[3]]); if (d < bd) { bd = d; bn = s[0]; } }
  const sm = bd < Infinity ? walkMin(bd) : 0;
  const sh = shopsNear(c), m = (k: string) => sh.find((x) => x.k === k)?.min ?? 0;
  return [sm && sm <= ST_MAX ? sm : 0, sm && sm <= ST_MAX ? bn : '', m('conv'), m('laundry'), m('gym'), m('kids')];
}
