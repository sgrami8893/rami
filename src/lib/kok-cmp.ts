// 이사 준비하는 사람의 '담은 동네 나란히'(2026-12-03 사용자 A2안 '줄 누르면 지도'): 동 화면에 있는 생활 숫자를 동끼리 같은 잣대로 나란히 보려고,
// 비교 화면을 열 때만 받는 작은 색인(/geo/kok-cmp.json)을 만든다. 지도에 이을 곳(역 막차·밤 소아과·천·공원)은 좌표까지.
// 동 화면과 같은 계산을 쓴다(lastOf·kidsNight·greenOf·lifeOf). 판정·점수 없음, 사실 숫자만.
//   d[코드] = { y: 20~30대 %, k: 0~9세 %, lt: [평일 막차 분, 역, 노선, 가는 쪽 끝 역] | null, nt: [밤 소아과, km, 여는 시간, 위도, 경도] | null,
//              g: [천·공원, 위도, 경도, 걸어서 분] | null, cv: [편의점, 코인빨래방, 헬스장, 따릉이] 걸어서 5분 안 집 몫 %(집 10곳 미만·자료 없음 null), ph: 약국 화면 주소 | null }
import { stats } from './rent.ts';
import { dongCode, dongCenter } from './move.ts';
import { lifeOf } from './life.ts';
import { lastOf } from './lasttrain.ts';
import { kidsNight, shareIn } from './shops.ts';
import { walkOf } from './tour.ts';
import { greenOf } from './kok-more.ts';
import { buildingRows } from './rent-buildings.ts';
import { fileOf } from './rent-geo.ts';
import { PHARM, pharmPath } from './life-places.ts';
import type { SidoSlug } from '../../scripts/lib/regions.ts';

type Cmp = { y: number | null; k: number | null; lt: [number, string, string, string?] | null; nt: [string, number, string | null, number, number] | null; g: [string, number, number, number] | null; cv: (number | null)[]; ph: string | null };
let cache: { d: Record<string, Cmp> } | null = null;
export function kokCmp() {
  if (cache) return cache;
  const d: Record<string, Cmp> = {};
  const phSg = new Set(PHARM.map((p) => `${p.sido}|${p.sg}`));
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
      lt: lt ? [lt.wk, lt.st, lt.line, lt.term] : null, // 어느 방향 막차인지(2026-12-03 버그 49: 옆 역끼리 19분 차이 — 방향이 달랐다)
      nt: nt ? [nt.n, nt.km, nt.hours, nt.lat, nt.lng] : null,
      g: g ? [g.n, g.lat, g.lng, g.min] : null,
      cv: (['conv', 'laundry', 'gym'] as const).map((k) => shareIn(homes, k, 5)),
      ph: phSg.has(`${a.sido}|${a.sigungu}`) ? `${pharmPath(a.sido as SidoSlug, a.sigungu)}#${encodeURIComponent(a.dong)}` : null,
    };
  }
  cache = { d };
  return cache;
}
