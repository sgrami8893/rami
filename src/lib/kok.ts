// 동네 콕보기(2026-12-01, 사용자 '동네콕콕만의 메인 콘텐츠', '이사 어디 가지 판단 기준', '1순위는 출퇴근 거리랑 집값').
// 동마다 최근 12개월 실거래를 금액 칸으로 센 작은 색인(/geo/kok.json)을 만든다. 브라우저는 예산을 받아 '예산 안 거래 N건'을 센다.
// 빌라·오피스텔·아파트는 건물별 이력(rent-buildings)에서, 원룸·다가구는 수집 때 만든 src/data/rent-house-hist.json에서(있을 때만).
// 사실 숫자(건수)만. 판정·순위·추천 없음. 개별 거래·층·지번은 내보내지 않는다.
import { buildingRows, buildingFiles } from './rent-buildings.ts';
import { dongCode, compareIndex } from './move.ts';
import { stats, DONG_PAGES, type RentArea } from './rent.ts';
import { HistAcc, KOK, houseHistOf, type KokHist, type KokType } from '../../scripts/lib/kok-hist.ts';
import { monthIndex } from '../../scripts/lib/rent-buildings.ts';
import { SIDO, type SidoSlug } from '../../scripts/lib/regions.ts';

type HouseHistFile = { v: number; from: string; to: string; d: Record<string, KokHist> }; // 키 '시도|시군구|동'
const houseFiles = Object.values(import.meta.glob<HouseHistFile>('../data/rent-house-hist.json', { eager: true, import: 'default' }));
const T: KokType[] = ['v', 'o', 'a'];

let cache: { from: string; to: string; d: Record<string, Partial<Record<KokType, KokHist>>> } | null = null;
export function kokIndex() {
  if (cache) return cache;
  const d: Record<string, Partial<Record<KokType, KokHist>>> = {};
  let from = '', to = '';
  for (const file of buildingFiles()) {
    const g = buildingRows(file)!;
    const [sido, sgg] = file.split('__');
    const span = monthIndex(g.from, g.to), min = span - KOK.MONTHS + 1;
    if (!to || g.to > to) { to = g.to; }
    const acc = new Map<string, HistAcc>();
    for (const r of g.rows) {
      const t = T[r[4]];
      const key = `${r[1]}|${t}`;
      let a = acc.get(key);
      for (const u of r[8]) for (let i = 1; i + 2 < u.length; i += 3) {
        if (u[i] < min) continue;
        if (!a) { a = new HistAcc(); acc.set(key, a); }
        a.add(u[i + 1], u[i + 2]);
      }
    }
    for (const [key, a] of acc) {
      const [dong, t] = key.split('|');
      const c = dongCode(sido, sgg, dong);
      if (!c || a.empty) continue;
      (d[c] ??= {})[t as KokType] = a.out();
    }
  }
  for (const h of houseFiles) for (const [k, hist] of Object.entries(h.d)) {
    const [sido, sgg, dong] = k.split('|');
    const c = dong ? dongCode(sido, sgg, dong) : null;
    if (c) (d[c] ??= {}).h = houseHistOf(h.v, hist);
  }
  if (to) { const y = Number(to.slice(0, 4)), m = Number(to.slice(5, 7)) - (KOK.MONTHS - 1); const yy = m <= 0 ? y - 1 : y, mm = m <= 0 ? m + 12 : m; from = `${yy}-${String(mm).padStart(2, '0')}`; }
  cache = { from, to, d };
  return cache;
}
export const HAS_HOUSE_HIST = houseFiles.length > 0;

/** 수도권 동 중간값(동 페이지 비교 기준, 거래 10건 이상인 동의 중위값들의 가운데) */
const midOf = (xs: number[]) => { const s = xs.filter((x) => Number.isFinite(x)).sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : null; };
type TK = 'villa' | 'officetel' | 'apt' | 'house';
const dongAreas = stats.areas.filter((a) => a.dong);
export function capitalMid(t: TK) {
  const ok = (a: RentArea) => a.byType[t];
  return {
    j: midOf(dongAreas.filter((a) => (ok(a)?.jeonse?.n ?? 0) >= 10).map((a) => ok(a)!.jeonse!.median)),
    w: midOf(dongAreas.filter((a) => (ok(a)?.wolse?.n ?? 0) >= 10).map((a) => ok(a)!.wolse!.monthly.median)),
    by: midOf(dongAreas.map((a) => ok(a)?.buildYearMedian ?? NaN)),
  };
}
export const KOK_PAGES = DONG_PAGES;
export const kokPath = (sido?: string, sg?: string, dong?: string | null) => `/kok/${sido ? `${sido}/` : ''}${sg ? `${sg}/` : ''}${dong ? `${encodeURIComponent(dong)}/` : ''}`;

/** 동 페이지 '옆 동네': 동 칸 가운데가 가까운 순 4곳(사실 거리만, 순위 아님). compareIndex는 한 번만 만든다 */
let cmpRows: ReturnType<typeof compareIndex>['d'] | null = null;
export const cmpRow = (code: string | null) => { cmpRows ??= compareIndex().d; return code ? cmpRows.find((r) => r[0] === code) ?? null : null; };
export function neighbors(code: string | null, n = 4) {
  cmpRows ??= compareIndex().d;
  const me = cmpRow(code); const c = me?.[9] as [number, number] | null | undefined;
  if (!c) return [];
  const kx = Math.cos((c[0] * Math.PI) / 180);
  return cmpRows.filter((r) => r[0] !== code && r[9]).map((r) => { const p = r[9] as [number, number]; return { r, d: Math.hypot(p[0] - c[0], (p[1] - c[1]) * kx) * 111 }; })
    .sort((a, b) => a.d - b.d).slice(0, n);
}

/** 동 화면 맨 위 지역 줄(2026-12-04 설계도 6단계 '판 맨 위 통일': 지역 줄 → 제목 → 답). 동네 화면엔 시·도·시·군·구 화면이 없어서
 *  시·도·시·군·구를 고르면 그 안 첫 동(가나다순) 동 화면으로, '전체'는 첫 화면 동네 지도로 간다 */
export function kokPlace(sido: string, sg: string, dong: string) {
  const ko = (x: string, y: string) => x.localeCompare(y, 'ko');
  const pages = KOK_PAGES.filter((a) => a.dong);
  const first = (f: (a: (typeof pages)[number]) => boolean) => pages.filter(f).sort((x, y) => ko(x.dong!, y.dong!))[0];
  const short = (s: string) => SIDO[s as SidoSlug].aliases[0];
  const sidos = [...new Set(pages.map((a) => a.sido))];
  const sggs = [...new Map(pages.filter((a) => a.sido === sido).map((a) => [a.sigungu, a.sigunguName])).entries()].sort((x, y) => ko(x[1], y[1]));
  const dongs = pages.filter((a) => a.sido === sido && a.sigungu === sg).sort((x, y) => ko(x.dong!, y.dong!));
  const sgName = sggs.find(([k]) => k === sg)?.[1] ?? sg;
  const home = { label: '동네 지도로', href: '/' };
  return [
    { label: short(sido), items: sidos.map((s) => { const a = first((x) => x.sido === s); return { label: short(s), href: a ? kokPath(a.sido, a.sigungu, a.dong) : '/' }; }), all: home },
    { label: sgName, items: sggs.map(([k, n]) => { const a = first((x) => x.sido === sido && x.sigungu === k); return { label: n, href: a ? kokPath(sido, k, a.dong) : '/' }; }), all: home },
    { label: dong, items: dongs.map((a) => ({ label: a.dong!, href: kokPath(sido, sg, a.dong) })), all: home },
  ];
}
