// 최근 본 곳(dnkk:recent:v1) 한 줄의 '어느 메뉴에서 봤는지' 이름. 검색 목록·담은 곳이 같은 말을 쓰게 한곳에 둔다.
// 저장 형식 { l: 이름, h: 경로, t: 경로 첫 칸(rent·parking·muin·kok·life…), m?: 메뉴 이름 }. m이 있으면 그대로 쓴다.
const MENU: Record<string, string> = {
  rent: '집값', kok: '동네 찾기', life: '생활 지도', parking: '생활 지도', pharmacy: '생활 지도', clinic: '생활 지도', sports: '생활 지도', toilet: '생활 지도', childcare: '생활 지도', festival: '생활 지도', muin: '무인발급기', my: '담은 곳',
};
export function recentMenu(r: { t?: string; m?: string; h?: string }): string {
  if (r.m) return r.m;
  const t = r.t || (r.h ?? '').split('/')[1] || '';
  return MENU[t] ?? '';
}

// 담은 곳 화면(2026-12-02 '내 지도')에서 더 쓰는 것: 단계 한 글자와 목록 읽기. 저장 모양은 그대로 { l, h, lv: 0 시·도 · 1 시·군·구 · 2 동, t }.
export type Recent = { l: string; h: string; lv: number; t: string; m?: string };
/** 단계 한 글자: 동 · 구/시/군 · 시/도 */
export const recentLevel = (r: Pick<Recent, 'l' | 'lv'>) => (r.lv >= 2 ? '동' : r.lv === 1 ? (/[구시군]$/.test(r.l) ? r.l.slice(-1) : '구') : (/^(서울|인천)/.test(r.l) ? '시' : '도'));
/** 저장된 목록 읽기(깨진 값은 뺀다) */
export function readRecent(max = 8): Recent[] {
  try {
    const v = JSON.parse(localStorage.getItem('dnkk:recent:v1') || '[]');
    return (Array.isArray(v) ? v : []).filter((r) => r && typeof r.h === 'string' && r.h.startsWith('/') && typeof r.l === 'string').slice(0, max);
  } catch { return []; }
}
