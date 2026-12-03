// 동마다 '새로 올라온 전월세 계약'(2026-12-03 사용자 'ㅇㅇ': 자주 들르게 매일 새 숫자).
// 국토부 전월세 API에는 신고일이 없다 → 매일 새벽 이번 달·지난달(신고 기한 30일)을 받아 전날 받은 것과 견줘 새로 생긴 줄을 그날 '올라온' 계약으로 친다.
// 저장하는 것(화면용 src/data/rent-new.json): 동, 집 종류, 넓이(10㎡ 단위로 내림), 보증금·월세, 계약한 달, 재계약 여부, 올라온 날.
// 저장하지 않는 것: 층·동·호, 지번·건물 이름, 계약일(일). 지문(비교용)은 Actions 캐시에만 두고 해시만 남긴다.
import { createHash } from 'node:crypto';
import type { Deal, HouseType } from './rent.ts';

export const NEW_TYPES: HouseType[] = ['villa', 'officetel', 'apt', 'house'];
/** 화면에 남길 날 수(이번 주 7일 + 오늘) */
export const KEEP_DAYS = 8;

/** 한 줄: [올라온 날 YYMMDD, 종류(0 빌라·1 오피스텔·2 아파트·3 원룸·다가구), 넓이 10㎡ 단위, 보증금(만), 월세(만), 계약 연월 YYMM, 재계약 1/0] */
export type NewRow = [number, 0 | 1 | 2 | 3, number, number, number, number, 0 | 1];
export interface NewFile {
  v: 1; at: string;
  /** 비교를 시작한 날(YYYY-MM-DD). 이날은 기준만 잡아서 새 계약이 없다 */
  since: string;
  /** 올라온 날마다 수도권 전체 건수(YYMMDD → 건수). 받기가 멈춘 날은 없다 */
  days: Record<string, number>;
  /** '시도/시군구/동' → 줄들(올라온 날 최근 순) */
  d: Record<string, NewRow[]>;
}

/** 같은 계약을 알아보는 지문. 층·계약일은 쓰지 않는다(원래 원칙) → 같은 지문이 여럿이면 개수로 센다 */
export function fingerprint(d: Deal) {
  const s = [d.type, d.code, d.dong, d.jibun ?? '', d.bname ?? '', d.ym, d.deposit, d.monthly, d.area, d.renewal ?? '', d.preDeposit ?? '', d.preMonthly ?? ''].join('|');
  return createHash('sha1').update(s).digest('base64url').slice(0, 12);
}

export type Counts = Record<string, number>;
export const countOf = (ds: Deal[]): Counts => { const c: Counts = {}; for (const d of ds) { const f = fingerprint(d); c[f] = (c[f] ?? 0) + 1; } return c; };

/** 전날 지문 개수와 견줘 늘어난 만큼만 새 계약으로 돌려준다. prev가 undefined면(이 달을 처음 받음) 모두 새 계약 */
export function newDeals(prev: Counts | undefined, now: Deal[]): Deal[] {
  if (!prev) return [...now];
  const left: Counts = { ...prev }; const out: Deal[] = [];
  for (const d of now) { const f = fingerprint(d); if ((left[f] ?? 0) > 0) left[f]--; else out.push(d); }
  return out;
}

const TI: Record<HouseType, 0 | 1 | 2 | 3> = { villa: 0, officetel: 1, apt: 2, house: 3 };
export const yymmdd = (iso: string) => Number(iso.slice(2, 4) + iso.slice(5, 7) + iso.slice(8, 10));
export const toRow = (d: Deal, day: string): NewRow => [yymmdd(day), TI[d.type], Math.floor(d.area / 10) * 10, d.deposit, d.monthly, Number(d.ym.slice(2, 4) + d.ym.slice(5, 7)), d.renewal === 'renew' ? 1 : 0];

/** 지난 파일에 오늘 줄을 더하고(같은 날 두 번째 실행이면 이어 붙임) KEEP_DAYS 넘은 날은 버린다 */
export function mergeNew(prev: NewFile | null, add: Record<string, NewRow[]>, day: string, at: string, baseline: boolean): NewFile {
  const today = yymmdd(day);
  const keepFrom = yymmdd(new Date(Date.parse(day) - (KEEP_DAYS - 1) * 864e5).toISOString().slice(0, 10));
  const out: NewFile = { v: 1, at, since: prev?.since ?? day, days: {}, d: {} };
  for (const [k, n] of Object.entries(prev?.days ?? {})) if (Number(k) >= keepFrom) out.days[k] = n;
  // 같은 날 다시 돌리면(수동 실행) 지문이 이미 바뀌어 있어서 겹치지 않는다 → 오늘 줄에 더한다
  if (!baseline) out.days[String(today)] = (out.days[String(today)] ?? 0) + Object.values(add).reduce((s, r) => s + r.length, 0);
  const keys = new Set([...Object.keys(prev?.d ?? {}), ...Object.keys(add)]);
  for (const k of [...keys].sort()) {
    const rows = [...(add[k] ?? []), ...(prev?.d[k] ?? []).filter((r) => r[0] >= keepFrom)]
      .sort((a, b) => b[0] - a[0] || a[1] - b[1] || b[5] - a[5] || a[3] - b[3]);
    if (rows.length) out.d[k] = rows;
  }
  return out;
}
