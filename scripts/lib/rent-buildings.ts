// 건물별 전월세 이력(2026-11-26, kgeop.go.kr 같은 정부 공개 방식을 따름).
// 저장하는 것: 시·군·구 slug, 법정동, 지번, 건물명, 유형, 건축년도, 건물 좌표(주소정보 DB), 전용면적별 [계약 연월, 보증금, 월세].
// 저장하지 않는 것: 층·동·호, 계약일(일), 계약기간, 건별 갱신 여부·종전 금액. 위험·안전 판정 없음.
// 갱신 인상률(2026-12-01)은 건물 단위 요약만 맨 끝 칸에 붙인다(전세 갱신 RENEW_BLD_MIN건 이상인 건물만).
// 파일: src/data/rent-buildings/{sido}.json (시·도별로 나눠 깃허브 웹 업로드 25MB 한도 안에 둔다)
import { regionOfDeal } from './rent-lawd.ts';
import { lastMonths, renewChanges, changeDist, RENEW_BLD_MIN, type Deal } from './rent.ts';
import { placeKey } from './juso-geo.ts';
import type { SidoSlug } from './regions.ts';

/** 최근 몇 개월 이력을 남길지(정부 사이트 '최근 3년'에 맞춤) */
export const BUILDING_MONTHS = 36;
/** 면적 하나: [전용면적㎡(소수 1자리), 월 순번, 보증금, 월세, 월 순번, 보증금, 월세, …] (월 순번 = from부터 센 달 수, 0부터) */
export type Unit = number[];
/** 건물 한 곳: [시군구 slug, 법정동, 지번, 건물명, 유형(0 빌라·1 오피스텔), 건축년도(0=모름), 위도|null, 경도|null, 면적들] */
/** 유형: 0 빌라, 1 오피스텔, 2 아파트 */
/** 맨 끝(선택, 2026-12-01) 전세 갱신 요약: [건수, 보증금 변화율 중위(%), 그대로 건수, 5% 넘게 오른 건수, 내린 건수] */
export type RenewSummary = [number, number, number, number, number];
export type BuildingRow = [string, string, string, string, 0 | 1 | 2, number, number | null, number | null, Unit[], RenewSummary?];
export interface BuildingFile { v: 1; sido: SidoSlug; from: string; to: string; generatedAt: string; isMock: boolean; b: BuildingRow[] }

export const monthIndex = (from: string, ym: string) => (Number(ym.slice(0, 4)) - Number(from.slice(0, 4))) * 12 + Number(ym.slice(5, 7)) - Number(from.slice(5, 7));
const mode = <T>(xs: T[]) => { const m = new Map<T, number>(); let best: T | undefined, bn = 0; for (const x of xs) { const n = (m.get(x) ?? 0) + 1; m.set(x, n); if (n > bn) { bn = n; best = x; } } return best; };

/** 실거래에서 좌표를 찾아야 할 지번 키 목록 */
export function neededPlaces(deals: Deal[]) {
  const s = new Set<string>();
  for (const d of deals) if (d.jibun) s.add(placeKey(d.code, d.dong, d.jibun));
  return s;
}

export function buildBuildings(all: Deal[], coord: (code: string, dong: string, jibun: string) => [number, number] | null, { months = BUILDING_MONTHS, isMock = false, now = new Date() } = {}) {
  const { from, to, deals } = lastMonths(all, months, now);
  const groups = new Map<string, { sido: SidoSlug; slug: string; ds: Deal[] }>();
  let noJibun = 0, unknown = 0, house = 0;
  for (const d of deals) {
    if (d.type === 'house') { house++; continue; } // 원룸·다가구는 건물별 이력 없음(지번 일부 비공개)
    if (!d.jibun) { noJibun++; continue; }
    const r = regionOfDeal(d.code, d.dong);
    if (!r) { unknown++; continue; }
    const k = `${r.sido}/${r.sigungu}/${d.dong}/${d.jibun}/${d.type}`;
    const g = groups.get(k) ?? { sido: r.sido, slug: r.sigungu, ds: [] };
    g.ds.push(d); groups.set(k, g);
  }
  const files = new Map<SidoSlug, BuildingFile>();
  let located = 0, renewBuildings = 0;
  for (const { sido, slug, ds } of groups.values()) {
    const d0 = ds[0];
    const name = mode(ds.map((d) => d.bname ?? '').filter(Boolean)) ?? '';
    const by = mode(ds.map((d) => d.buildYear).filter((x): x is number => x !== null)) ?? 0;
    const ll = mode(ds.map((d) => coord(d.code, d.dong, d.jibun!)).filter(Boolean).map((x) => x!.join(',')));
    const [lat, lng] = ll ? ll.split(',').map(Number) : [null, null];
    if (ll) located++;
    const units = new Map<number, Deal[]>();
    for (const d of ds) { const a = Math.round(d.area * 10) / 10; const u = units.get(a); if (u) u.push(d); else units.set(a, [d]); }
    const u: Unit[] = [...units.entries()].sort((a, b) => a[0] - b[0]).map(([a, xs]) =>
      [a, ...xs.sort((x, y) => x.ym.localeCompare(y.ym) || x.deposit - y.deposit).flatMap((x) => [monthIndex(from, x.ym), x.deposit, x.monthly])]);
    const f = files.get(sido) ?? { v: 1, sido, from, to, generatedAt: new Date().toISOString(), isMock, b: [] };
    const row: BuildingRow = [slug, d0.dong, d0.jibun!, name, d0.type === 'villa' ? 0 : d0.type === 'officetel' ? 1 : 2, by, lat, lng, u];
    const rj = changeDist(renewChanges(ds).j, RENEW_BLD_MIN);
    if (rj) { row.push([rj.n, rj.median, rj.same, rj.over5, rj.down]); renewBuildings++; }
    f.b.push(row);
    files.set(sido, f);
  }
  for (const f of files.values()) f.b.sort((a, b) => `${a[0]}/${a[1]}/${a[2]}`.localeCompare(`${b[0]}/${b[1]}/${b[2]}`, 'ko'));
  return { from, to, files: [...files.values()], buildings: groups.size, located, deals: deals.length - noJibun - unknown - house, noJibun, unknown, renewBuildings };
}

/** 지난번 건물 파일의 좌표로 찾기(2026-11-27, 자동 갱신용). 주소정보 DB가 없는 곳(GitHub Actions)에서도
 *  이미 좌표를 찾은 건물은 그대로 쓰고, 새로 나타난 건물만 좌표 없이 남는다(PC에서 다시 돌리면 채워짐). */
//  파일은 하나씩 add()로 넣고 버린다(건물 파일 전체를 메모리에 들고 있지 않게)
export function prevCoords(files: Pick<BuildingFile, 'sido' | 'b'>[] = []) {
  const m = new Map<string, [number, number]>();
  const add = (f: Pick<BuildingFile, 'sido' | 'b'>) => { for (const r of f.b) if (r[6] !== null && r[7] !== null) m.set(`${f.sido}|${r[0]}|${r[1]}|${r[2]}`, [r[6], r[7]]); };
  files.forEach(add);
  return {
    add,
    get size() { return m.size; },
    lookup(code: string, dong: string, jibun: string): [number, number] | null {
      const r = regionOfDeal(code, dong);
      return r ? m.get(`${r.sido}|${r.sigungu}|${dong}|${jibun}`) ?? null : null;
    },
  };
}
