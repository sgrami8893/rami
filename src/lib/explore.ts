// 첫 화면 '동네 알아 가기 지도'(2026-12-02 사용자 D안: '메인만의 얼굴', 동마다 좋은 점 한 줄, 가격 없음).
// 시·군·구: 이름 + 이번 달 축제가 있으면 'N월 축제'. 동: 걸어서 15분 안 이번 달 축제, 없으면 공원·볼거리 하나.
// 전통시장은 쓰지 않는다(2026-12-02 사용자 '시장은 빼자'). 모든 동네 같은 방식, 순위·판정 없음.
import { tidyRow, type TourRow } from '../../scripts/lib/tour.ts';
import { walkOf } from './tour.ts';
import { KOK_PAGES, kokPath } from './kok.ts';
import { DONG_PAGES, rentPath, stats } from './rent.ts';
import { fileOf } from './rent-geo.ts';
import { liveCenter, dongCode } from './move.ts';
import { buildHomeTraits, buildHomeChips, type HomeT, type Chip } from './home-traits.ts';

type Geo = { features: { properties: Record<string, unknown> }[] };
const emd = import.meta.glob<Geo>('../data/geo/emd/*.json', { eager: true, import: 'default' });
const sgg = import.meta.glob<Geo>('../data/geo/sgg.json', { eager: true, import: 'default' });
const tour = import.meta.glob<{ default: { rows: TourRow[] } }>('../data/life/tour.json', { eager: true });
const rows = (Object.values(tour)[0]?.default.rows ?? []).filter((r) => r.k !== 'market' && r.k !== 'fest').map(tidyRow); // 축제도 뺌(2026-12-03 사용자)
const kst = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
const monthEnd = `${kst.slice(0, 8)}31`;
const MON = Number(kst.slice(5, 7));
const GRAVE = /묘|추모|납골|봉안|장례/;
const clean = (n: string) => n.replace(/\s*[\[(][^\])]*[\])]\s*/g, ' ').replace(/^(?:20\d\d년?|제\s?\d+회)\s*/g, '').replace(/[「」『』"“”]/g, '').replace(/\s+/g, ' ').trim();
// 좋은 점 한 줄에 쓸 이름: 공원·숲·산·천·호수·길·거리처럼 '걸어서 가 볼 곳'으로 읽히는 것만(가게·기관·동상 이름은 뺀다). 너무 짧은 이름('중앙')도 뺀다
const PLACE = /(공원|숲|산|천|강|호수|저수지|길|거리|광장|수목원|유원지|둘레길)$/;
const good = (r: TourRow) => (r.k === 'park' || r.k === 'sight' || (r.k as string) === 'water') && !GRAVE.test(r.n) && clean(r.n).length >= 3 && PLACE.test(clean(r.n)) && !/[A-Za-z]{3}/.test(r.n);
const short = (n: string, max = 14) => (n.length > max ? `${n.slice(0, max - 1)}…` : n);
const festNow = (r: TourRow) => r.k === 'fest' && (r.s ?? '') <= monthEnd && (r.e ?? r.s ?? '') >= kst && !(r.s && r.e && (Date.parse(r.e) - Date.parse(r.s)) / 864e5 > 60);

/** 동 한 줄(2026-12-02 사용자 '디자인 구려' → A안 글자만): 이번 달 축제 하나, 없으면 가까운 공원·볼거리 하나. 걸어서 15분 안 */
function dongLine(c: [number, number]): string | null {
  const near = walkOf(c);
  const f = near.find(festNow);
  if (f) return `${MON}월 ${short(clean(f.n), 12)}`;
  const p = near.find(good);
  return p ? short(clean(p.n)) : null;
}
/** 시·군·구 한 줄: 이번 달 축제가 있을 때만 'N월 축제'(이름은 동 단계에서). 공원 이름은 멀리서 반복돼 보여 뺐다 */
function sggLine(list: TourRow[]): string | null {
  return list.some(festNow) ? `${MON}월 축제` : null;
}

export function exploreIndex() {
  const bySg = new Map<string, TourRow[]>();
  for (const r of rows) bySg.set(r.d.slice(0, 5), [...(bySg.get(r.d.slice(0, 5)) ?? []), r]);
  const kok = new Set(KOK_PAGES.map((a) => `${fileOf(a.sido, a.sigungu)}|${a.dong}`));
  const rent = new Set(DONG_PAGES.map((a) => `${fileOf(a.sido, a.sigungu)}|${a.dong}`));
  const sgCode = new Map<string, string>();
  // [위도, 경도, 동 이름, 한 줄, 동네 화면 주소, 시·군·구 이름(찾기 칸에서 같은 이름 동 구별), 동 코드(담기), 두드러진 점(home-traits.ts), 칩 층 값(역까지·출근·공원·천)]
  const dong: [number, number, string, string | null, string | null, string, string | null, HomeT | null, Chip | null][] = [];
  const centers = new Map<string, [number, number]>();
  for (const [p, g] of Object.entries(emd)) for (const f of g.features) { const { c, l, k } = f.properties as { c: string; l: [number, number]; k: string }; if (c && l) centers.set(c, liveCenter(p.split('/').pop()!.replace(/\.json$/, ''), k, l)!); } // 큰 동은 집들 가운데(move.ts liveCenter, 동 화면과 같은 자리)
  const traits = buildHomeTraits(centers), chips = buildHomeChips(centers);
  const sgName = (sido: string, slug: string) => stats.areas.find((a) => a.dong === null && a.sido === sido && a.sigungu === slug)?.sigunguName ?? slug;
  for (const [p, g] of Object.entries(emd)) {
    const file = p.split('/').pop()!.replace(/\.json$/, '');
    const [sido, sg] = file.split('__');
    for (const f of g.features) {
      const { k, c, l } = f.properties as { k: string; c: string; l: [number, number] };
      if (!k || !l) continue;
      if (c) sgCode.set(file, c.slice(0, 5));
      // 같은 시·군·구에 같은 이름 동이 둘이면(화성 능동 41595103·41597101, 2026-12-03 버그 17) 동 화면과 같은 코드 하나만
      const pc = dongCode(sido, sg, k); if (c && pc && c !== pc) continue;
      const key = `${file}|${k}`;
      const href = kok.has(key) ? kokPath(sido, sg, k) : rent.has(key) ? rentPath(sido as never, sg, k) : null;
      const lc = liveCenter(file, k, l) ?? l; // 큰 동은 이름표도 집들 가운데에(2026-12-03 신림동 이름표가 서울대 옆 산 위였다)
      dong.push([lc[0], lc[1], k, dongLine(lc), href, sgName(sido, sg), c || null, (c && traits.get(c)) || null, (c && chips.get(c)) || null]);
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

/** 담은 곳 지도(/my/, 2026-12-02 사용자 C안 '지도에서 제대로'): 동 코드 → [위도, 경도, 동 이름, 좋은 점 한 줄, 동네 화면 주소, 시·군·구 이름, 경계 파일].
 *  담은 동네(dnkk:kok:cand:v1)는 동 코드만 저장하므로 이름·자리·경계 파일을 여기서 찾는다. 첫 화면과 같은 한 줄(dongLine), 가격 없음 */
export function myIndex() {
  const kok = new Set(KOK_PAGES.map((a) => `${fileOf(a.sido, a.sigungu)}|${a.dong}`));
  const rent = new Set(DONG_PAGES.map((a) => `${fileOf(a.sido, a.sigungu)}|${a.dong}`));
  const out: Record<string, [number, number, string, string | null, string | null, string, string]> = {};
  for (const [p, g] of Object.entries(emd)) {
    const file = p.split('/').pop()!.replace(/\.json$/, '');
    const [sido, sg] = file.split('__');
    const sgn = stats.areas.find((a) => a.dong === null && a.sido === sido && a.sigungu === sg)?.sigunguName ?? sg;
    for (const f of g.features) {
      const { k, c, l } = f.properties as { k: string; c: string; l: [number, number] };
      if (!k || !l || !c) continue;
      const key = `${file}|${k}`;
      out[c] = [l[0], l[1], k, dongLine(l), kok.has(key) ? kokPath(sido, sg, k) : rent.has(key) ? rentPath(sido as never, sg, k) : null, sgn, file];
    }
  }
  return out;
}
