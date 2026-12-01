// 첫 화면 '동네 둘러보기 지도'(2026-12-01 사용자 '전월세 정보는 전월세 눌렀을 때만, 메인은 지도로 컨텐츠 구성, 확대하면 전월세 가지 말고').
// 줌만으로 수도권(시·군·구 카드) → 시·군·구(동 카드) → 동(시장·공원·볼거리·축제 핀). 모든 동네를 같은 방식으로, 순위·판정 없음.
// 시·군·구 카드: 이번 달 축제가 있으면 그 이름, 없으면 가장 큰 시장(점포 수), 그다음 넓은 공원. 동 카드: 동 페이지와 같은 소개 한 줄(introLine).
import type { TourRow } from '../../scripts/lib/tour.ts';
import { introLine } from '../../scripts/lib/tour.ts';
import { KOK_PAGES, kokPath } from './kok.ts';
import { DONG_PAGES, rentPath, stats } from './rent.ts';
import { fileOf } from './rent-geo.ts';

type Geo = { features: { properties: Record<string, unknown> }[] };
const emd = import.meta.glob<Geo>('../data/geo/emd/*.json', { eager: true, import: 'default' });
const sgg = import.meta.glob<Geo>('../data/geo/sgg.json', { eager: true, import: 'default' });
const tour = import.meta.glob<{ default: { rows: TourRow[] } }>('../data/life/tour.json', { eager: true });
const rows = Object.values(tour)[0]?.default.rows ?? [];
const kst = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
const monthEnd = `${kst.slice(0, 8)}31`;
const GRAVE = /묘|추모|납골|봉안|장례/;
const clean = (n: string) => n.replace(/\s*\([^)]*\)\s*/g, ' ').trim();
const stores = (r: TourRow) => Number(/점포\s*([\d,]+)/.exec(r.sub ?? '')?.[1]?.replace(/,/g, '') ?? 0);
const festNow = (r: TourRow) => r.k === 'fest' && (r.s ?? '') <= monthEnd && (r.e ?? r.s ?? '') >= kst && !(r.s && r.e && (Date.parse(r.e) - Date.parse(r.s)) / 864e5 > 60);

/** 시·군·구 5자리 코드(법정동 코드 앞자리)마다 대표 한 줄 */
function topOf(list: TourRow[]): string | null {
  const f = list.filter(festNow).sort((a, b) => (a.s ?? '').localeCompare(b.s ?? ''))[0];
  if (f) return `${Number(kst.slice(5, 7))}월 축제 · ${clean(f.n)}`;
  const m = list.filter((r) => r.k === 'market').sort((a, b) => stores(b) - stores(a))[0];
  if (m) return clean(m.n);
  const p = list.filter((r) => r.k === 'park' && !GRAVE.test(r.n)).sort((a, b) => Number(b.s ?? 0) - Number(a.s ?? 0))[0];
  return p ? clean(p.n) : null;
}

export function exploreIndex() {
  const bySg = new Map<string, TourRow[]>(), byD = new Map<string, TourRow[]>();
  for (const r of rows) { bySg.set(r.d.slice(0, 5), [...(bySg.get(r.d.slice(0, 5)) ?? []), r]); byD.set(r.d, [...(byD.get(r.d) ?? []), r]); }
  const kok = new Set(KOK_PAGES.map((a) => `${fileOf(a.sido, a.sigungu)}|${a.dong}`));
  const rent = new Set(DONG_PAGES.map((a) => `${fileOf(a.sido, a.sigungu)}|${a.dong}`));
  const sgCode = new Map<string, string>(); // 파일 → 5자리
  const dong: [number, number, string, string | null, string | null, string | null, string][] = [];
  for (const [p, g] of Object.entries(emd)) {
    const file = p.split('/').pop()!.replace(/\.json$/, '');
    const [sido, sg] = file.split('__');
    for (const f of g.features) {
      const { k, c, l } = f.properties as { k: string; c: string; l: [number, number] };
      if (!k || !l) continue;
      if (c) sgCode.set(file, c.slice(0, 5));
      const key = `${file}|${k}`;
      const intro = introLine(byD.get(c) ?? [])?.replace(/ 있는 동네예요\.$/, '').replace(/(이|가)$/, '').replace(/(과|와) /, ' · ') ?? null;
      dong.push([l[0], l[1], k, intro, kok.has(key) ? kokPath(sido, sg, k) : null, rent.has(key) ? rentPath(sido as never, sg, k) : null, file]);
    }
  }
  const sgOut: [number, number, string, string | null, string][] = [];
  for (const g of Object.values(sgg)) for (const f of g.features) {
    const { sido, slug, l } = f.properties as { sido: string; slug: string; l: [number, number] };
    const nm = stats.areas.find((a) => a.dong === null && a.sido === sido && a.sigungu === slug)?.sigunguName;
    const file = fileOf(sido, slug);
    const code = sgCode.get(file);
    sgOut.push([l[0], l[1], nm ?? slug, code ? topOf(bySg.get(code) ?? []) : null, file]);
  }
  return { sgg: sgOut, dong };
}
/** 동 단계 핀: [위도, 경도, 이름, 종류, 한 줄(점포 수·날짜), 시작, 끝]. 지난 축제·묘지 공원은 뺀다 */
export function explorePins() {
  const long = (r: TourRow) => !!r.s && !!r.e && (Date.parse(r.e) - Date.parse(r.s)) / 864e5 > 60; // 1년 내내 하는 상설 공연은 축제 핀에서 뺀다(MonthFest와 같은 기준)
  return rows.filter((r) => !(r.k === 'fest' && ((r.e ?? r.s ?? '') < kst || long(r))) && !(r.k === 'park' && GRAVE.test(r.n)))
    .map((r) => [Math.round(r.lat * 1e5) / 1e5, Math.round(r.lng * 1e5) / 1e5, clean(r.n), r.k, r.k === 'fest' ? '' : r.k === 'market' ? (r.sub ?? '') : (r.sub ?? ''), r.s ?? '', r.e ?? '']);
}
