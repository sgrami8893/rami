// 합친 동네 지도의 층 묶음(설계도 0-2, 2026-12-07 사용자 승인 '칩 줄 A: 한 줄, 묶음을 누르면 ‹ 묶음 · 층 · 조건').
// 첫 화면 칩 줄(explore.ts)과 옛 생활 지도 6종의 칩 줄(LifeChips.astro)이 같이 쓴다. 층은 두 가지:
//  - lay: 첫 화면 지도의 이름표 층(역까지·출근·공원·천) → 그 자리에서 바뀜, 주소는 /?v=
//  - tool: 장소 핀 층(약국·병원…) → 옛 주소 그대로(/pharmacy/ 등, 검색으로 들어오는 길)
// 소식 묶음·응급실·유치원 같은 새 층은 만들어질 때 여기에 한 줄씩 더한다(없는 층의 칩은 두지 않음).
export type MapLayer = { k: string; label: string; lay?: string; tool?: string };
export type MapGroup = { k: string; label: string; ic: string; layers: MapLayer[] };
export const TOOL_ROOT: Record<string, string> = { pharmacy: '/pharmacy/', clinic: '/clinic/', sports: '/sports/', parking: '/parking/', toilet: '/toilet/', childcare: '/childcare/' };
export const MAP_GROUPS: MapGroup[] = [
  { k: 'see', ic: '<path d="M12 3.5 13.9 9l5.6 1.9-5.6 1.9L12 18.5l-1.9-5.7L4.5 10.9 10.1 9Z"/><path d="M19 16.5v4M17 18.5h4"/>', label: '한눈에', layers: [{ k: 'a', label: '두드러진 점', lay: 'a' }] },
  { k: 'go', ic: '<rect x="6" y="3.5" width="12" height="13" rx="3"/><path d="M6 11h12M9.5 14h.01M14.5 14h.01M8.5 20.5l1.5-4M15.5 20.5l-1.5-4"/>', label: '오가기', layers: [{ k: 'st', label: '역까지', lay: 'st' }, { k: 'hub', label: '출근', lay: 'hub' }] },
  { k: 'sick', ic: '<path d="M9.5 4h5v5.5H20v5h-5.5V20h-5v-5.5H4v-5h5.5Z"/>', label: '아플 때', layers: [{ k: 'pharmacy', label: '약국', tool: 'pharmacy' }, { k: 'clinic', label: '병원', tool: 'clinic' }] },
  { k: 'kid', ic: '<circle cx="12" cy="12" r="8.5"/><path d="M9.2 10.5h.01M14.8 10.5h.01M9.2 14.2c.8 1 1.7 1.5 2.8 1.5s2-.5 2.8-1.5M12 3.5c-1 1-1 2.2.3 2.8"/>', label: '아이', layers: [{ k: 'childcare', label: '어린이집', tool: 'childcare' }] },
  { k: 'walk', ic: '<path d="M12 21v-6"/><path d="M12 15a5.5 5.5 0 1 0-5-7.8A4 4 0 0 0 8 15Z"/>', label: '산책·운동', layers: [{ k: 'gr', label: '공원·천', lay: 'gr' }, { k: 'sports', label: '체육관', tool: 'sports' }] },
  { k: 'park', ic: '<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M10 16.5v-9h2.8a2.7 2.7 0 0 1 0 5.4H10"/>', label: '주차·화장실', layers: [{ k: 'parking', label: '주차장', tool: 'parking' }, { k: 'toilet', label: '화장실', tool: 'toilet' }] },
  // 소식(6단계): 동 화면에서만(이 동 새 계약 + '○○구 어디서나' 구 단위 소식). 첫 화면엔 아직 층이 없어 칩을 두지 않는다
  { k: 'news', ic: '<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15Z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>', label: '소식', layers: [] },
];
/** 동 화면에만 있는 두 묶음(집값 · 생활 가게)의 아이콘 */
export const EXTRA_GROUP_IC: Record<string, string> = {
  rent: '<path d="M4 11.5 12 4.5l8 7"/><path d="M6.5 10v9.5h11V10"/>',
  shop: '<path d="M5 9.5h14l-1 10H6Z"/><path d="M9 9.5V8a3 3 0 0 1 6 0v1.5"/>',
};
/** 묶음 칩 앞에 붙는 작은 선 아이콘(2026-12-07 사용자 'B 낱개 알약' 고름). 장식이라 읽어 주지 않는다 */
export const groupIcon = (k: string) => { const d = MAP_GROUPS.find((g) => g.k === k)?.ic ?? EXTRA_GROUP_IC[k]; return d ? `<svg class="kd-gic" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>` : ''; };
export const groupOfTool = (tool: string) => MAP_GROUPS.find((g) => g.layers.some((l) => l.tool === tool)) ?? null;
export const groupOfLay = (lay: string) => MAP_GROUPS.find((g) => g.layers.some((l) => l.lay === lay)) ?? null;
/** 첫 화면에서 그 층을 여는 주소(두드러진 점은 그냥 /) */
export const layHref = (lay: string) => (lay === 'a' ? '/' : `/?v=${lay}`);
