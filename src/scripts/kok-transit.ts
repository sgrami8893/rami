// 버스 + 지하철 출퇴근 어림 시간(2026-12-02 사용자: '지금은 지하철만 계산돼서 버스로 다니는 동네가 손해').
// 이 브라우저 안에서만 계산한다. 넣은 출퇴근 곳은 어디로도 보내지 않는다(위치 원칙).
// - 버스: /geo/bus.json(scripts/geo/build-bus.py). 노선마다 정류장 순서 + 정류장 사이 어림 시간, 탈 때 기다림(배차 절반).
// - 지하철: /geo/subway.json 그대로(kok-commute.ts와 같은 값: 역 기다림 WAIT_S, 갈아타기 XFER_S).
// - 걸어서 갈아타기: 정류장·역 사이 XFER_WALK_M 안. 처음·끝 걷기는 WALK_MAX_KM 안.
// 도착지에서 거꾸로 한 번 퍼뜨리고(다익스트라), 동 가운데마다 '걸어서 타는 곳 + 그곳에서 도착지까지' 가장 짧은 값을 쓴다.
import { dv } from './dv.ts';
import { km, WALK_KMH, DETOUR, WAIT_S, XFER_S, WALK_MAX_KM, type Subway } from './kok-commute.ts';

export type Bus = { v: 1; at: string; src: string; s: number[]; r: [string, number, number][]; q: number[]; t: number[] };
export const XFER_WALK_M = 300;

let busP: Promise<Bus> | null = null;
export const loadBus = () => (busP ??= fetch(dv('/geo/bus.json')).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json() as Promise<Bus>; }));

const walkS = (d: number) => ((d * DETOUR) / WALK_KMH) * 3600;

/** 한 번 만들어 두는 그물(정류장·역 좌표, 노선 칸, 가까운 곳 찾기 칸) */
type Net = {
  nB: number; nS: number; nStreet: number;
  lat: Float64Array; lon: Float64Array;
  rOff: Int32Array; rOf: Int32Array; pos: Int32Array; tt: Float64Array; wait: Float64Array; rNo: string[];
  stopPos: Int32Array; stopPosOff: Int32Array;
  sAdj: [number, number][][];
  cell: Map<number, number[]>;
};
const CELL = 300; // 1/300도 ≈ 370m × 290m
const ck = (la: number, lo: number) => Math.floor(la * CELL) * 100000 + Math.floor(lo * CELL);

let netKey: [Subway, Bus] | null = null, netVal: Net | null = null;
function net(g: Subway, b: Bus): Net {
  if (netKey && netKey[0] === g && netKey[1] === b) return netVal!;
  const nB = b.s.length / 2, nS = g.s.length, nStreet = nB + nS;
  const lat = new Float64Array(nStreet), lon = new Float64Array(nStreet);
  let a = 0, o = 0;
  for (let i = 0; i < nB; i++) { a += b.s[2 * i]; o += b.s[2 * i + 1]; lat[i] = a / 1e5; lon[i] = o / 1e5; }
  g.s.forEach((s, i) => { lat[nB + i] = s[2]; lon[nB + i] = s[3]; });
  const nR = b.r.length, rOff = new Int32Array(nR + 1);
  b.r.forEach((r, i) => { rOff[i + 1] = rOff[i] + r[2]; });
  const P = rOff[nR], pos = Int32Array.from(b.q), rOf = new Int32Array(P), tt = new Float64Array(P), wait = new Float64Array(nR);
  let ti = 0;
  for (let r = 0; r < nR; r++) {
    wait[r] = b.r[r][1];
    for (let k = rOff[r]; k < rOff[r + 1]; k++) { rOf[k] = r; if (k < rOff[r + 1] - 1) tt[k] = b.t[ti++] * 10; }
  }
  // 정류장 → 그 정류장을 지나는 노선 칸들
  const cnt = new Int32Array(nB + 1);
  for (let k = 0; k < P; k++) cnt[pos[k] + 1]++;
  for (let i = 0; i < nB; i++) cnt[i + 1] += cnt[i];
  const stopPos = new Int32Array(P), fill = cnt.slice(0, nB);
  for (let k = 0; k < P; k++) stopPos[fill[pos[k]]++] = k;
  const sAdj: [number, number][][] = Array.from({ length: nS }, () => []);
  for (const [x, y, t] of g.e) { sAdj[x].push([y, t]); sAdj[y].push([x, t]); }
  const cell = new Map<number, number[]>();
  for (let i = 0; i < nStreet; i++) { const c = ck(lat[i], lon[i]); let l = cell.get(c); if (!l) cell.set(c, (l = [])); l.push(i); }
  netKey = [g, b];
  netVal = { nB, nS, nStreet, lat, lon, rOff, rOf, pos, tt, wait, rNo: b.r.map((r) => r[0]), stopPos, stopPosOff: cnt, sAdj, cell };
  return netVal;
}

/** (위도, 경도)에서 반경 m 안의 정류장·역(거리 m) */
function near(N: Net, la: number, lo: number, m: number, f: (i: number, d: number) => void) {
  const r = Math.ceil((m / 1000 / 111) * CELL) + 1, cx = Math.floor(la * CELL), cy = Math.floor(lo * CELL);
  for (let x = cx - r; x <= cx + r; x++) for (let y = cy - r * 2; y <= cy + r * 2; y++) {
    const l = N.cell.get(x * 100000 + y); if (!l) continue;
    for (const i of l) { const d = km([la, lo], [N.lat[i], N.lon[i]]) * 1000; if (d <= m) f(i, d); }
  }
}

export type Leg = { k: 'bus' | 'sub'; n: string; from: string };
export type Trip = { min: number; walk: boolean; legs: Leg[]; mode: 'walk' | 'bus' | 'sub' | 'mix'; st?: string; si?: number } | { min: null; near: number };

/**
 * 도착지 하나에 대해 모든 정류장·역에서 도착지까지 걸리는 초를 한 번에 구하고, 동 가운데를 넣으면 가장 짧은 길을 돌려준다.
 * 노드: [0, nStreet) 길(정류장·역 밖), [nStreet, +nS) 역 안(지하철 탄 상태), [nStreet+nS, +P) 버스 노선 칸(그 버스 탄 상태)
 */
export function fromPlaceTransit(g: Subway, b: Bus, to: [number, number], opt: { bus?: boolean } = {}) {
  const N = net(g, b), useBus = opt.bus !== false;
  const IN = N.nStreet, RP = N.nStreet + N.nS, P = N.pos.length, n = RP + P;
  const V = new Float64Array(n).fill(Infinity), nx = new Int32Array(n).fill(-1);
  const hk: number[] = [], hv: number[] = [];
  const push = (d: number, i: number) => {
    hk.push(d); hv.push(i); let k = hk.length - 1;
    while (k) { const p = (k - 1) >> 1; if (hk[p] <= hk[k]) break; [hk[p], hk[k]] = [hk[k], hk[p]]; [hv[p], hv[k]] = [hv[k], hv[p]]; k = p; }
  };
  const pop = () => {
    const d = hk[0], i = hv[0], ld = hk.pop()!, li = hv.pop()!;
    if (hk.length) {
      hk[0] = ld; hv[0] = li; let k = 0;
      for (;;) { const l = 2 * k + 1, r = l + 1; let m = k; if (l < hk.length && hk[l] < hk[m]) m = l; if (r < hk.length && hk[r] < hk[m]) m = r; if (m === k) break; [hk[m], hk[k]] = [hk[k], hk[m]]; [hv[m], hv[k]] = [hv[k], hv[m]]; k = m; }
    }
    return [d, i];
  };
  const relax = (i: number, d: number, from: number) => { if (d < V[i]) { V[i] = d; nx[i] = from; push(d, i); } };
  near(N, to[0], to[1], WALK_MAX_KM * 1000, (i, d) => { if (!useBus && i < N.nB) return; relax(i, walkS(d / 1000), -2); });
  while (hk.length) {
    const [d, u] = pop();
    if (d > V[u]) continue;
    if (u < IN) {
      // 길 위: 걸어서 갈아타기(앞 정류장·역에서 여기로 걸어옴), 여기서 내렸다면(역 안·버스 칸 → 길)
      near(N, N.lat[u], N.lon[u], XFER_WALK_M, (i, m) => { if (i !== u && (useBus || i >= N.nB)) relax(i, d + walkS(m / 1000), u); });
      if (u >= N.nB) relax(IN + (u - N.nB), d, u);
      else if (useBus) for (let k = N.stopPosOff[u]; k < N.stopPosOff[u + 1]; k++) relax(RP + N.stopPos[k], d, u);
    } else if (u < RP) {
      // 역 안: 앞 역에서 타고 옴 / 갈아탐, 이 역에서 탐(길 → 역 안, 기다림)
      const s = u - IN;
      for (const [v, t] of N.sAdj[s]) relax(IN + v, d + (t < 0 ? XFER_S : t), u);
      relax(N.nB + s, d + WAIT_S, u);
    } else {
      // 버스 칸: 앞 정류장에서 타고 옴, 이 정류장에서 탐(길 → 버스, 기다림)
      const k = u - RP, r = N.rOf[k];
      if (k > N.rOff[r]) relax(RP + k - 1, d + N.tt[k - 1], u);
      relax(N.pos[k], d + N.wait[r], u);
    }
  }
  /** 걸은 뒤 첫 길 노드에서 nx를 따라가며 탄 것들을 모은다 */
  const legsOf = (start: number) => {
    const legs: Leg[] = []; let i = start, last = -1, guard = 0, si: number | undefined;
    while (i >= 0 && guard++ < 5000) {
      if (i >= RP) { const r = N.rOf[i - RP]; if (last !== RP + r) { legs.push({ k: 'bus', n: N.rNo[r], from: '' }); last = RP + r; } }
      else if (i >= IN) {
        const s = i - IN, ln = g.s[s][1];
        if (!(legs.length && legs[legs.length - 1].k === 'sub' && legs[legs.length - 1].n === ln)) legs.push({ k: 'sub', n: ln, from: g.s[s][0] });
        if (si === undefined) si = s;
        last = -1;
      } else last = -1;
      i = nx[i];
    }
    return { legs, si };
  };
  return (from: [number, number]): Trip => {
    const direct = km(from, to);
    let best = Infinity, bi = -1, nearest = Infinity;
    near(N, from[0], from[1], WALK_MAX_KM * 1000, (i, m) => {
      if (!useBus && i < N.nB) return;
      if (m < nearest) nearest = m;
      const t = walkS(m / 1000) + V[i];
      if (t < best) { best = t; bi = i; }
    });
    const w = walkS(direct);
    if (direct <= WALK_MAX_KM && w <= best) return { min: Math.round(w / 60), walk: true, legs: [], mode: 'walk' };
    if (bi < 0 || !Number.isFinite(best)) {
      if (!Number.isFinite(nearest)) { for (const s of g.s) nearest = Math.min(nearest, km(from, [s[2], s[3]]) * 1000); }
      return { min: null, near: Math.round(nearest / 100) / 10 };
    }
    const { legs, si } = legsOf(bi);
    const hasB = legs.some((l) => l.k === 'bus'), hasS = legs.some((l) => l.k === 'sub');
    const mode = hasB && hasS ? 'mix' : hasB ? 'bus' : 'sub';
    const firstSub = legs[0]?.k === 'sub' ? si : undefined;
    return { min: Math.round(best / 60), walk: false, legs, mode, st: firstSub !== undefined ? g.s[firstSub][0] : undefined, si: firstSub };
  };
}

/** 카드·목록 한 줄: '버스 32분', '지하철 41분', '버스+지하철 38분' */
export const modeLabel = (m: 'walk' | 'bus' | 'sub' | 'mix') => (m === 'walk' ? '걸어서' : m === 'bus' ? '버스' : m === 'sub' ? '지하철' : '버스+지하철');
/** 작은 글씨 길: '472번 → 2호선 강남역 방면' 대신 짧게 '472번 → 2호선' */
export const legText = (legs: Leg[]) => (legs.length && legs.every((l) => l.k === 'sub') ? `${legs[0].from}역에서` : legs.slice(0, 3).map((l) => (l.k === 'bus' ? `${l.n}번` : l.n)).join(' → ') + (legs.length > 3 ? ' …' : ''));
