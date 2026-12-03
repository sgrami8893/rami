// 동네 둘러보기(2026-12-01) 공통: 자료 모양, 이름 다듬기, 동마다 고르기, 소개 한 줄 만들기. 네트워크 없음(테스트: scripts/test/tour.test.ts).
export const TOUR_KINDS = ['market', 'park', 'fest', 'sight'] as const;
/** water: 천 물길(2026-12-01, scripts/lib/streams.ts). 받는 자료 종류(TOUR_KINDS)가 아니라 빌드 때 붙는다 */
export type TourKind = (typeof TOUR_KINDS)[number] | 'water';
/** k 종류, id, n 이름, sub 한 줄, d 법정동 8자리, s·e 축제 기간(YYYY-MM-DD)·공원은 s=면적(㎡), img 공공누리 1유형 사진, u 공식 홈페이지(축제, 있을 때만), c 관광공사 분류 코드(축제, 있을 때만) */
export interface TourRow { k: TourKind; id: string; n: string; sub: string; lat: number; lng: number; d: string; s?: string; e?: string; img?: string; u?: string; c?: string }

/** 같은 곳 비교용: 공백·괄호 속 글자·특수문자 제거 */
/** 원천 자료의 글자 사이 띄어쓰기('양  재', '물 푸 레')를 붙이고 겹친 공백을 하나로(2026-12-03 버그 찾기 15번) */
export const tidyName = (n: string) => { const t = String(n ?? '').replace(/\s*\/\s*/g, '·').replace(/\s+/g, ' ').trim(); /* '예술/효원공원' → '예술·효원공원'(54번) */ const w = t.split(' '); return w.length > 1 && w.every((x) => /^[가-힣]$/.test(x)) ? w.join('') : t; };
/** 공원 이름이 '양재'처럼 구분 없이 오면 '양재 근린공원'으로(볼거리 자료의 '양재근린공원'과 같은 이름으로 묶이게) */
export const tidyRow = <T extends { k: string; n: string; sub: string }>(r: T): T => { const n = tidyName(r.n); return { ...r, n: r.k === 'park' && !/(공원|마당|숲|광장|동산|정원|길|천)$/.test(n) && /공원$/.test(r.sub) ? `${n} ${r.sub}` : n }; };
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
/** 동 소개 첫 줄에 쓰기 어색한 볼거리(2026-12-02 점검 '해병대 104고지 전적비', '4233마음센터', '도자기카페 줄'): 기념비·탑·동상·묘역·석불, 가게(…점·카페·공방, 단 '…거리'는 둔다). 카드에는 그대로 */
export const NOT_INTRO = /(비|탑|동상|묘역|입상|좌상|위령|전적)$|(점|카페|공방|센터)(\s+\S+)?$|카페 /;
const introOk = (r: TourRow) => r.k !== 'sight' || /거리$/.test(r.n.trim()) || !NOT_INTRO.test(r.n.replace(/\s*\([^)]*\)\s*/g, ' ').trim());
/** 받침에 따라 조사 */
export const josa = (w: string, a: string, b: string) => { const c = w.charCodeAt(w.length - 1) - 0xac00; return c >= 0 && c <= 11171 && c % 28 ? a : b; };
/** 소개 한 줄: 시장·큰 공원·볼거리 이름 두 개까지로 '…이 있는 동네예요.' 없으면 null. 좋다·나쁘다 말 없이 사실만 */
export function introLine(rows: TourRow[]): string | null {
  const parks = rows.filter((r) => r.k === 'park').sort((a, b) => Number(b.s ?? 0) - Number(a.s ?? 0));
  const names = [...rows.filter((r) => r.k === 'market'), ...parks, ...rows.filter((r) => r.k === 'sight')].filter((r) => !GRAVE.test(r.n) && introOk(r)).map((r) => r.n.replace(/\s*\([^)]*\)\s*/g, ' ').trim());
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
/** 소개 한 줄(걸어서): 앞에서 두 개 — 시장, 천(물길), 공원(넓은 순) 또는 이름이 '공원'인 볼거리(사진 있는 것, 가까운 것 먼저) 하나. 좋다·나쁘다 말 없이 사실만 */
export function walkIntro(list: WalkRow[]): string | null {
  const ok = list.filter((r) => !GRAVE.test(r.n) && introOk(r));
  const market = ok.find((r) => r.k === 'market');
  const parks = ok.filter((r) => r.k === 'park').sort((a, b) => Number(b.s ?? 0) - Number(a.s ?? 0));
  const green = ok.filter((r) => r.k === 'sight' && /공원$/.test(r.n.replace(/\s*\([^)]*\)\s*/g, '').trim())).sort((a, b) => Number(!!b.img) - Number(!!a.img) || a.min - b.min);
  const sight = ok.filter((r) => r.k === 'sight').sort((a, b) => Number(!!b.img) - Number(!!a.img) || a.min - b.min);
  const water = ok.find((r) => r.k === 'water');
  const P = parks[0] ?? green[0] ?? sight[0];
  // 공원 이름이 '궁동'처럼 동 이름만이면 동네로 읽힌다(2026-12-02 점검 '홍제천과 궁동이…') → 끝에 '공원'을 붙인다
  // '예술/효원공원'처럼 빗금으로 이름을 둘 적은 곳은 마지막 이름만(2026-12-03 버그 54)
  const nm = (r: WalkRow) => { const n = r.n.replace(/\s*\([^)]*\)\s*/g, ' ').split('/').pop()!.trim(); return r.k === 'park' && !/(공원|숲|정원|광장|마당|쉼터|놀이터|동산|산)$/.test(n) ? `${n}공원` : n; };
  const two = [market, water, P, sight.find((r) => r !== P)].filter(Boolean).map((r) => nm(r!));
  const u = [...new Set(two)].slice(0, 2);
  if (!u.length) return null;
  if (u.length === 1) return `${u[0]}${josa(u[0], '이', '가')} 걸어서 ${WALK_MAX}분 안에 있는 동네예요.`;
  return `${u[0]}${josa(u[0], '과', '와')} ${u[1]}${josa(u[1], '이', '가')} 걸어서 ${WALK_MAX}분 안에 있는 동네예요.`;
}
/** 카드로 보여 줄 것(가까운 순): 시장 2 · 천 2 · 공원 2 · 볼거리 3 · 축제 2 */
export function pickWalk(list: WalkRow[]) {
  const by = (k: TourKind, n: number) => list.filter((r) => r.k === k).slice(0, n);
  return [...by('market', 2), ...by('water', 2), ...by('park', 2), ...by('sight', 3), ...by('fest', 2)].sort((a, b) => a.min - b.min);
}

/** 홈페이지 주소 다듬기(축제, 2026-12-01 사용자 '축제 같은 건 링크 없었어?'): 관광공사는 '<a href="…">' 글로 오고, 표준데이터는 'www.…'처럼 오기도 한다. http(s)만, 아니면 없음 */
export function cleanUrl(v: unknown): string | undefined {
  let t = String(v ?? '').trim();
  const m = /href\s*=\s*["']([^"']+)["']/i.exec(t);
  if (m) t = m[1].trim();
  else t = t.replace(/<[^>]*>/g, '').trim().split(/\s+/)[0] ?? '';
  if (!t) return undefined;
  if (/^www\./i.test(t)) t = `https://${t}`;
  try { const u = new URL(t); return u.protocol === 'http:' || u.protocol === 'https:' ? u.href : undefined; } catch { return undefined; }
}
/** 축제를 누르면 갈 곳: 공식 홈페이지가 있으면 그곳, 없으면 이름으로 찾기(네이버 검색) */
export const festLink = (r: { n: string; u?: string }) => (r.u ? { href: r.u, label: '홈페이지' } : { href: `https://search.naver.com/search.naver?query=${encodeURIComponent(r.n)}`, label: '검색' });

/** 축제 종류(2026-12-01 사용자 '종류별로 바로 적용해'). 표준데이터엔 분류가 없고 관광공사 분류는 '축제/공연·행사' 정도라 이름으로 나눈다.
 *  market 마켓·장터 · sport 달리기·체육 · exhibit 전시·박람회 · show 공연·음악·연극 · light 빛·불꽃·성탄·해넘이 · fest 그 밖의 축제 */
export type FestKind = 'market' | 'sport' | 'exhibit' | 'show' | 'light' | 'fest';
export function festKind(name: string): FestKind {
  const n = String(name ?? '');
  if (/마켓|장터|바자|플리|박람회|페어|세일/i.test(n)) return /박람회|페어/.test(n) ? 'exhibit' : 'market';
  if (/런$|런 |RUN|마라톤|걷기|달리기|스포츠|체육|축구|야구|자전거|트레일|레이스/i.test(n)) return 'sport';
  if (/전시|전$|展|《|사진|미술|갤러리|비엔날레|아트|소장품/.test(n)) return 'exhibit';
  if (/빛|불꽃|크리스마스|성탄|트리|해넘이|해맞이|일출|일몰|초롱|등불|루미|조명/.test(n)) return 'light';
  if (/공연|콘서트|연극|뮤지컬|국악|춤|무용|음악|재즈|오케스트라|합창|버스킹|라이브|오페라|영화|극장/.test(n)) return 'show';
  return 'fest';
}
/** 지도 이름표용 짧은 이름: 앞 연도·회차, 《》·괄호를 뗀다('2026 HUG RUN 허그런' → 'HUG RUN 허그런', '제4회 겨울엔 양평' → '겨울엔 양평') */
export const shortFest = (name: string) => {
  const t = String(name ?? '').replace(/^\s*(\d{4}\s*년?\s*)?(제\s*\d+\s*회\s*)?(\d{4}\s*)?/, '').replace(/[《》〈〉<>「」『』]/g, '').replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s+/g, ' ').trim();
  return t || String(name ?? '').trim();
};

// 축제 종류별 아이콘(2026-12-01 사용자 '축제 아이콘 좀 예쁘게, 종류별로'). 콕 라인: 선 2·둥근 끝, 24 격자
export const FEST_IC: Record<string, string> = {
  fest: '<path d="M12 3a5 5 0 0 0-5 5c0 3.6 2.8 6.5 5 6.5s5-2.9 5-6.5a5 5 0 0 0-5-5Z"/><path d="M11 16.5h2l-1-2Z"/><path d="M12 16.5c0 1.8-2 2.4-2 4.5"/><path d="M10 7a2.4 2.4 0 0 1 2-1.5"/>',
  show: '<path d="M9 18V5.5l11-2V16"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/><path d="M9 9.5l11-2"/>',
  exhibit: '<path d="M7 4h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H3V8a4 4 0 0 1 4-4Z"/><path d="M3 16l5-5 4 4 2.5-2.5L21 19"/><circle cx="15.5" cy="8.5" r="1.4"/>',
  market: '<path d="M5 9h14l-1.2 11H6.2Z"/><path d="M9 9V7a3 3 0 0 1 6 0v2"/>',
  sport: '<path d="M13 4.5a1.6 1.6 0 1 0 0 .01"/><path d="M7 21l3-6 3 2.5V21"/><path d="M6 12l3-3.5 3.5 1 2 3 3 1"/><path d="M10 8.5 9 14"/>',
  light: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8Z"/><path d="M18.5 16.5l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7Z"/>',
};
