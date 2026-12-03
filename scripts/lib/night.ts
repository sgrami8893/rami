// 건물 '창밖·밤길'(2026-12-03 사용자: 1호선 철길 옆이라 창문 열면 시끄럽고, 노래바가 많은 줄 몰랐다 — "같은 동이어도 집 위치에 따라 달라지지").
// 받을 때(fetch-night.ts)와 빌드 때(src/lib/bld-night.ts)가 함께 쓰는 계산. 네트워크 없음(테스트 scripts/test/night.test.ts).
// 원칙: 판정 없이 사실 숫자만. 업소는 개수만 세고 이름·주소·좌표를 화면에 내지 않는다.
export type LL = [number, number];

// ===== 인허가 좌표(EPSG:5174, 보정계수 없는 Bessel 중부원점 TM) → WGS84 =====
// proj4 '+proj=tmerc +lat_0=38 +lon_0=127.0028902777778 +k=1 +x_0=200000 +y_0=500000 +ellps=bessel +towgs84=-115.80,474.99,674.11,1.16,-2.31,-1.63,6.43'와 같은 계산
const BA = 6377397.155, BF = 1 / 299.1528128, WA = 6378137, WF = 1 / 298.257223563;
const R = Math.PI / 180, SEC = Math.PI / (180 * 3600);
function tmInverse(x: number, y: number): LL {
  const a = BA, f = BF, e2 = 2 * f - f * f, ep2 = e2 / (1 - e2), lat0 = 38 * R, lon0 = 127.0028902777778 * R;
  const M = (p: number) => a * ((1 - e2 / 4 - (3 * e2 * e2) / 64 - (5 * e2 ** 3) / 256) * p - ((3 * e2) / 8 + (3 * e2 * e2) / 32 + (45 * e2 ** 3) / 1024) * Math.sin(2 * p) + ((15 * e2 * e2) / 256 + (45 * e2 ** 3) / 1024) * Math.sin(4 * p) - ((35 * e2 ** 3) / 3072) * Math.sin(6 * p));
  const m = M(lat0) + (y - 500000);
  const mu = m / (a * (1 - e2 / 4 - (3 * e2 * e2) / 64 - (5 * e2 ** 3) / 256));
  const e1 = (1 - Math.sqrt(1 - e2)) / (1 + Math.sqrt(1 - e2));
  const p1 = mu + ((3 * e1) / 2 - (27 * e1 ** 3) / 32) * Math.sin(2 * mu) + ((21 * e1 * e1) / 16 - (55 * e1 ** 4) / 32) * Math.sin(4 * mu) + ((151 * e1 ** 3) / 96) * Math.sin(6 * mu) + ((1097 * e1 ** 4) / 512) * Math.sin(8 * mu);
  const c1 = ep2 * Math.cos(p1) ** 2, t1 = Math.tan(p1) ** 2, n1 = a / Math.sqrt(1 - e2 * Math.sin(p1) ** 2);
  const r1 = (a * (1 - e2)) / (1 - e2 * Math.sin(p1) ** 2) ** 1.5, d = (x - 200000) / n1;
  const lat = p1 - ((n1 * Math.tan(p1)) / r1) * (d * d / 2 - ((5 + 3 * t1 + 10 * c1 - 4 * c1 * c1 - 9 * ep2) * d ** 4) / 24 + ((61 + 90 * t1 + 298 * c1 + 45 * t1 * t1 - 252 * ep2 - 3 * c1 * c1) * d ** 6) / 720);
  const lon = lon0 + (d - ((1 + 2 * t1 + c1) * d ** 3) / 6 + ((5 - 2 * c1 + 28 * t1 - 3 * c1 * c1 + 8 * ep2 + 24 * t1 * t1) * d ** 5) / 120) / Math.cos(p1);
  return [lat, lon];
}
function toXYZ(lat: number, lon: number, a: number, f: number) {
  const e2 = 2 * f - f * f, n = a / Math.sqrt(1 - e2 * Math.sin(lat) ** 2);
  return [n * Math.cos(lat) * Math.cos(lon), n * Math.cos(lat) * Math.sin(lon), n * (1 - e2) * Math.sin(lat)];
}
function fromXYZ(X: number, Y: number, Z: number, a: number, f: number): LL {
  const e2 = 2 * f - f * f, p = Math.hypot(X, Y), lon = Math.atan2(Y, X);
  let lat = Math.atan2(Z, p * (1 - e2));
  for (let i = 0; i < 6; i++) { const n = a / Math.sqrt(1 - e2 * Math.sin(lat) ** 2); lat = Math.atan2(Z + e2 * n * Math.sin(lat), p); }
  return [lat / R, lon / R];
}
/** 인허가 X·Y(EPSG:5174) → [위도, 경도] */
export function tm5174(x: number, y: number): LL {
  const [la, lo] = tmInverse(x, y);
  const [X, Y, Z] = toXYZ(la, lo, BA, BF);
  // 7변수(위치 벡터 방식, proj4 towgs84와 같다)
  const dx = -115.8, dy = 474.99, dz = 674.11, rx = 1.16 * SEC, ry = -2.31 * SEC, rz = -1.63 * SEC, s = 1 + 6.43e-6;
  return fromXYZ(dx + s * (X - rz * Y + ry * Z), dy + s * (rz * X + Y - rx * Z), dz + s * (-ry * X + rx * Y + Z), WA, WF);
}

// ===== OSM 선 고르기 =====
/** 땅 밑(터널·덮개·지하)은 창밖 소리와 상관없어 뺀다.
 *  layer가 음수인 것만으로는 빼지 않는다: 땅을 파낸 길(굴착)·고가 아래를 지나는 지상 철길도 layer=-1로 그린다
 *  (2026-12-03 사용자 확인: 안양역~명학역 1호선(경부선)이 layer=-1이라 빠져서 '500m 밖'으로 나왔다). 지하철만 layer 음수를 땅 밑으로 본다 */
export const underground = (t: Record<string, string | undefined>) => (!!t.tunnel && t.tunnel !== 'no') || (!!t.covered && t.covered !== 'no') || t.location === 'underground' || (t.railway === 'subway' && Number(t.layer || 0) < 0);
/** 지상 철길: 일반 철도·지하철 지상 구간·경전철. 차량기지 옆선(service)·폐선은 뺀다 */
export const keepRail = (t: Record<string, string | undefined>) => /^(rail|subway|light_rail)$/.test(t.railway || '') && !t.service && !underground(t);
/** 큰 도로: 고속도로·자동차 전용도로(motorway·trunk, 연결로 제외) */
export const keepRoad = (t: Record<string, string | undefined>) => /^(motorway|trunk)$/.test(t.highway || '') && !underground(t);

/** 노선 관계 이름들 → 화면 이름. '수도권 전철 1호선: 인천 → 소요산' → '1호선' */
/** OSM 이름에 ';'로 여러 개가 붙은 것('안산선;수인선')은 앞 하나만 */
export const cleanName = (n: string) => n.replace(/\(([^;)]*);[^)]*\)/g, '($1)').split(';')[0].trim();
export function lineLabel(way: string, routes: string[]): string {
  way = cleanName(way);
  const ls = new Set<string>();
  for (const r of routes) {
    const m = r.match(/(\d+)호선/) || r.match(/(경의·중앙선|경의중앙선|수인·분당선|수인분당선|신분당선|경춘선|경강선|서해선|공항철도|우이신설선|신림선|김포골드라인|의정부경전철|용인경전철|에버라인|인천\s?\d호선|GTX-?[A-C])/);
    if (m) ls.add(/^\d+$/.test(m[1]) ? `${m[1]}호선` : m[1].replace('경의·중앙선', '경의중앙선').replace('수인·분당선', '수인분당선'));
    else if (/KTX|SRT|ITX|무궁화|새마을/.test(r)) ls.add('기차');
  }
  const xs = [...ls].filter((x) => x !== '기차').sort((a, b) => (parseInt(a) || 99) - (parseInt(b) || 99));
  if (!xs.length && ls.has('기차')) xs.push('기차');
  const name = xs.slice(0, 2).join('·');
  if (name && way && !xs.some((x) => way.includes(x))) return `${name}(${way})`;
  return name || way || '';
}

// ===== 빌드 때 거리 =====
export type Line = { n: string; p: number[] }; // p = [위도, 경도, 위도, 경도, …]
export type NightData = { at: string; barsAt: string; rail: Line[]; road: Line[]; bars: number[] }; // bars = [위도, 경도, …]
const LAT0 = 37.5, MX = 111320 * Math.cos(LAT0 * R), MY = 110540;
const xy = (lat: number, lng: number): [number, number] => [(lng - 127) * MX, (lat - LAT0) * MY];
type Seg = [number, number, number, number, number]; // x1 y1 x2 y2 선 번호
export class LineIndex {
  cell: number; lines: Line[]; g = new Map<string, number[]>(); segs: Seg[] = [];
  constructor(lines: Line[], cell = 250) {
    this.cell = cell; this.lines = lines;
    lines.forEach((l, li) => {
      for (let i = 2; i + 1 < l.p.length; i += 2) {
        const a = xy(l.p[i - 2], l.p[i - 1]), b = xy(l.p[i], l.p[i + 1]); const si = this.segs.push([a[0], a[1], b[0], b[1], li]) - 1;
        for (let x = Math.floor(Math.min(a[0], b[0]) / cell); x <= Math.floor(Math.max(a[0], b[0]) / cell); x++)
          for (let y = Math.floor(Math.min(a[1], b[1]) / cell); y <= Math.floor(Math.max(a[1], b[1]) / cell); y++) { const k = `${x},${y}`; const v = this.g.get(k); if (v) v.push(si); else this.g.set(k, [si]); }
      }
    });
  }
  /** 가장 가까운 선까지 [미터, 선 이름, 그 점 위도, 경도] — max 밖이면 null */
  nearest(lat: number, lng: number, max: number): [number, string, number, number] | null {
    const [px, py] = xy(lat, lng), r = Math.ceil(max / this.cell), cx = Math.floor(px / this.cell), cy = Math.floor(py / this.cell);
    let bd = Infinity, bq: [number, number] = [0, 0], bl = -1;
    for (let x = cx - r; x <= cx + r; x++) for (let y = cy - r; y <= cy + r; y++) for (const si of this.g.get(`${x},${y}`) || []) {
      const [x1, y1, x2, y2, li] = this.segs[si]; const dx = x2 - x1, dy = y2 - y1, L = dx * dx + dy * dy;
      const t = L ? Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / L)) : 0; const qx = x1 + t * dx, qy = y1 + t * dy;
      const d = Math.hypot(px - qx, py - qy); if (d < bd) { bd = d; bq = [qx, qy]; bl = li; }
    }
    if (bl < 0 || bd > max) return null;
    return [Math.round(bd), this.lines[bl].n, Math.round((bq[1] / MY + LAT0) * 1e5) / 1e5, Math.round((bq[0] / MX + 127) * 1e5) / 1e5];
  }
}
export class PointIndex {
  g = new Map<string, number[]>(); p: number[]; cell: number;
  constructor(p: number[], cell = 200) { this.p = p; this.cell = cell; for (let i = 0; i + 1 < p.length; i += 2) { const [x, y] = xy(p[i], p[i + 1]); const k = `${Math.floor(x / cell)},${Math.floor(y / cell)}`; const v = this.g.get(k); if (v) v.push(i); else this.g.set(k, [i]); } }
  count(lat: number, lng: number, r: number) {
    const [px, py] = xy(lat, lng), n = Math.ceil(r / this.cell), cx = Math.floor(px / this.cell), cy = Math.floor(py / this.cell); let c = 0;
    for (let x = cx - n; x <= cx + n; x++) for (let y = cy - n; y <= cy + n; y++) for (const i of this.g.get(`${x},${y}`) || []) { const [qx, qy] = xy(this.p[i], this.p[i + 1]); if (Math.hypot(qx - px, qy - py) <= r) c++; }
    return c;
  }
  /** 볼록 껍질(xy m, 반시계) 안이거나 테두리에서 r m 안인 점 수 */
  countNear(h: [number, number][], r: number) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [x, y] of h) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    const C = this.cell; let c = 0;
    for (let gx = Math.floor((x0 - r) / C); gx <= Math.floor((x1 + r) / C); gx++) for (let gy = Math.floor((y0 - r) / C); gy <= Math.floor((y1 + r) / C); gy++) for (const i of this.g.get(`${gx},${gy}`) || []) {
      if (hullDist(h, xy(this.p[i], this.p[i + 1])) <= r) c++;
    }
    return c;
  }
}
/** 점들의 볼록 껍질(xy m, 반시계) */
export function hull(pts: [number, number][]): [number, number][] {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]), cr = (o: number[], a: number[], b: number[]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  if (p.length < 3) return p;
  const lo: [number, number][] = [], up: [number, number][] = [];
  for (const q of p) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (const q of p.reverse()) { while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  return [...lo.slice(0, -1), ...up.slice(0, -1)];
}
/** 볼록 껍질까지 거리(안이면 0) */
export function hullDist(h: [number, number][], [px, py]: [number, number]) {
  if (h.length === 1) return Math.hypot(px - h[0][0], py - h[0][1]);
  let inside = h.length >= 3, best = Infinity;
  for (let i = 0; i < h.length; i++) {
    const [ax, ay] = h[i], [bx, by] = h[(i + 1) % h.length], dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy;
    if (dx * (py - ay) - dy * (px - ax) < 0) inside = false;
    const t = L ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / L)) : 0;
    best = Math.min(best, Math.hypot(px - ax - t * dx, py - ay - t * dy));
  }
  return inside ? 0 : best;
}
const ll = ([x, y]: [number, number]): [number, number] => [Math.round((y / MY + LAT0) * 1e5) / 1e5, Math.round((x / MX + 127) * 1e5) / 1e5];
export const RAIL_MAX = 500, ROAD_MAX = 500, BAR_R = 200;
/** 건물 '창밖·밤길' 칸: [철길 m, 철길 이름, 철길 점 위도, 경도, 큰 도로 m, 도로 이름, 200m 안 유흥·단란주점 수]. 500m 밖이면 m = 0 */
/** [철길 m, 철길 이름, 철길 점 위도, 경도, 큰 도로 m, 도로 이름, 200m 안 업소 수(-1 = 자료 없음), 철길에 가장 가까운 건물 외곽 점 위도, 경도(외곽선 있을 때, 없으면 0), 큰 외곽선의 볼록 껍질] */
export type Night = [number, string, number, number, number, string, number, number?, number?, number[]?];
/** 외곽선 꼭짓점 사이를 약 step m마다 채운 점들([위도, 경도, …]). 선분 가운데가 철길에 가장 가까울 수도 있어서 */
export function densify(ring: [number, number][], step = 8): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length]; out.push(a);
    const [ax, ay] = xy(a[0], a[1]), [bx, by] = xy(b[0], b[1]), n = Math.floor(Math.hypot(bx - ax, by - ay) / step);
    for (let k = 1; k < n; k++) out.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
  }
  return out;
}
/** 거리는 건물(아파트는 단지) 외곽선에서 잰다(2026-12-03 사용자). 업소 수도 외곽선에서 200m 띄운 범위(외곽선의 볼록 껍질 기준).
 *  외곽선이 없으면 가운데 점에서. 큰 외곽선(가운데에서 40m 넘게 퍼짐)은 지도에 범위를 그리게 껍질을 10번째 칸에 [위도, 경도, …]로 넣는다 */
export function nightOf(ix: { rail: LineIndex; road: LineIndex; bars: PointIndex | null }, lat: number, lng: number, shape?: [number, number][][]): Night {
  const pts = shape?.length ? shape.flatMap((r) => densify(r)) : [];
  const near = (li: LineIndex, max: number) => {
    let best: [number, string, number, number] | null = null, from: [number, number] | null = null;
    for (const [la, lo] of pts.length ? pts : [[lat, lng] as [number, number]]) { const r = li.nearest(la, lo, max); if (r && (!best || r[0] < best[0])) { best = r; from = [la, lo]; } }
    return { best, from };
  };
  const { best: r, from } = near(ix.rail, RAIL_MAX), { best: d } = near(ix.road, ROAD_MAX);
  const h = pts.length ? hull(shape!.flat().map(([a, b]) => xy(a, b))) : null;
  const bars = !ix.bars ? -1 : h ? ix.bars.countNear(h, BAR_R) : ix.bars.count(lat, lng, BAR_R);
  const out: Night = [r ? Math.max(1, r[0]) : 0, r ? r[1] : '', r ? r[2] : 0, r ? r[3] : 0, d ? Math.max(1, d[0]) : 0, d ? d[1] : '', bars];
  if (pts.length) out.push(r && from ? Math.round(from[0] * 1e5) / 1e5 : 0, r && from ? Math.round(from[1] * 1e5) / 1e5 : 0);
  if (h) { const [cx, cy] = xy(lat, lng); if (h.some(([x, y]) => Math.hypot(x - cx, y - cy) > 40)) out.push(h.flatMap((q) => ll(q))); }
  return out;
}
