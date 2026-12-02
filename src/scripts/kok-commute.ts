// 동네 콕보기 출퇴근 어림 시간(2026-12-01 사용자 '1순위는 출퇴근 거리랑 집값', '자차 출근일 수도').
// 모두 이 브라우저 안에서만 계산한다. 넣은 출퇴근 곳은 어디로도 보내지 않는다(위치 원칙).
// - 지하철: 수도권 전철 그래프(/geo/subway.json, scripts/geo/build-subway.py)에서 도착지 쪽 역들부터 한 번에 퍼뜨려(다익스트라)
//   동 가운데 → 가까운 역 걸어가기 + 기다림 + 타는 시간 + 갈아타기 + 역 → 도착지 걷기.
// - 자차: 직선거리 × 1.3(도로 굽음) ÷ 출근 시간 평균 속도 범위(20~30km/h)로 'A~B분'. 정확한 길은 지도 앱 링크로.
import { dv } from './dv.ts';

export type Subway = { v: 1; src: string; s: [string, string, number, number][]; e: [number, number, number][] };
export const WALK_KMH = 4.5, DETOUR = 1.3, WAIT_S = 180, XFER_S = 240, WALK_MAX_KM = 2;
export const CAR_KMH: [number, number] = [20, 30];

let sub: Promise<Subway> | null = null;
export const loadSubway = () => (sub ??= fetch(dv('/geo/subway.json')).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json() as Promise<Subway>; }));

export const km = (a: [number, number], b: [number, number]) => {
  const R = Math.PI / 180, la1 = a[0] * R, la2 = b[0] * R;
  const h = Math.sin((la2 - la1) / 2) ** 2 + Math.cos(la1) * Math.cos(la2) * Math.sin(((b[1] - a[1]) * R) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
};
const walkS = (d: number) => ((d * DETOUR) / WALK_KMH) * 3600;

/** 도착지 하나에 대해 모든 역까지 걸리는 초(도착지 역 근처 걷기 포함). 결과로 동마다 시간을 낸다 */
export function fromPlace(g: Subway, to: [number, number]) {
  const n = g.s.length, D = new Float64Array(n).fill(Infinity), via = new Int32Array(n).fill(-1);
  const adj: [number, number][][] = Array.from({ length: n }, () => []);
  for (const [a, b, t] of g.e) { adj[a].push([b, t]); adj[b].push([a, t]); }
  const heap: [number, number][] = [];
  const push = (d: number, i: number) => { heap.push([d, i]); let k = heap.length - 1; while (k) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
  const pop = () => { const top = heap[0], last = heap.pop()!; if (heap.length) { heap[0] = last; let k = 0; for (;;) { const l = 2 * k + 1, r = l + 1; let m = k; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m; } } return top; };
  g.s.forEach((s, i) => { const d = km(to, [s[2], s[3]]); if (d <= WALK_MAX_KM) { D[i] = walkS(d); push(D[i], i); } });
  while (heap.length) {
    const [d, u] = pop();
    if (d > D[u]) continue;
    for (const [v, t] of adj[u]) { const nd = d + (t < 0 ? XFER_S : t); if (nd < D[v]) { D[v] = nd; via[v] = u; push(nd, v); } }
  }
  /** 동 가운데에서 도착지까지 분. 걸어서가 더 빠르면 걷기. 역이 2km 밖이면 null(+가까운 역 거리) */
  return (from: [number, number]): { min: number; walk: boolean; st?: string; line?: string; si?: number } | { min: null; near: number } => {
    const direct = km(from, to);
    let best = Infinity, bi = -1, nearest = Infinity;
    g.s.forEach((s, i) => {
      const d = km(from, [s[2], s[3]]);
      if (d < nearest) nearest = d;
      if (d > WALK_MAX_KM || !Number.isFinite(D[i])) return;
      const t = walkS(d) + WAIT_S + D[i];
      if (t < best) { best = t; bi = i; }
    });
    const w = walkS(direct);
    if (direct <= WALK_MAX_KM && w <= best) return { min: Math.round(w / 60), walk: true };
    if (bi < 0) return { min: null, near: Math.round(nearest * 10) / 10 };
    return { min: Math.round(best / 60), walk: false, st: g.s[bi][0], line: g.s[bi][1], si: bi };
  };
}

/** 자차 어림 [빠를 때, 느릴 때] 분 */
export const carMin = (from: [number, number], to: [number, number]): [number, number] => {
  const d = km(from, to) * DETOUR;
  return [Math.max(1, Math.round((d / CAR_KMH[1]) * 60)), Math.max(1, Math.round((d / CAR_KMH[0]) * 60))];
};

/** 정확한 길은 지도 앱에서(동 이름으로 찾기, 좌표 안 보냄 — 사용자가 누를 때만 열림) */
export const routeLinks = (fromName: string, toName: string) => ({
  kakao: `https://map.kakao.com/?sName=${encodeURIComponent(fromName)}&eName=${encodeURIComponent(toName)}`,
});
