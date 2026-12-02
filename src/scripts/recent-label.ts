// 최근 본 곳(dnkk:recent:v1, PlaceBar.astro가 저장) 표시 말(2026-12-02 담은 곳 '내 지도'): 모두 '전월세'로만 보이던 것을
// 단계(시·도 / 구·시·군 / 동)와 본 메뉴 이름으로. 저장 모양은 그대로 { l: 이름, h: 주소, lv: 0 시·도 · 1 시·군·구 · 2 동, t: 주소 첫 칸 }.
// 담은 곳 화면과 검색 칸이 같은 말로 보이게 이 함수만 쓴다.
export type Recent = { l: string; h: string; lv: number; t: string };
const TOOL: Record<string, string> = { rent: '전월세', kok: '동네 찾기', parking: '생활 지도', muin: '생활 지도', pharmacy: '생활 지도', toilet: '생활 지도' };
/** 본 메뉴 이름(주소 첫 칸으로 정한다. 저장된 t보다 주소가 정확) */
export const recentTool = (r: Pick<Recent, 'h'>) => TOOL[r.h.split('/')[1] ?? ''] ?? '';
/** 단계 한 글자: 동 · 구/시/군 · 시/도 */
export const recentLevel = (r: Pick<Recent, 'l' | 'lv'>) => (r.lv >= 2 ? '동' : r.lv === 1 ? (/[구시군]$/.test(r.l) ? r.l.slice(-1) : '구') : (/^(서울|인천)/.test(r.l) ? '시' : '도'));
/** 저장된 목록 읽기(깨진 값은 뺀다) */
export function readRecent(max = 8): Recent[] {
  try {
    const v = JSON.parse(localStorage.getItem('dnkk:recent:v1') || '[]');
    return (Array.isArray(v) ? v : []).filter((r) => r && typeof r.h === 'string' && r.h.startsWith('/') && typeof r.l === 'string').slice(0, max);
  } catch { return []; }
}
