// 첫 화면 '동네 알아 가기 지도'(2026-12-02 사용자 D안: '메인만의 얼굴', 동마다 좋은 점 한 줄, 가격 없음).
// 시·군·구 카드: 이번 달 축제가 있으면 그 이름, 없으면 넓은 공원. 동 카드: 걸어서 15분 안 이번 달 축제·공원·볼거리 두 가지.
// 전통시장은 쓰지 않는다(2026-12-02 사용자 '시장은 빼자'). 모든 동네 같은 방식, 순위·판정 없음.
import type { TourRow } from '../../scripts/lib/tour.ts';
import { walkOf } from './tour.ts';
import { KOK_PAGES, kokPath } from './kok.ts';
import { DONG_PAGES, rentPath, stats } from './rent.ts';
import { fileOf } from './rent-geo.ts';

type Geo = { features: { properties: Record<string, unknown> }[] };
const emd = import.meta.glob<Geo>('../data/geo/emd/*.json', { eager: true, import: 'default' });
const sgg = import.meta.glob<Geo>('../data/geo/sgg.json', { eager: true, import: 'default' });
const tour = import.meta.glob<{ default: { rows: TourRow[] } }>('../data/life/tour.json', { eager: true });
const rows = (Object.values(tour)[0]?.default.rows ?? []).filter((r) => r.k !== 'market');
const kst = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
const monthEnd = `${kst.slice(0, 8)}31`;
const MON = Number(kst.slice(5, 7));
const GRAVE = /묘|추모|납골|봉안|장례/;
const clean = (n: string) => n.replace(/\s*[\[(][^\])]*[\])]\s*/g, ' ').replace(/^(?:20\d\d년?|제\s?\d+회)\s*/g, '').replace(/[「」『』"“”]/g, '').replace(/\s+/g, ' ').trim();
// 좋은 점 한 줄에 쓸 이름: 공원·숲·산·천·호수·길·거리처럼 '걸어서 가 볼 곳'으로 읽히는 것만(가게·기관·동상 이름은 뺀다). 너무 짧은 이름('중앙')도 뺀다
const PLACE = /(공원|숲|산|천|강|호수|저수지|길|거리|광장|수목원|유원지|둘레길)$/;
const good = (r: TourRow) => (r.k === 'park' || r.k === 'sight' || (r.k as string) === 'water') && !GRAVE.test(r.n) && clean(r.n).length >= 3 && PLACE.test(clean(r.n)) && !/[A-Za-z]{3}/.test(r.n);
const stem = (n: string) => clean(n).replace(/\s/g, '').replace(/(근린|체육|어린이|문화|역사|도시자연)?공원$/, '');
const short = (n: string, max = 14) => (n.length > max ? `${n.slice(0, max - 1)}…` : n);
const festNow = (r: TourRow) => r.k === 'fest' && (r.s ?? '') <= monthEnd && (r.e ?? r.s ?? '') >= kst && !(r.s && r.e && (Date.parse(r.e) - Date.parse(r.s)) / 864e5 > 60);
const area = (r: TourRow) => Number(r.s ?? 0);

/** 동 한 줄: 이번 달 축제 하나 + 공원·볼거리 하나(가까운 것). 둘 다 걸어서 15분 안 */
function dongLine(c: [number, number]): string | null {
  const near = walkOf(c);
  const f = near.find(festNow);
  const p = near.find(good);
  const out: string[] = [];
  if (f) out.push(`${MON}월 ${short(clean(f.n), 12)}`);
  if (p) out.push(short(clean(p.n)));
  if (!f && p) { const q = near.find((r) => r !== p && good(r) && !stem(r.n).includes(stem(p.n)) && !stem(p.n).includes(stem(r.n))); if (q) out.push(short(clean(q.n))); }
  return out.length ? out.slice(0, 2).join(' · ') : null;
}
function sggLine(list: TourRow[]): string | null {
  const f = list.filter(festNow).sort((a, b) => (a.s ?? '').localeCompare(b.s ?? ''))[0];
  if (f) return `${MON}월 축제 · ${short(clean(f.n), 14)}`;
  const p = list.filter((r) => r.k === 'park' && good(r)).sort((a, b) => area(b) - area(a))[0];
  return p ? short(clean(p.n)) : null;
}

export function exploreIndex() {
  const bySg = new Map<string, TourRow[]>();
  for (const r of rows) bySg.set(r.d.slice(0, 5), [...(bySg.get(r.d.slice(0, 5)) ?? []), r]);
  const kok = new Set(KOK_PAGES.map((a) => `${fileOf(a.sido, a.sigungu)}|${a.dong}`));
  const rent = new Set(DONG_PAGES.map((a) => `${fileOf(a.sido, a.sigungu)}|${a.dong}`));
  const sgCode = new Map<string, string>();
  // [위도, 경도, 동 이름, 한 줄, 동네 화면 주소]
  const dong: [number, number, string, string | null, string | null][] = [];
  for (const [p, g] of Object.entries(emd)) {
    const file = p.split('/').pop()!.replace(/\.json$/, '');
    const [sido, sg] = file.split('__');
    for (const f of g.features) {
      const { k, c, l } = f.properties as { k: string; c: string; l: [number, number] };
      if (!k || !l) continue;
      if (c) sgCode.set(file, c.slice(0, 5));
      const key = `${file}|${k}`;
      const href = kok.has(key) ? kokPath(sido, sg, k) : rent.has(key) ? rentPath(sido as never, sg, k) : null;
      dong.push([l[0], l[1], k, dongLine(l), href]);
    }
  }
  // [위도, 경도, 시·군·구 이름, 한 줄]
  const sgOut: [number, number, string, string | null][] = [];
  for (const g of Object.values(sgg)) for (const f of g.features) {
    const { sido, slug, l } = f.properties as { sido: string; slug: string; l: [number, number] };
    const nm = stats.areas.find((a) => a.dong === null && a.sido === sido && a.sigungu === slug)?.sigunguName;
    const code = sgCode.get(fileOf(sido, slug));
    sgOut.push([l[0], l[1], nm ?? slug, code ? sggLine(bySg.get(code) ?? []) : null]);
  }
  return { sgg: sgOut, dong };
}
