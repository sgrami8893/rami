// 합친 동네 지도의 층 묶음(설계도 0-2, 2026-12-07 사용자 승인 '칩 줄 A: 한 줄, 묶음을 누르면 ‹ 묶음 · 층 · 조건').
// 첫 화면 칩 줄(explore.ts)과 옛 생활 지도 6종의 칩 줄(LifeChips.astro)이 같이 쓴다. 층은 두 가지:
//  - lay: 첫 화면 지도의 이름표 층(역까지·출근·공원·천) → 그 자리에서 바뀜, 주소는 /?v=
//  - tool: 장소 핀 층(약국·병원…) → 옛 주소 그대로(/pharmacy/ 등, 검색으로 들어오는 길)
// 소식 묶음·응급실·유치원 같은 새 층은 만들어질 때 여기에 한 줄씩 더한다(없는 층의 칩은 두지 않음).
export type MapLayer = { k: string; label: string; lay?: string; tool?: string };
export type MapGroup = { k: string; label: string; layers: MapLayer[] };
export const TOOL_ROOT: Record<string, string> = { pharmacy: '/pharmacy/', clinic: '/clinic/', sports: '/sports/', parking: '/parking/', toilet: '/toilet/', childcare: '/childcare/' };
export const MAP_GROUPS: MapGroup[] = [
  { k: 'see', label: '한눈에', layers: [{ k: 'a', label: '두드러진 점', lay: 'a' }] },
  { k: 'go', label: '오가기', layers: [{ k: 'st', label: '역까지', lay: 'st' }, { k: 'hub', label: '출근', lay: 'hub' }] },
  { k: 'sick', label: '아플 때', layers: [{ k: 'pharmacy', label: '약국', tool: 'pharmacy' }, { k: 'clinic', label: '병원', tool: 'clinic' }] },
  { k: 'kid', label: '아이', layers: [{ k: 'childcare', label: '어린이집', tool: 'childcare' }] },
  { k: 'walk', label: '산책·운동', layers: [{ k: 'gr', label: '공원·천', lay: 'gr' }, { k: 'sports', label: '체육관', tool: 'sports' }] },
  { k: 'park', label: '주차·화장실', layers: [{ k: 'parking', label: '주차장', tool: 'parking' }, { k: 'toilet', label: '화장실', tool: 'toilet' }] },
  // 소식(6단계): 동 화면에서만(이 동 새 계약 + '○○구 어디서나' 구 단위 소식). 첫 화면엔 아직 층이 없어 칩을 두지 않는다
  { k: 'news', label: '소식', layers: [] },
];
export const groupOfTool = (tool: string) => MAP_GROUPS.find((g) => g.layers.some((l) => l.tool === tool)) ?? null;
export const groupOfLay = (lay: string) => MAP_GROUPS.find((g) => g.layers.some((l) => l.lay === lay)) ?? null;
/** 첫 화면에서 그 층을 여는 주소(두드러진 점은 그냥 /) */
export const layHref = (lay: string) => (lay === 'a' ? '/' : `/?v=${lay}`);
