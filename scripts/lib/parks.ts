// 공원 경계(2026-12-03 사용자 '공원·한강 자료 채워서'): OpenStreetMap leisure=park 넓이(폴리곤)에서 이름·가운데·넓이·바깥 경계(줄임).
// 관광공사·도시공원 표준데이터(tour.json park)는 어린이공원·소공원을 빼고 수도권 2,545곳뿐이라 사는 동 가운데 10분 안 공원이 경기 54%·인천 59%만 잡혔다.
// 한강공원·유수지 공원처럼 길쭉한 공원은 가운데 점으로 재면 멀게 나와서, 경계에서 가장 가까운 점까지 잰다(nearPark).
import { simplify, segDist, meters, type LL } from './streams.ts';
export type ParkRow = [string, number, number, number, number[]]; // [이름, 가운데 위도, 경도, 넓이(㎡), 바깥 경계 납작 [위도,경도,…](줄임)]

/** 걷는 공원만: 이름 있고, 놀이터 크기(어린이공원·3,000㎡ 미만)·묘지·골프장은 뺀다 */
export function keepPark(name: string, area: number) {
  if (!name) return false;
  if (area < 3000) return false;
  if (/(어린이공원|어린이 공원|놀이터|묘지|묘원|추모|골프)/.test(name)) return false;
  return true;
}
/** 다각형(바깥 고리) 넓이(㎡)와 가운데. 평면 근사 */
export function ringArea(r: LL[]): { a: number; c: LL } {
  const k = Math.cos((r[0][0] * Math.PI) / 180) * 111_320, m = 111_320, [o0, o1] = r[0]; // 첫 점 기준(큰 좌표끼리 곱하면 자릿수가 모자람)
  let a = 0, cx = 0, cy = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const x0 = (r[j][1] - o1) * k, y0 = (r[j][0] - o0) * m, x1 = (r[i][1] - o1) * k, y1 = (r[i][0] - o0) * m, f = x0 * y1 - x1 * y0;
    a += f; cx += (x0 + x1) * f; cy += (y0 + y1) * f;
  }
  if (!a) return { a: 0, c: r[0] };
  return { a: Math.abs(a / 2), c: [o0 + cy / (3 * a) / m, o1 + cx / (3 * a) / k] };
}
/** 점 c에서 공원 경계까지(안에 있으면 0) 가장 가까운 거리(m)와 그 점 */
export function nearPark(c: LL, p: ParkRow): { d: number; q: LL } {
  const f = p[4];
  if (f.length < 6) return { d: meters(c, [p[1], p[2]]), q: [p[1], p[2]] };
  let inside = false, best = { d: Infinity, q: c as LL };
  for (let i = 0, j = f.length - 2; i < f.length; j = i, i += 2) {
    const a: LL = [f[j], f[j + 1]], b: LL = [f[i], f[i + 1]];
    if ((a[0] > c[0]) !== (b[0] > c[0]) && c[1] < ((b[1] - a[1]) * (c[0] - a[0])) / (b[0] - a[0]) + a[1]) inside = !inside;
    const s = segDist(c, a, b); if (s.d < best.d) best = s;
  }
  return inside ? { d: 0, q: c } : best;
}
/** 바깥 고리 줄이기(30m) + 소수 5자리 납작 배열 */
export const flatRing = (r: LL[], tol = 30) => simplify(r, tol).flatMap(([a, b]) => [Math.round(a * 1e5) / 1e5, Math.round(b * 1e5) / 1e5]);
