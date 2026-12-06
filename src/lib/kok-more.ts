// 동네 찾기 '담은 동네 나란히'(2026-12-01 사용자 '넓은 걸 선택하고 멀지만 싼 집, 아니면 입지… 세입자는 그런 걸 많이 고민').
// 고민의 두 축(같은 예산이면 넓이 ↔ 출퇴근·입지)을 사실 숫자로 나란히 보려고, 비교할 때만 받는 작은 색인(/geo/kok-more.json)을 만든다.
// - a: 유형별 '예산 안 거래 넓이(평) 가운데값'을 미리 계산: j = 전세 5천만~6억(5천만 간격, 12칸), w = 월세 보증금 단추 5 × 월세 단추 5(25칸).
//   예산 안 거래가 3건 안 되면 0(거래 적음). 직접 넣은 금액은 5천만 아래로 내려 어림(화면에 '어림')
// - y: 유형별 건물 지은 해 가운데값, w: 동 가운데에서 걸어서 15분 안 시장·공원 이름(가까운 순 2곳)과 수
// 개별 거래·층·지번은 내보내지 않는다. 판정·점수 없음.
import { buildingRows, buildingFiles } from './rent-buildings.ts';
import { dongCode } from './move.ts';
import { cmpRow } from './kok.ts';
import { walkOf, type WalkRow } from './tour.ts';
import { elevOf } from './elev.ts';
import { shopsNear } from './shops.ts';
import { KOK, MORE_J, MORE_WD, MORE_WM, type KokType, type KokLife } from '../../scripts/lib/kok-hist.ts';
import { monthIndex } from '../../scripts/lib/rent-buildings.ts';
import { PY } from './pyeong.ts';

const T: KokType[] = ['v', 'o', 'a'];
type More = { a: Partial<Record<KokType, { j: number[]; w: number[] }>>; y: Partial<Record<KokType, number>>; w?: { m: string[]; mn: number; p: string[]; pn: number }; l?: KokLife };

/** 가장 가까운 천·공원(산책할 곳). 아주 작은 쉼터(1,000㎡ 안, 마을마당 등)·공공공지는 산책 길로 보지 않는다. 이름에 '공원'이 빠진 공원 자료('신도')는 종류를 붙인다.
 *  볼거리로 들어온 큰 공원·숲(서울숲처럼 이름이 '숲'으로 끝나는 곳)도 넣는다(2026-12-03: 성수동1가가 '15분 안에 없음'으로 나오던 것) */
export function greenOf(l: WalkRow[]) {
  const clean = (n: string) => n.replace(/\s*\([^)]*\)\s*/g, ' ').trim();
  const g = l.find((r) => r.k === 'water' || (r.k === 'park' && !(Number(r.s) > 0 && Number(r.s) < 1000) && !/공지$/.test(r.n.trim())) || (r.k === 'sight' && /(공원|숲)$/.test(clean(r.n).replace(/\s+/g, ''))));
  if (!g) return null;
  const n = clean(g.n);
  return { n: g.k === 'park' && !/(공원|마당|숲|광장|동산|정원|길|천)$/.test(n) ? `${n.replace(/\s+/g, '')} ${g.sub && /공원$/.test(g.sub) ? g.sub : '공원'}` : n, lat: g.lat, lng: g.lng, min: g.min };
}

let cache: { from: string; to: string; d: Record<string, More> } | null = null;
export function kokMore() {
  if (cache) return cache;
  const d: Record<string, More> = {};
  let to = '';
  for (const file of buildingFiles()) {
    const g = buildingRows(file)!;
    const [sido, sgg] = file.split('__');
    if (!to || g.to > to) to = g.to;
    const min = monthIndex(g.from, g.to) - KOK.MONTHS + 1;
    const acc = new Map<string, { j: [number, number][]; w: [number, number, number][]; ys: number[] }>();
    for (const r of g.rows) {
      const t = T[r[4]];
      const key = `${r[1]}|${t}`;
      let a = acc.get(key);
      for (const u of r[8]) {
        const py = Math.max(1, Math.round(u[0] / PY));
        for (let i = 1; i + 2 < u.length; i += 3) {
          if (u[i] < min) continue;
          a ??= { j: [], w: [], ys: [] }; acc.set(key, a);
          const dep = u[i + 1], mon = u[i + 2];
          if (!mon) a.j.push([dep, py]); else a.w.push([dep, mon, py]);
          if (r[5]) a.ys.push(r[5] as number);
        }
      }
    }
    for (const [key, a] of acc) {
      const [dong, t] = key.split('|');
      const c = dongCode(sido, sgg, dong);
      if (!c) continue;
      const m = (d[c] ??= { a: {}, y: {} });
      const med = (xs: number[]) => { if (xs.length < 3) return 0; const s = xs.sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
      m.a[t as KokType] = {
        j: MORE_J.map((b) => med(a.j.filter(([dep]) => dep <= b).map(([, py]) => py))),
        w: MORE_WD.flatMap((bd) => MORE_WM.map((bm) => med(a.w.filter(([dep, mon]) => dep <= bd && mon <= bm).map(([, , py]) => py)))),
      };
      if (a.ys.length) { const s = a.ys.sort((x, y) => x - y); m.y[t as KokType] = s[Math.floor(s.length / 2)]; }
    }
  }
  for (const [c, m] of Object.entries(d)) {
    const ll = cmpRow(c)?.[9] as [number, number] | null | undefined;
    const l = walkOf(ll);
    const mk = l.filter((r) => r.k === 'market'), pk = l.filter((r) => r.k === 'park' || (r.k === 'sight' && /공원$/.test(r.n.trim())));
    if (ll) m.w = { m: mk.slice(0, 2).map((r) => r.n), mn: mk.length, p: pk.slice(0, 2).map((r) => r.n), pn: pk.length };
    // 동네 찾기 '중요한 것'(2026-12-02 사용자 A안): 역까지 오르막·생활 가게·천변·공원을 고른 순서대로 줄 세우려고 동마다 숫자 하나씩(동 화면과 같은 계산)
    if (ll) {
      const e = elevOf(c, ll);
      const sh = new Map(shopsNear(ll).map((x) => [x.k, x.min ?? 0]));
      const g = greenOf(l);
      m.l = [e ? e.up : null, sh.get('conv') ?? 0, sh.get('mart') ?? 0, sh.get('laundry') ?? 0, sh.get('kids') ?? 0, g ? g.n : '', g ? g.min : 0];
    }
  }
  cache = { from: '', to, d };
  return cache;
}
