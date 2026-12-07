// 손님 화면 오류 세기(2026-12-07 사용자 'ㅇㅇ', 자동화 7). 손님 브라우저에서 난 JS 오류를 '종류·화면 묶음·우리 코드인지' 세 칸 조합의 날짜별 개수로만 남긴다.
// 오류 메시지·스택·주소 전체·위치·IP·기기 정보는 받지도 저장하지도 않는다(docs/location-privacy.md, /privacy/ 2항).
// 저장은 동네 찾기 단계 세기와 같은 D1(KK_DB), 표 err. 화면 쪽: src/scripts/err-count.ts(칸 이름을 같게, 테스트로 맞춤).
import type { D1Like } from './participate.ts';

/** 오류 종류: 이름만. load = 화면 조각(모듈)을 못 받음, promise = 처리 안 된 약속 거절, other = 그 밖(바깥 스크립트 'Script error.' 포함) */
export const ERR_KINDS = ['TypeError', 'ReferenceError', 'SyntaxError', 'RangeError', 'load', 'promise', 'other'] as const;
/** 화면 묶음: 주소 첫 칸만 */
export const ERR_PAGES = ['home', 'rent', 'kok', 'apply', 'guide', 'my', 'parking', 'other'] as const;
/** 우리 코드(같은 사이트 파일)에서 났나, 바깥(네이버 지도·브라우저 확장 등)인가 */
export const ERR_SRC = ['ours', 'outside'] as const;

export const ERR_NAMES: Record<string, string> = { home: '첫 화면', rent: '집값', kok: '동네', apply: '임대·청약', guide: '집 공부', my: '담은 곳', parking: '주차장', other: '그 밖', ours: '우리 코드', outside: '바깥 스크립트', load: '화면 조각 못 받음', promise: '처리 안 된 약속' };

export const isErrKey = (v: unknown): v is string => {
  if (typeof v !== 'string' || v.length > 40) return false;
  const p = v.split('.');
  return p.length === 3 && (ERR_KINDS as readonly string[]).includes(p[0]) && (ERR_PAGES as readonly string[]).includes(p[1]) && (ERR_SRC as readonly string[]).includes(p[2]);
};
export const MAX_DAYS = 120;

const SCHEMA = 'CREATE TABLE IF NOT EXISTS err (day TEXT NOT NULL, k TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, k))';
let ready: WeakSet<object> = new WeakSet();
async function ensure(db: D1Like) {
  if (ready.has(db)) return;
  await db.prepare(SCHEMA).bind().run();
  ready.add(db);
}
export const _resetForTest = () => { ready = new WeakSet(); };
const kstDay = (t: number) => new Date(t + 9 * 3600e3).toISOString().slice(0, 10);

export async function addErr(db: D1Like, k: string, now = Date.now()) {
  await ensure(db);
  await db.prepare('INSERT INTO err (day, k, n) VALUES (?, ?, 1) ON CONFLICT (day, k) DO UPDATE SET n = n + 1').bind(kstDay(now), k).run();
}

export interface ErrOut { from: string; to: string; total: number; byKey: Record<string, number>; days: { day: string; n: Record<string, number> }[] }
export async function readErrs(db: D1Like, days = 30, now = Date.now()): Promise<ErrOut> {
  await ensure(db);
  const d = Math.min(Math.max(Math.floor(days) || 30, 1), MAX_DAYS);
  const from = kstDay(now - (d - 1) * 864e5), to = kstDay(now);
  const { results } = await db.prepare('SELECT day, k, n FROM err WHERE day >= ? AND day <= ? ORDER BY day DESC').bind(from, to).all<{ day: string; k: string; n: number }>();
  const byKey: Record<string, number> = {};
  const byDay = new Map<string, Record<string, number>>();
  let total = 0;
  for (const r of results) {
    if (!isErrKey(r.k)) continue;
    total += r.n; byKey[r.k] = (byKey[r.k] ?? 0) + r.n;
    const m = byDay.get(r.day) ?? {}; m[r.k] = (m[r.k] ?? 0) + r.n; byDay.set(r.day, m);
  }
  return { from, to, total, byKey, days: [...byDay].map(([day, n]) => ({ day, n })) };
}

/** 많이 난 순서 n개 */
export const topErrs = (byKey: Record<string, number>, n = 3): [string, number][] => Object.entries(byKey).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, n);

/** 'TypeError.rent.ours' → 'TypeError · 집값 · 우리 코드' */
export const errLabel = (k: string) => k.split('.').map((p) => ERR_NAMES[p] ?? p).join(' · ');
