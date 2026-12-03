// 걸어서 닿는 생활 가게(2026-12-02): 동 가운데에서 종류마다 가장 가까운 곳 + 걸어서 약 N분(어림). 자료 scripts/fetch-shops.ts(매달, shop-data.yml).
// 개수는 세지 않는다('그저 데이터' 원칙). 15분 안에 없으면 없다고 사실대로. 파일이 없으면 칸이 사라진다.
import { SHOP_ORDER, ONLY_NEAR, SHOP_NAME, MART, shopName, closeLabel, type ShopKind, type ShopRow } from '../../scripts/lib/shops.ts';
import { walkMin, WALK_MAX } from '../../scripts/lib/tour.ts';
import { CLINIC, pharmFacts, type Clinic } from './life-places.ts';
import { LIFE_BASIS } from './life.ts';
const files = import.meta.glob<{ default: { at?: string; rows: ShopRow[] } }>('../data/life/shops.json', { eager: true });
const data = files['../data/life/shops.json']?.default ?? null;
export const SHOP_AT = data?.at ?? null;
const grid = new Map<string, ShopRow[]>();
const cellOf = (lat: number, lng: number) => `${Math.floor(lat * 100)}|${Math.floor(lng * 100)}`;
// 마트 이름 규칙이 바뀌면 받기 전 자료도 같은 규칙으로(예: 이마트24는 편의점)
// 가게 이름에 쉼표로 붙은 두 번째 이름('중국마트,원창무역')은 앞 이름만(2026-12-03 버그 찾기 37번)
for (const r0 of data?.rows ?? []) { const r = (r0[1].includes(',') ? [r0[0], r0[1].split(',')[0].trim(), ...r0.slice(2)] : r0) as typeof r0; if (r[0] === 'mart' && !MART.test(r[1].replace(/\s/g, ''))) continue; const c = cellOf(r[2], r[3]); (grid.get(c) ?? grid.set(c, []).get(c)!).push(r); }
const meters = (a: [number, number], b: [number, number]) => { const k = Math.cos((a[0] * Math.PI) / 180); return Math.hypot(b[0] - a[0], (b[1] - a[1]) * k) * 111_320; };
export type ShopNear = { k: ShopKind; label: string; n: string | null; min: number | null; lat?: number; lng?: number; close?: string | null };
/** 종류마다 가장 가까운 곳(WALK_MAX분 안). 없으면 n·min null */
export function shopsNear(c: [number, number] | null | undefined): ShopNear[] {
  if (!c || !data) return [];
  const best = new Map<ShopKind, { r: ShopRow; d: number }>();
  const la = Math.floor(c[0] * 100), ln = Math.floor(c[1] * 100);
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const r of grid.get(`${la + i}|${ln + j}`) ?? []) {
    const d = meters(c, [r[2], r[3]]), b = best.get(r[0]);
    if (!b || d < b.d) best.set(r[0], { r, d });
  }
  return SHOP_ORDER.filter((k) => !ONLY_NEAR.has(k) || (best.has(k) && walkMin(best.get(k)!.d) <= WALK_MAX)).map((k) => {
    const b = best.get(k), min = b ? walkMin(b.d) : null;
    return b && min! <= WALK_MAX ? { k, label: SHOP_NAME[k], n: k === 'lib' ? b.r[1] : shopName(b.r[1]), min, lat: b.r[2], lng: b.r[3], close: k === 'lib' ? closeLabel(b.r[4]) : null } : { k, label: SHOP_NAME[k], n: null, min: null };
  });
}
export function shopSources(list: ShopNear[]) {
  if (!list.length) return [];
  const date = SHOP_AT ?? '미상';
  return [
    { name: '소상공인시장진흥공단 상가(상권)정보(공공데이터포털)', url: 'https://www.data.go.kr/tcs/dss/selectDataSetList.do?keyword=' + encodeURIComponent('상가(상권)정보'), label: '수집일', date },
    { name: '국립중앙의료원 병·의원 찾기(공공데이터포털, 밤·휴일 아이 진료)', url: 'https://www.data.go.kr/data/15000736/openapi.do', label: '수집일', date: LIFE_BASIS.clinic ?? '미상' },
    list.some((s) => s.k === 'kids') && { name: '건강보험심사평가원 병원정보서비스(공공데이터포털)', url: 'https://www.data.go.kr/tcs/dss/selectDataSetList.do?keyword=' + encodeURIComponent('병원정보서비스'), label: '수집일', date },
  ].filter(Boolean) as { name: string; url: string; label: string; date: string }[];
}

/** 가장 가까운 한 곳까지 걸어서 분(주변 3×3 칸, 약 1km 안). 그보다 멀면 null */
function nearestMin(k: ShopKind, c: [number, number]) {
  const la = Math.floor(c[0] * 100), ln = Math.floor(c[1] * 100);
  let best = Infinity;
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const r of grid.get(`${la + i}|${ln + j}`) ?? []) if (r[0] === k) best = Math.min(best, meters(c, [r[2], r[3]]));
  return Number.isFinite(best) ? walkMin(best) : null;
}
export type ShopCover = { k: ShopKind; label: string; t: number; share: number; text: string; far: string | null };
/** 동 화면 '걸어서 닿는 생활'(2026-12-03 사용자 '동 가운데 기준이면 의미가 있나?' → 시안 '좋아'):
 *  동 가운데 한 점 대신 이 동에서 전월세 거래가 있던 집(건물)마다 가장 가까운 곳까지 재서, 몇 집이 N분 안인지.
 *  마트는 뺀다(체인만 수도권 1,004곳, 홈플러스 합정점 빠짐 → 틀린 말이 됨). 집이 10곳 안 되면 빈 배열(화면은 예전 동 가운데 방식) */
export const COVER_MIN_HOMES = 10;
export function shopsCover(homes: [number, number][]): ShopCover[] {
  if (!data || homes.length < COVER_MIN_HOMES) return [];
  return SHOP_ORDER.filter((k) => k !== 'mart' && k !== 'daiso' && k !== 'cafe').map((k): ShopCover | null => {
    const ms = homes.map((h) => nearestMin(k, h));
    if (ONLY_NEAR.has(k) && !ms.some((m) => m != null && m <= WALK_MAX)) return null;
    const pct = (t: number) => Math.round((100 * ms.filter((m) => m != null && m <= t).length) / ms.length);
    const t = pct(5) >= 50 ? 5 : pct(10) >= 50 ? 10 : 15;
    const share = pct(t);
    const who = share >= 100 ? '모든 집' : share >= 95 ? '거의 모든 집' : share < 5 ? null : `집 열에 ${Math.max(1, Math.round(share / 10))}곳`;
    const text = who ? `${who} ${t}분 안` : `대부분 ${WALK_MAX}분 밖`;
    const worst = ms.some((m) => m == null || m > WALK_MAX) ? null : Math.max(...(ms as number[]));
    const far = !who || share >= 100 ? null : worst == null ? `먼 집은 ${WALK_MAX}분 넘게` : worst > t ? `먼 집은 ${worst}분` : null;
    // 도서관(2026-12-03): 집들 가운데에서 가장 가까운 곳 이름 + 평일 문 닫는 시각 한 줄
    let note = far;
    if (k === 'lib' && who) {
      const c: [number, number] = [homes.reduce((a, h) => a + h[0], 0) / homes.length, homes.reduce((a, h) => a + h[1], 0) / homes.length];
      const n = shopsNear(c).find((x) => x.k === 'lib');
      if (n?.n) note = `가까운 곳 ${n.n}${n.close ? ` · 평일 ${n.close}까지` : ''}`;
    }
    return { k, label: SHOP_NAME[k], t, share, text, far: note };
  }).filter((x): x is ShopCover => x != null);
}

/** 밤·휴일 아이 진료(2026-12-03 통일성 규칙으로 서울형 소아의료 → 수도권 전체): 생활 지도 '병원' 칸 자료(국립중앙의료원) 중
 *  소아청소년과가 있고 평일 밤 9시 넘어·일요일·공휴일 중 하루라도 여는 의원·병원에서 가장 가까운 곳. 5km 넘으면 null */
export type KidsNight = { n: string; km: number; hours: string | null; lat: number; lng: number };
const nights = CLINIC.filter((c) => c.dept.includes('소아청소년과')).filter((c) => { const f = pharmFacts(c); return f.late || !!f.sun || f.holiday; });
const hm = (x: string) => `${x.slice(0, 2)}:${x.slice(2)}`;
/** '평일 ~21:30 · 일요일 · 공휴일'처럼 밤·휴일에 여는 것만 짧게 */
function nightText(c: Clinic) {
  const f = pharmFacts(c), late = c.days.slice(0, 5).map((d) => (d ? d[1] : '')).filter((e) => Number(e) >= 2100).sort().pop();
  return [late && `평일 ~${hm(late)}`, f.sun && '일요일', f.holiday && '공휴일'].filter(Boolean).join(' · ') || null;
}
export function kidsNight(c: [number, number] | null | undefined): KidsNight | null {
  if (!c) return null;
  let best: Clinic | null = null, bd = Infinity;
  for (const r of nights) { const d = meters(c, [r.lat, r.lng]); if (d < bd) { bd = d; best = r; } }
  if (!best || bd > 5000) return null;
  return { n: best.name, km: Math.round(bd / 100) / 10, hours: nightText(best), lat: best.lat, lng: best.lng };
}
export const NIGHT_AT = LIFE_BASIS.clinic;

/** 따릉이(서울만, 2026-12-03 통일성 규칙): 동 화면 본문에서 빼고 '서울 더 보기'에만. 가장 가까운 대여소 + 걸어서 분(15분 밖이면 null) */
export function bikeNear(c: [number, number] | null | undefined): { n: string; min: number; lat: number; lng: number } | null {
  if (!c || !data) return null;
  const la = Math.floor(c[0] * 100), ln = Math.floor(c[1] * 100);
  let best: ShopRow | null = null, bd = Infinity;
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const r of grid.get(`${la + i}|${ln + j}`) ?? []) if (r[0] === 'bike') { const d = meters(c, [r[2], r[3]]); if (d < bd) { bd = d; best = r; } }
  if (!best || walkMin(bd) > WALK_MAX) return null;
  return { n: shopName(best[1]), min: walkMin(bd), lat: best[2], lng: best[3] };
}

/** 담은 동네 나란히(2026-12-03): 동끼리 같은 잣대로 견주게 'N분 안 집 몫(%)'을 고정 분으로. 집이 10곳 안 되면 null(동 가운데 한 점은 0 아니면 100이라 비교가 안 된다) */
export function shareIn(homes: [number, number][], k: ShopKind, t: number): number | null {
  if (!data || homes.length < COVER_MIN_HOMES) return null;
  const ms = homes.map((h) => nearestMin(k, h));
  return Math.round((100 * ms.filter((m) => m != null && m <= t).length) / ms.length);
}
