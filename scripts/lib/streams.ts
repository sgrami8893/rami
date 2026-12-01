// 천(하천) 물길 공통(2026-12-01): 받을 때 고르기·묶기·줄이기, 빌드 때 '동 가운데에서 가장 가까운 천변 점'. 네트워크 없음(테스트 scripts/test/streams.test.ts).
export type LL = [number, number];
export type Way = { n: string; p: LL[] };

/** 덮인 물길(복개·암거·건물 밑)은 걸을 수 있는 천변이 아니라 뺀다 */
export function keepWay(t: Record<string, string>) {
  if (!t.name && !t['name:ko']) return false;
  if (t.tunnel && t.tunnel !== 'no') return false;
  if (t.covered && t.covered !== 'no') return false;
  if (t.location === 'underground') return false;
  return /천$/.test((t['name:ko'] || t.name).trim());
}

/** 두 점 사이 미터(수도권 넓이에서는 평면 근사로 충분) */
export const meters = (a: LL, b: LL) => { const k = Math.cos((a[0] * Math.PI) / 180); return Math.hypot(b[0] - a[0], (b[1] - a[1]) * k) * 111_320; };
export const lenKm = (ws: LL[][]) => ws.reduce((s, p) => s + p.slice(1).reduce((t, q, i) => t + meters(p[i], q), 0), 0) / 1000;

/** 같은 이름이면서 끝점이 닿는(약 30m 안) 조각끼리 하나의 물길로 묶는다(멀리 떨어진 같은 이름 '신천'들은 따로) */
export function clusterWays(ways: Way[]) {
  const par = ways.map((_, i) => i);
  const find = (i: number): number => (par[i] === i ? i : (par[i] = find(par[i])));
  const key = (n: string, q: LL) => `${n}|${Math.round(q[0] * 3000)}|${Math.round(q[1] * 3000)}`; // 약 30m 칸
  const at = new Map<string, number>();
  ways.forEach((w, i) => {
    for (const q of [w.p[0], w.p[w.p.length - 1]]) for (const dy of [-1, 0, 1]) for (const dx of [-1, 0, 1]) {
      const k = key(w.n, [q[0] + dy / 3000, q[1] + dx / 3000]);
      const j = at.get(k);
      if (j != null) par[find(i)] = find(j);
    }
    for (const q of [w.p[0], w.p[w.p.length - 1]]) at.set(key(w.n, q), i);
  });
  const g = new Map<number, Way[]>();
  ways.forEach((w, i) => { const r = find(i); g.set(r, [...(g.get(r) ?? []), w]); });
  return [...g.values()].map((ws) => ({ n: ws[0].n, ways: ws.map((w) => w.p), km: lenKm(ws.map((w) => w.p)) }));
}

/** 선 줄이기(Douglas–Peucker, tol 미터) */
export function simplify(p: LL[], tol: number): LL[] {
  if (p.length < 3) return p;
  const keep = new Uint8Array(p.length); keep[0] = keep[p.length - 1] = 1;
  const st: [number, number][] = [[0, p.length - 1]];
  while (st.length) {
    const [a, b] = st.pop()!;
    let best = -1, bd = tol;
    for (let i = a + 1; i < b; i++) { const d = segDist(p[i], p[a], p[b]).d; if (d > bd) { bd = d; best = i; } }
    if (best > 0) { keep[best] = 1; st.push([a, best], [best, b]); }
  }
  return p.filter((_, i) => keep[i]);
}

/** 점 c에서 선분 ab까지 가장 가까운 점과 거리(m) */
export function segDist(c: LL, a: LL, b: LL): { d: number; q: LL } {
  const k = Math.cos((c[0] * Math.PI) / 180);
  const ax = (a[1] - c[1]) * k, ay = a[0] - c[0], bx = (b[1] - c[1]) * k, by = b[0] - c[0];
  const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy;
  const t = L ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / L)) : 0;
  const x = ax + t * dx, y = ay + t * dy;
  return { d: Math.hypot(x, y) * 111_320, q: [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])] };
}

export type StreamRow = { id: string; n: string; km: number; w: number[][] };
/** 납작한 [위도,경도,…]를 점 배열로 */
export const unflat = (f: number[]): LL[] => { const o: LL[] = []; for (let i = 0; i + 1 < f.length; i += 2) o.push([f[i], f[i + 1]]); return o; };

/** 물길 하나에서 c와 가장 가까운 점 */
export function nearest(c: LL, r: StreamRow): { d: number; q: LL } {
  let best = { d: Infinity, q: c as LL };
  for (const f of r.w) { const p = unflat(f); for (let i = 1; i < p.length; i++) { const s = segDist(c, p[i - 1], p[i]); if (s.d < best.d) best = s; } }
  return best;
}

/** 지도에 그릴 부분: c에서 r미터 안에 드는 선 조각만(앞뒤 한 점씩 더 붙여 끊기지 않게), 점은 다시 줄인다 */
export function clipNear(c: LL, row: StreamRow, r: number, tol = 20): LL[][] {
  const out: LL[][] = [];
  for (const f of row.w) {
    const p = unflat(f);
    let cur: LL[] = [];
    p.forEach((q, i) => {
      const inside = meters(c, q) <= r || (i > 0 && segDist(c, p[i - 1], q).d <= r);
      if (inside) { if (!cur.length && i > 0) cur.push(p[i - 1]); cur.push(q); }
      else if (cur.length) { cur.push(q); out.push(cur); cur = []; }
    });
    if (cur.length > 1) out.push(cur);
  }
  return out.map((s) => simplify(s, tol).map(([a, b]) => [Math.round(a * 1e5) / 1e5, Math.round(b * 1e5) / 1e5] as LL));
}
