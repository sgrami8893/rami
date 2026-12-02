// 최근 본 곳(dnkk:recent:v1) 한 줄의 '어느 메뉴에서 봤는지' 이름. 검색 목록·담은 곳이 같은 말을 쓰게 한곳에 둔다.
// 저장 형식 { l: 이름, h: 경로, t: 경로 첫 칸(rent·parking·muin·kok·life…), m?: 메뉴 이름 }. m이 있으면 그대로 쓴다.
const MENU: Record<string, string> = {
  rent: '전월세', kok: '동네 찾기', life: '생활 지도', parking: '생활 지도', pharmacy: '생활 지도', toilet: '생활 지도', festival: '생활 지도', muin: '무인발급기', my: '담은 곳',
};
export function recentMenu(r: { t?: string; m?: string; h?: string }): string {
  if (r.m) return r.m;
  const t = r.t || (r.h ?? '').split('/')[1] || '';
  return MENU[t] ?? '';
}
