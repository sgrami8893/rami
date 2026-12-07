// 동마다 재계약 오른 폭 대표 한 줄(2026-12-04 B안): 집 종류 순서(빌라→오피스텔→원룸·다가구→아파트) 중 자료 있는 첫 종류,
// 그 종류 안에선 전세·월세 중 건수 많은 쪽. '담은 곳' 만기 달력(/geo/renew.json)·집 공부 예시가 쓴다.
// 동 화면 맨 위 한 줄(DongRenewTop)은 2026-12-07 결정 1부터 이 순서 대신 지도에서 고른 종류·전세/월세를 따른다(RENEW_TYPES 이름만 같이 씀).
import type { RentArea, RenewStats, ChangeDist } from '../../scripts/lib/rent.ts';
export const RENEW_TYPES = [['villa', '빌라'], ['officetel', '오피스텔'], ['house', '원룸·다가구'], ['apt', '아파트']] as const;
export type RenewTop = { t: (typeof RENEW_TYPES)[number][0]; nm: string; k: '전세' | '월세'; d: ChangeDist };
const pick = (r?: RenewStats | null): { k: '전세' | '월세'; d: ChangeDist } | null => {
  const j = r?.jeonse, w = r?.wolse;
  if (j && (!w || j.n >= w.n)) return { k: '전세', d: j };
  return w ? { k: '월세', d: w } : null;
};
export function renewTop(a: RentArea): RenewTop | null {
  for (const [t, nm] of RENEW_TYPES) { const p = pick(a.byType[t]?.renew as RenewStats | null | undefined); if (p) return { t, nm, ...p }; }
  return null;
}
export const signPct = (v: number) => (v > 0 ? `+${v}%` : v < 0 ? `${v}%` : '그대로');
