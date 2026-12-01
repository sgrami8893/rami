// 동네 둘러보기(2026-12-01) 공통: 자료 모양, 이름 다듬기, 동마다 고르기, 소개 한 줄 만들기. 네트워크 없음(테스트: scripts/test/tour.test.ts).
export const TOUR_KINDS = ['market', 'park', 'fest', 'sight'] as const;
export type TourKind = (typeof TOUR_KINDS)[number];
/** k 종류, id, n 이름, sub 한 줄, d 법정동 8자리, s·e 축제 기간(YYYY-MM-DD)·공원은 s=면적(㎡), img 공공누리 1유형 사진 */
export interface TourRow { k: TourKind; id: string; n: string; sub: string; lat: number; lng: number; d: string; s?: string; e?: string; img?: string }

/** 같은 곳 비교용: 공백·괄호 속 글자·특수문자 제거 */
export const normName = (s: string) => String(s ?? '').replace(/\([^)]*\)/g, '').replace(/[\s·.,'"\-]/g, '').toLowerCase();
/** 공원 구분: 동네를 소개할 만한 것만(어린이공원·소공원은 수가 많고 작아서 뺀다) */
export const parkKeep = (kind: string) => !!kind && !/어린이|소공원/.test(kind);
/** '20261205', '2026-12-05', '2026.12.05' → '2026-12-05' */
export const toDay = (v: string) => { const m = /^(\d{4})[-.]?(\d{2})[-.]?(\d{2})/.exec(String(v ?? '').trim()); return m ? `${m[1]}-${m[2]}-${m[3]}` : ''; };

/** 한 동에서 보여 줄 카드(넘치지 않게): 시장 2 · 공원 2(넓은 순) · 볼거리 3(사진 있는 것 먼저) · 축제 2(가까운 날짜) */
export function pickForDong(rows: TourRow[], today: string) {
  const by = (k: TourKind) => rows.filter((r) => r.k === k);
  const parks = by('park').sort((a, b) => Number(b.s ?? 0) - Number(a.s ?? 0));
  const sights = by('sight').sort((a, b) => Number(!!b.img) - Number(!!a.img) || a.n.localeCompare(b.n, 'ko'));
  const fests = by('fest').filter((r) => (r.e ?? r.s ?? '') >= today).sort((a, b) => (a.s ?? '').localeCompare(b.s ?? ''));
  return [...by('market').slice(0, 2), ...parks.slice(0, 2), ...sights.slice(0, 3), ...fests.slice(0, 2)];
}

/** 소개 한 줄에 쓰지 않는 이름(묘지·묘원: 목록·지도에는 그대로) */
export const GRAVE = /묘지|묘원/;
/** 받침에 따라 조사 */
export const josa = (w: string, a: string, b: string) => { const c = w.charCodeAt(w.length - 1) - 0xac00; return c >= 0 && c <= 11171 && c % 28 ? a : b; };
/** 소개 한 줄: 시장·큰 공원·볼거리 이름 두 개까지로 '…이 있는 동네예요.' 없으면 null. 좋다·나쁘다 말 없이 사실만 */
export function introLine(rows: TourRow[]): string | null {
  const parks = rows.filter((r) => r.k === 'park').sort((a, b) => Number(b.s ?? 0) - Number(a.s ?? 0));
  const names = [...rows.filter((r) => r.k === 'market'), ...parks, ...rows.filter((r) => r.k === 'sight')].filter((r) => !GRAVE.test(r.n)).map((r) => r.n.replace(/\s*\([^)]*\)\s*/g, ' ').trim());
  const two = [...new Set(names)].slice(0, 2);
  if (!two.length) return null;
  if (two.length === 1) return `${two[0]}${josa(two[0], '이', '가')} 있는 동네예요.`;
  return `${two[0]}${josa(two[0], '과', '와')} ${two[1]}${josa(two[1], '이', '가')} 있는 동네예요.`;
}

/** 축제 기간 글자: '12월 6일~8일', '12월 30일~1월 2일', 하루면 '12월 6일' */
export function festDays(s?: string, e?: string) {
  if (!s) return '';
  const md = (d: string) => [Number(d.slice(5, 7)), Number(d.slice(8, 10))] as const;
  const [m1, d1] = md(s);
  if (!e || e === s) return `${m1}월 ${d1}일`;
  const [m2, d2] = md(e);
  return m1 === m2 ? `${m1}월 ${d1}일~${d2}일` : `${m1}월 ${d1}일~${m2}월 ${d2}일`;
}

/** 걸어서 둘러보기(2026-12-01 사용자 '정감 가고 머물고 싶은 사이트'): 동 가운데에서 직선거리 × 1.3 ÷ 분당 67m 어림. 동 경계와 상관없이 가까운 곳 */
export const WALK_MAX = 15;
export const walkMin = (m: number) => Math.max(1, Math.round((m * 1.3) / 67));
export type WalkRow = TourRow & { min: number };
/** 소개 한 줄(걸어서): 시장 하나 + 공원(넓은 순) 또는 이름이 '공원'인 볼거리(사진 있는 것, 가까운 것 먼저) 하나. 좋다·나쁘다 말 없이 사실만 */
export function walkIntro(list: WalkRow[]): string | null {
  const ok = list.filter((r) => !GRAVE.test(r.n));
  const market = ok.find((r) => r.k === 'market');
  const parks = ok.filter((r) => r.k === 'park').sort((a, b) => Number(b.s ?? 0) - Number(a.s ?? 0));
  const green = ok.filter((r) => r.k === 'sight' && /공원$/.test(r.n.replace(/\s*\([^)]*\)\s*/g, '').trim())).sort((a, b) => Number(!!b.img) - Number(!!a.img) || a.min - b.min);
  const sight = ok.filter((r) => r.k === 'sight').sort((a, b) => Number(!!b.img) - Number(!!a.img) || a.min - b.min);
  const two = [market, parks[0] ?? green[0] ?? sight[0], market ? null : sight.find((r) => r !== (parks[0] ?? green[0]))].filter(Boolean).map((r) => r!.n.replace(/\s*\([^)]*\)\s*/g, ' ').trim());
  const u = [...new Set(two)].slice(0, 2);
  if (!u.length) return null;
  if (u.length === 1) return `${u[0]}${josa(u[0], '이', '가')} 걸어서 ${WALK_MAX}분 안에 있는 동네예요.`;
  return `${u[0]}${josa(u[0], '과', '와')} ${u[1]}${josa(u[1], '이', '가')} 걸어서 ${WALK_MAX}분 안에 있는 동네예요.`;
}
/** 카드로 보여 줄 것(가까운 순): 시장 2 · 공원 2 · 볼거리 3 · 축제 2 */
export function pickWalk(list: WalkRow[]) {
  const by = (k: TourKind, n: number) => list.filter((r) => r.k === k).slice(0, n);
  return [...by('market', 2), ...by('park', 2), ...by('sight', 3), ...by('fest', 2)].sort((a, b) => a.min - b.min);
}
