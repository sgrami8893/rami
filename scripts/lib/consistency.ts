// 자료 정합성 점검(2026-12-01 사용자 "이정도면 검사 꾸준히 해야겠는데"). 자료끼리 서로 맞는지 본다.
//   - error: 우리 코드·만든 자료가 틀린 것(PR마다 npm test가 막는다, scripts/test/consistency.test.ts)
//   - warn : 원천 자료의 잡음·PC 갱신이 필요한 것(매주 수요일 '자료 갱신할 때예요' 이슈에 함께 적는다)
// 점검 항목은 2026-12-01 손 점검(PR #147)에서 실제로 틀렸던 것과 같은 종류:
//   지역 이름·코드(경계 ↔ 전월세·매매·생활·주차장·발급기), 건수 ↔ 보고서, 중복 ID, 좌표가 자기 지역 안인지,
//   지하철 그래프(끊긴 역·덩어리, 있을 수 없는 먼 구간, 노선 하나가 둘로 갈라짐), 동 페이지 기준(유형 합), 인구 빈칸.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { SIGUNGU } from './regions.ts';
import { RENT_RULE, allN, dongPages, type RentStats } from './rent.ts';

export type Level = 'error' | 'warn';
export interface Check { id: string; level: Level; title: string; n: number; samples: string[]; how?: string }

type Ring = number[][];
type Polys = Ring[][];
interface Area { key: string; c?: string; ps: Polys; bb: [number, number, number, number] }

const polysOf = (g: { type: string; coordinates: unknown }): Polys => (g.type === 'Polygon' ? [g.coordinates as Ring[]] : (g.coordinates as Polys));
const bboxOf = (ps: Polys): [number, number, number, number] => {
  const b: [number, number, number, number] = [180, 90, -180, -90];
  for (const p of ps) for (const [x, y] of p[0]) { if (x < b[0]) b[0] = x; if (y < b[1]) b[1] = y; if (x > b[2]) b[2] = x; if (y > b[3]) b[3] = y; }
  return b;
};
const inRing = (x: number, y: number, r: Ring) => {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i], [xj, yj] = r[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
};
export const inArea = (a: Area, lat: number, lng: number) =>
  lng >= a.bb[0] && lng <= a.bb[2] && lat >= a.bb[1] && lat <= a.bb[3] && a.ps.some((p) => inRing(lng, lat, p[0]) && !p.slice(1).some((h) => inRing(lng, lat, h)));
export const kmBetween = (a: [number, number], b: [number, number]) => {
  const R = Math.PI / 180, la1 = a[0] * R, la2 = b[0] * R;
  const h = Math.sin((la2 - la1) / 2) ** 2 + Math.cos(la1) * Math.cos(la2) * Math.sin(((b[1] - a[1]) * R) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
};

/** 지하철에서 실제로 먼 이웃 역(바다 건너·외곽 구간). 이 밖에서 MAX_EDGE_KM보다 먼 구간은 잘못 이은 것 */
export const SUBWAY_LONG_OK = new Set(['청라국제도시|영종', '전곡|연천', '부발|세종대왕릉', '오남|별내별가람', '청계산입구|판교']);
export const MAX_EDGE_KM = 7.5;

export type Subway = { s: [string, string, number, number][]; e: [number, number, number][] };
/** 지하철 그래프 점검(순수 함수, 테스트에서 작은 그래프로도 부른다) */
export function checkSubway(g: Subway): Check[] {
  const out: Check[] = [];
  const n = g.s.length, nm = (i: number) => `${g.s[i][0]}(${g.s[i][1]})`;
  const all: number[][] = Array.from({ length: n }, () => []), same: number[][] = Array.from({ length: n }, () => []);
  const far: string[] = [];
  for (const [a, b, t] of g.e) {
    all[a].push(b); all[b].push(a);
    if (t >= 0) { same[a].push(b); same[b].push(a); }
    const d = kmBetween([g.s[a][2], g.s[a][3]], [g.s[b][2], g.s[b][3]]);
    const k = [g.s[a][0], g.s[b][0]].sort().join('|'), k2 = `${g.s[a][0]}|${g.s[b][0]}`, k3 = `${g.s[b][0]}|${g.s[a][0]}`;
    if (t > 0 && d > MAX_EDGE_KM && !SUBWAY_LONG_OK.has(k2) && !SUBWAY_LONG_OK.has(k3) && !SUBWAY_LONG_OK.has(k)) far.push(`${nm(a)}–${nm(b)} ${d.toFixed(1)}km`);
  }
  out.push({ id: 'subway-far', level: 'error', title: '지하철: 실제로는 없는 먼 구간(좌표로 잘못 이은 것)', n: far.length, samples: far, how: 'scripts/geo/build-subway.py 의 CUT 표에 넣기' });
  const oob = g.s.filter((s) => !(s[2] > 36.85 && s[2] < 38.35 && s[3] > 124.5 && s[3] < 127.95)).map((s) => `${s[0]}(${s[1]}) ${s[2]},${s[3]}`);
  out.push({ id: 'subway-oob', level: 'error', title: '지하철: 수도권 밖 좌표의 역', n: oob.length, samples: oob, how: 'build-subway.py FIX_COORD 또는 capital()' });
  const lonely = g.s.map((_, i) => i).filter((i) => !all[i].length).map(nm);
  out.push({ id: 'subway-lonely', level: 'error', title: '지하철: 어느 역과도 이어지지 않은 역', n: lonely.length, samples: lonely, how: 'build-subway.py ADD 표' });
  // 전체가 한 덩어리인지
  const comp = (adj: number[][], ok: (i: number) => boolean) => {
    const c = new Array(n).fill(-1); let k = 0;
    for (let i = 0; i < n; i++) {
      if (c[i] >= 0 || !ok(i)) continue;
      const st = [i]; c[i] = k;
      while (st.length) { const x = st.pop()!; for (const y of adj[x]) if (c[y] < 0 && ok(y)) { c[y] = k; st.push(y); } }
      k++;
    }
    return { c, k };
  };
  const whole = comp(all, () => true);
  const sizes = new Map<number, number>(); whole.c.forEach((x) => sizes.set(x, (sizes.get(x) ?? 0) + 1));
  const big = [...sizes].sort((a, b) => b[1] - a[1])[0]?.[0];
  const cut = g.s.map((_, i) => i).filter((i) => whole.c[i] !== big && all[i].length).map(nm);
  out.push({ id: 'subway-island', level: 'error', title: '지하철: 다른 노선과 끊긴 역 덩어리', n: cut.length, samples: cut, how: 'build-subway.py ADD 표' });
  // 노선 하나가 둘 이상으로 갈라졌는지(같은 노선 구간만, 갈아타기 제외). 경의중앙선 서울역 갈래처럼 실제 갈래는 이어져 있어야 한다
  const split: string[] = [];
  for (const line of new Set(g.s.map((s) => s[1]))) {
    const sameLine = same.map((xs, i) => xs.filter((j) => g.s[j][1] === g.s[i][1]));
    const r = comp(sameLine, (i) => g.s[i][1] === line);
    if (r.k > 1) {
      const parts = new Map<number, string[]>();
      g.s.forEach((s, i) => { if (s[1] === line) parts.set(r.c[i], [...(parts.get(r.c[i]) ?? []), s[0]]); });
      split.push(`${line} ${r.k}조각: ${[...parts.values()].map((p) => p.slice(0, 3).join('·') + (p.length > 3 ? ` 외 ${p.length - 3}` : '')).join(' / ')}`);
    }
  }
  out.push({ id: 'subway-split', level: 'error', title: '지하철: 한 노선이 끊겨 갈아타야만 이어짐', n: split.length, samples: split, how: 'build-subway.py ADD·THROUGH 표' });
  return out;
}

const J = (p: string) => JSON.parse(readFileSync(p, 'utf8'));
const rd = (dir: string) => (existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.json')).sort() : []);
const uniqSamples = (xs: string[], k = 8) => [...new Set(xs)].slice(0, k);
const dupOf = (xs: string[]) => { const s = new Set<string>(), d: string[] = []; for (const x of xs) { if (s.has(x)) d.push(x); s.add(x); } return d; };

/** src/data 전체 점검 */
export function checkAll(root = 'src/data'): Check[] {
  const out: Check[] = [];
  const add = (c: Omit<Check, 'samples'> & { samples: string[] }) => out.push({ ...c, samples: uniqSamples(c.samples, 8) });
  // ── 경계 ──
  const sggFeat = J(`${root}/geo/sgg.json`).features as { properties: { sido: string; slug: string }; geometry: never }[];
  const sggKeys = sggFeat.map((f) => `${f.properties.sido}__${f.properties.slug}`);
  const emdFiles = rd(`${root}/geo/emd`).map((f) => f.slice(0, -5));
  const hdKeys = Object.keys(J(`${root}/geo/hdong.json`));
  const regKeys = Object.entries(SIGUNGU).flatMap(([sd, l]) => l.map((x) => `${sd}__${x.slug}`));
  const setDiff = (a: string[], b: string[]) => { const B = new Set(b); return a.filter((x) => !B.has(x)); };
  const geoMiss = [...setDiff(regKeys, sggKeys).map((x) => `sgg.json에 없음 ${x}`), ...setDiff(regKeys, emdFiles).map((x) => `emd에 없음 ${x}`), ...setDiff(regKeys, hdKeys).map((x) => `hdong에 없음 ${x}`), ...setDiff(sggKeys, regKeys).map((x) => `regions.ts에 없음 ${x}`)];
  add({ id: 'geo-sgg', level: 'error', title: '경계: 시·군·구 목록이 파일마다 다름', n: geoMiss.length, samples: geoMiss });

  const SGG: Record<string, Area> = {};
  for (const f of sggFeat) { const ps = polysOf(f.geometry); SGG[`${f.properties.sido}__${f.properties.slug}`] = { key: `${f.properties.sido}__${f.properties.slug}`, ps, bb: bboxOf(ps) }; }
  const EMD: Record<string, Area> = {}; const emdNames: Record<string, Set<string>> = {}; const codeKey = new Map<string, string>(); const dupCodes: string[] = [];
  for (const f of emdFiles) {
    emdNames[f] = new Set();
    for (const ft of J(`${root}/geo/emd/${f}.json`).features as { properties: { k: string; c: string }; geometry: never }[]) {
      const key = `${f}|${ft.properties.k}`, ps = polysOf(ft.geometry);
      emdNames[f].add(ft.properties.k);
      if (!EMD[key]) EMD[key] = { key, c: ft.properties.c, ps, bb: bboxOf(ps) };
      if (codeKey.has(ft.properties.c)) dupCodes.push(ft.properties.c);
      codeKey.set(ft.properties.c, key);
    }
  }
  add({ id: 'geo-code-dup', level: 'error', title: '경계: 같은 법정동 코드가 두 번', n: dupCodes.length, samples: dupCodes });
  const known = (sido: string, sg: string, dong: string) => !!emdNames[`${sido}__${sg}`]?.has(dong);

  // ── 전월세 통계 ──
  if (existsSync(`${root}/rent-stats.json`)) {
    const rs = J(`${root}/rent-stats.json`) as RentStats;
    const badSg = rs.areas.filter((a) => !emdNames[`${a.sido}__${a.sigungu}`]).map((a) => `${a.sido}/${a.sigungu}`);
    const badDong = rs.areas.filter((a) => a.dong && emdNames[`${a.sido}__${a.sigungu}`] && !known(a.sido, a.sigungu, a.dong)).map((a) => `${a.sigunguName} ${a.dong}`);
    add({ id: 'rent-region', level: 'warn', title: '전월세(1년): 경계에 없는 시·군·구·동', n: badSg.length + badDong.length, samples: [...badSg, ...badDong], how: 'PC에서 경계 다시 만들기(scripts/geo/build-boundaries.py) 또는 rent-lawd.ts' });
    const sgN = new Map<string, number>(), dongSum = new Map<string, number>();
    for (const a of rs.areas) { const k = `${a.sido}/${a.sigungu}`; if (a.dong === null) sgN.set(k, a.n); else dongSum.set(k, (dongSum.get(k) ?? 0) + a.n); }
    const sumBad = [...sgN].filter(([k, v]) => (dongSum.get(k) ?? 0) !== v).map(([k, v]) => `${k} 시군구 ${v} ≠ 동 합 ${dongSum.get(k) ?? 0}`);
    add({ id: 'rent-sum', level: 'error', title: '전월세: 시·군·구 거래 수와 동 합이 다름', n: sumBad.length, samples: sumBad });
    if (existsSync(`${root}/rent.report.json`)) {
      const rep = J(`${root}/rent.report.json`);
      const repBad = Object.entries(rep.bySigungu ?? {}).filter(([k, v]) => { const a = rs.areas.find((x) => x.dong === null && `${x.sido}/${x.sigunguName}` === k); return !a || a.n !== v; }).map(([k, v]) => `${k} 보고서 ${v}`);
      add({ id: 'rent-report', level: 'error', title: '전월세: 보고서 건수와 통계가 다름', n: repBad.length, samples: repBad });
    }
    // 동 페이지 기준: 어느 한 유형이라도 거래가 많은데 페이지가 없으면 안 됨(아파트가 기본, PR #147)
    const pages = new Set(dongPages(rs));
    const noPage = rs.areas.filter((a) => a.dong && !pages.has(a) && Object.values(a.byType).some((t) => (t?.n ?? 0) >= RENT_RULE.PAGE_MIN)).map((a) => `${a.sigunguName} ${a.dong} 합 ${allN(a)}`);
    add({ id: 'rent-pages', level: 'error', title: '전월세: 거래가 많은 유형이 있는데 동 페이지가 없음', n: noPage.length, samples: noPage });
  }

  // ── 3년 자료(건물 이력·매매·원룸 흐름·외곽선·건축물대장): 경계에 없는 동·리 ──
  const per = (dir: string, keys: (j: any) => [string, string, string][]) => rd(`${root}/${dir}`).flatMap((f) => keys(J(`${root}/${dir}/${f}`)));
  const unknown3: Record<string, string[]> = {
    '건물 이력': per('rent-buildings', (j) => j.b.map((b: string[]) => [j.sido, b[0], b[1]])).filter(([s, g, d]) => !known(s, g, d)).map((x) => x.join(' ')),
    '매매': per('sale-buildings', (j) => j.b.map((b: string[]) => [j.sido, b[0], b[1]])).filter(([s, g, d]) => !known(s, g, d)).map((x) => x.join(' ')),
    '건축물대장': per('bld-reg', (j) => Object.keys(j.r).map((k) => [j.sido, ...k.split('|').slice(0, 2)] as [string, string, string])).filter(([s, g, d]) => !known(s, g, d)).map((x) => x.join(' ')),
    '건물 외곽선': per('rent-outlines', (j) => Object.keys(j.o).map((k) => [j.sido, ...k.split('|').slice(0, 2)] as [string, string, string])).filter(([s, g, d]) => !known(s, g, d)).map((x) => x.join(' ')),
  };
  if (existsSync(`${root}/rent-house-trend.json`)) unknown3['원룸 흐름'] = Object.keys(J(`${root}/rent-house-trend.json`).a).map((k) => k.split('|')).filter(([s, g, d]) => g && (d ? !known(s, g, d) : !emdNames[`${s}__${g}`])).map((x) => x.join(' '));
  const u3 = Object.entries(unknown3).flatMap(([k, xs]) => [...new Set(xs)].map((x) => `${k}: ${x}`));
  add({ id: 'data3-region', level: 'warn', title: '3년 자료의 동·리 중 지도 경계가 없는 곳', n: u3.length, samples: u3, how: 'PC에서 경계 다시 만들기(build-boundaries.py가 3년 자료의 리도 나눔)' });

  // ── 건물 좌표가 자기 동 안인지(경계 단순화 때문에 경계 근처는 조금 벗어날 수 있음 → 비율로 본다) ──
  let bTot = 0, bOut = 0; const bOutS: string[] = [];
  for (const f of rd(`${root}/rent-buildings`)) {
    const j = J(`${root}/rent-buildings/${f}`);
    for (const b of j.b) {
      const lat = b[6], lng = b[7]; const a = EMD[`${j.sido}__${b[0]}|${b[1]}`];
      if (!lat || !a) continue; bTot++;
      const sg = SGG[`${j.sido}__${b[0]}`];
      if (sg && !inArea(sg, lat, lng)) { bOut++; if (bOutS.length < 50) bOutS.push(`${b[0]} ${b[1]} ${b[2]} ${b[3]}`); }
    }
  }
  add({ id: 'bld-coord', level: 'warn', title: `건물 좌표가 자기 시·군·구 밖(${bTot ? ((bOut / bTot) * 100).toFixed(2) : 0}%)`, n: bTot && bOut / bTot > 0.005 ? bOut : 0, samples: bOutS, how: '0.5% 넘으면 좌표 찾기(juso-geo) 확인' });

  // ── 주차장·발급기 ──
  if (existsSync(`${root}/parking.json`)) {
    const p = J(`${root}/parking.json`) as { id: string; sido: string; sigungu: string; lat: number | null; lng: number | null; name: string }[];
    add({ id: 'parking-dup', level: 'error', title: '주차장: 같은 ID 두 번', n: dupOf(p.map((x) => x.id)).length, samples: dupOf(p.map((x) => x.id)) });
    const badSg = p.filter((x) => !SGG[`${x.sido}__${x.sigungu}`]).map((x) => `${x.id} ${x.sigungu}`);
    add({ id: 'parking-region', level: 'error', title: '주차장: 없는 시·군·구', n: badSg.length, samples: badSg });
    if (existsSync(`${root}/parking.report.json`)) { const r = J(`${root}/parking.report.json`); add({ id: 'parking-report', level: 'error', title: '주차장: 보고서 건수와 파일이 다름', n: r.capitalArea === p.length ? 0 : 1, samples: [`보고서 ${r.capitalArea} / 파일 ${p.length}`] }); }
    const withXY = p.filter((x) => x.lat && x.lng && SGG[`${x.sido}__${x.sigungu}`]);
    const off = withXY.filter((x) => !inArea(SGG[`${x.sido}__${x.sigungu}`], x.lat!, x.lng!)).map((x) => `${x.name}(${x.sigungu})`);
    add({ id: 'parking-coord', level: 'warn', title: `주차장 좌표가 자기 시·군·구 밖(${withXY.length ? ((off.length / withXY.length) * 100).toFixed(1) : 0}%)`, n: off.length / Math.max(1, withXY.length) > 0.01 ? off.length : 0, samples: off, how: '1% 넘으면 원천 좌표·주소 확인' });
  }
  if (existsSync(`${root}/kiosks.json`)) {
    const k = J(`${root}/kiosks.json`) as { id: string; sido: string; sigungu: string }[];
    add({ id: 'kiosk-dup', level: 'error', title: '무인발급기: 같은 ID 두 번', n: dupOf(k.map((x) => x.id)).length, samples: dupOf(k.map((x) => x.id)) });
    if (existsSync(`${root}/region-stats.json`)) {
      const bad = (J(`${root}/region-stats.json`) as { sido: string; sigungu: string; total: number }[]).filter((s) => k.filter((x) => x.sido === s.sido && x.sigungu === s.sigungu).length !== s.total).map((s) => `${s.sigungu} 통계 ${s.total}`);
      add({ id: 'kiosk-stats', level: 'error', title: '무인발급기: 지역 통계와 목록 수가 다름', n: bad.length, samples: bad });
    }
  }

  // ── 생활 자료: 동 코드가 경계에 있는지, 중복, 인구 빈칸 ──
  const life = (f: string) => (existsSync(`${root}/life/${f}`) ? J(`${root}/life/${f}`) : null);
  const pop = life('pop.json'), hh = life('hh.json'), ph = life('pharmacy.json'), to = life('toilet.json');
  const badCode = [
    ...Object.keys(pop?.d ?? {}).filter((c) => !codeKey.has(c)).map((c) => `인구 ${c}`),
    ...Object.keys(hh?.d ?? {}).filter((c) => !codeKey.has(c)).map((c) => `1인 세대 ${c}`),
    ...(ph?.rows ?? []).filter((r: string[]) => r[4] && !codeKey.has(r[4])).map((r: string[]) => `약국 ${r[1]} ${r[4]}`),
    ...(to?.rows ?? []).filter((r: string[]) => r[4] && !codeKey.has(r[4])).map((r: string[]) => `화장실 ${r[1]} ${r[4]}`),
  ];
  add({ id: 'life-code', level: 'error', title: '생활 자료: 경계에 없는 동 코드', n: badCode.length, samples: badCode, how: '경계를 새로 만들었으면 생활 자료도 다시 받기' });
  const lifeDup = [...dupOf((ph?.rows ?? []).map((r: string[]) => `약국 ${r[0]}`)), ...dupOf((to?.rows ?? []).map((r: string[]) => `화장실 ${r[0]}`))];
  add({ id: 'life-dup', level: 'error', title: '생활 자료: 같은 ID 두 번', n: lifeDup.length, samples: lifeDup });
  if (pop) {
    const empty = [...codeKey].filter(([c]) => !pop.d[c]).map(([, k]) => k.replace('__', ' '));
    // 사람이 살지 않는 곳(비무장지대 면 등)이 몇 곳 있다 → 30곳 넘을 때만 알린다
    add({ id: 'life-pop-empty', level: 'warn', title: `인구 자료가 없는 동·리 ${empty.length}곳`, n: empty.length > 30 ? empty.length : 0, samples: empty, how: 'fetch-life.ts 인구 받기(리 합산) 확인' });
  }

  // ── 지하철 ──
  if (existsSync(`${root}/subway.json`)) out.push(...checkSubway(J(`${root}/subway.json`)).map((c) => ({ ...c, samples: uniqSamples(c.samples) })));

  // ── 기간: 1년·3년 자료의 끝 달이 같은지 ──
  const ends: string[] = [];
  const endOf = (p: string) => (existsSync(p) ? J(p).to as string : null);
  const rsTo = endOf(`${root}/rent-stats.json`);
  for (const p of [...rd(`${root}/rent-buildings`).map((f) => `${root}/rent-buildings/${f}`), ...rd(`${root}/sale-buildings`).map((f) => `${root}/sale-buildings/${f}`), `${root}/rent-house-trend.json`]) {
    const t = endOf(p); if (rsTo && t && t !== rsTo) ends.push(`${p.replace(`${root}/`, '')} ${t} (전월세 통계 ${rsTo})`);
  }
  add({ id: 'period', level: 'warn', title: '자료마다 마지막 달이 다름', n: ends.length, samples: ends, how: '자동 갱신(data-refresh) 중 일부만 받았는지 확인' });
  return out;
}

export const errorsOf = (cs: Check[]) => cs.filter((c) => c.level === 'error' && c.n > 0);
export const warnsOf = (cs: Check[]) => cs.filter((c) => c.level === 'warn' && c.n > 0);

export function consistencyMarkdown(cs: Check[]): string {
  const bad = cs.filter((c) => c.n > 0);
  if (!bad.length) return '';
  const L = ['### 자료끼리 맞지 않는 것(정합성 점검)', ''];
  for (const c of bad) {
    L.push(`- **${c.title}**${c.level === 'error' ? ' ⛔' : ''}: ${c.n.toLocaleString('ko-KR')}건${c.samples.length ? ` — 예: ${c.samples.slice(0, 5).join(', ')}` : ''}`);
    if (c.how) L.push(`  - 할 일: ${c.how}`);
  }
  L.push('');
  return L.join('\n');
}
