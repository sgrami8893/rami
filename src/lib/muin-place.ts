// 무인발급기 위치 줄(2026-12-01 전체 점검: 전월세·주차장 지도엔 있는 '지역 줄'이 발급기 지도에만 없었다).
// 주차장 parkingPlace와 같은 모양(시·도 › 시·군·구 › 동). 동은 따로 화면이 있는 동(기기 5곳 이상)만.
// 지도를 움직이면 가운데 동 화면으로 따라가는 기능(map/pins.ts sync)도 이 줄의 동 목록을 읽는다.
import type { PlaceLevel } from '../components/v2/PlaceBar.astro';
import type { SidoSlug } from '../../scripts/lib/regions.ts';
import { stats, sidoShort, regionPath } from './data.ts';
import { dongPagesIn, dongPath } from './dongs.ts';

const SIDOS = (['seoul', 'gyeonggi', 'incheon'] as SidoSlug[]).filter((s) => stats.some((x) => x.sido === s));
const n = (x: number) => x.toLocaleString('ko-KR');

export function muinPlace(sido?: SidoSlug, sg?: string | null, dong?: string | null): PlaceLevel[] {
  const out: PlaceLevel[] = [{ label: sido ? sidoShort(sido) : '수도권 전체', items: SIDOS.map((s) => ({ label: sidoShort(s), href: regionPath(s) })), all: { label: '발급기 전체', href: '/muin/' } }];
  if (!sido) return out;
  const sggs = stats.filter((x) => x.sido === sido).sort((a, b) => a.sigunguName.localeCompare(b.sigunguName, 'ko'));
  const cur = sg ? sggs.find((x) => x.sigungu === sg) : undefined;
  out.push({ label: cur?.sigunguName ?? '시·군·구', items: sggs.map((x) => ({ label: x.sigunguName, href: regionPath(sido, x.sigungu), meta: n(x.total) })), all: { label: `${sidoShort(sido)} 전체`, href: regionPath(sido) } });
  if (!sg || !cur) return out;
  const ds = dongPagesIn(sido, sg).map((d) => d.dong).sort((a, b) => a.localeCompare(b, 'ko'));
  if (ds.length < 2) return out;
  out.push({ label: dong ?? '동', items: ds.map((d) => ({ label: d, href: dongPath(sido, sg, d), meta: cur.byDong[d] ? n(cur.byDong[d]) : undefined })), all: { label: `${cur.sigunguName} 전체`, href: regionPath(sido, sg) } });
  return out;
}
