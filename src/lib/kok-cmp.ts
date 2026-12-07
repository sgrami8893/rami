// 이사 준비하는 사람의 '담은 동네 나란히'(2026-12-03 사용자 A2안 '줄 누르면 지도'): 동 화면에 있는 생활 숫자를 동끼리 같은 잣대로 나란히 보려고,
// 비교 화면을 열 때만 받는 작은 색인(/geo/kok-cmp.json)을 만든다. 지도에 이을 곳(역 막차·밤 소아과·천·공원)은 좌표까지.
// 동 화면과 같은 계산을 쓴다(lastOf·kidsNight·greenOf·lifeOf). 판정·점수 없음, 사실 숫자만.
//   d[코드] = { y: 20~30대 %, k: 0~9세 %, lt: 집 앞 역 막차 [평일 분, 역, 노선, 가는 쪽 끝 역, 반대쪽 분 | null, 반대쪽 끝 역 | null] | null,
//              nt: [밤 소아과, km, 여는 시간, 위도, 경도] | null, g: [천·공원, 위도, 경도, 걸어서 분] | null, cv: [코인빨래방] 걸어서 5분 안 집 몫 %(집 10곳 미만·자료 없음 null) }
// 편의점·헬스장(어디나 있는 것)·약국 '지금 여는 곳'(세 동 같은 글)은 뺐다(2026-12-07 사용자 전체 점검 결정 3번 추천대로, src/lib/common.ts)
import { stats } from './rent.ts';
import { dongCode, dongCenter } from './move.ts';
import { lifeOf, LIFE_BASIS } from './life.ts';
import { lastOf } from './lasttrain.ts';
import { kidsNight, shareIn } from './shops.ts';
import { walkOf } from './tour.ts';
import { greenOf } from './kok-more.ts';
import { buildingRows } from './rent-buildings.ts';
import { fileOf } from './rent-geo.ts';

type Cmp = { y: number | null; k: number | null; lt: [number, string, string, string, number | null, string | null] | null; nt: [string, number, string | null, number, number] | null; g: [string, number, number, number] | null; cv: (number | null)[] };
let cache: { d: Record<string, Cmp>; ym: string | null } | null = null;
export function kokCmp() {
  if (cache) return cache;
  const d: Record<string, Cmp> = {};
  const homesOf = new Map<string, Map<string, [number, number][]>>();
  for (const a of stats.areas) {
    if (a.dong === null) continue;
    const c = dongCode(a.sido, a.sigungu, a.dong);
    if (!c || d[c]) continue;
    const ll = dongCenter(a.sido, a.sigungu, a.dong);
    const file = fileOf(a.sido, a.sigungu);
    if (!homesOf.has(file)) {
      const m = new Map<string, [number, number][]>();
      for (const r of buildingRows(file)?.rows ?? []) if (r[6] && r[7]) (m.get(r[1]) ?? m.set(r[1], []).get(r[1])!).push([r[6] as number, r[7] as number]);
      homesOf.set(file, m);
    }
    const homes = homesOf.get(file)!.get(a.dong) ?? [];
    const life = lifeOf(c), lt = lastOf(ll);
    const nt = kidsNight(homes.length >= 10 ? [homes.reduce((s, h) => s + h[0], 0) / homes.length, homes.reduce((s, h) => s + h[1], 0) / homes.length] : ll);
    const g = greenOf(walkOf(ll));
    d[c] = {
      y: life?.young ?? null, k: life?.kids ?? null,
      lt: lt ? [lt.wk, lt.st, lt.line, lt.term, lt.back?.wk ?? null, lt.back?.term ?? null] : null, // 두 방향 모두(2026-12-03 버그 49: 옆 역끼리 19분 차이 — 방향이 달랐다, 2026-12-07 결정 2)
      nt: nt ? [nt.n, nt.km, nt.hours, nt.lat, nt.lng] : null,
      g: g ? [g.n, g.lat, g.lng, g.min] : null,
      cv: [shareIn(homes, 'laundry', 5)],
    };
  }
  cache = { d, ym: LIFE_BASIS.age }; // 20~30대·아이 비율의 주민등록 달(2026-12-07 전체 점검 C-1: 나란히 칸에 기준 달이 없었다)
  return cache;
}
