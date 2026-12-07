// 방문 통계(2026-12-02 사용자: 동네 찾기에서 사람들이 어디서 멈추는지 보기). 무료·쿠키 없음·개인정보 없음.
//   페이지 방문 수·유입 경로는 Cloudflare Web Analytics(Pages 설정에서 켜는 쿠키 없는 분석)가 맡고,
//   여기서는 '동네 찾기' 단계마다 날짜별 개수만 센다. 누가·어디서·무엇을 골랐는지(회사·예산·동)는 받지도 저장하지도 않는다.
// 저장은 동네 한 표와 같은 D1(KK_DB). 화면 쪽 키는 src/scripts/funnel.ts(같은 키, 테스트로 맞춤).
import type { D1Like } from './participate.ts';

/** 동네 찾기 단계(순서대로). 처음부터 시작한 사람만 센다(공유 링크·새로 고침으로 결과를 바로 연 경우는 link 하나만) */
export const FUNNEL = [
  { k: 'open', t: '동네 찾기 시작(오가는 곳 화면)' },
  { k: 'to', t: '오가는 곳·관심 지역을 고름' },
  { k: 'list', t: '결과 목록까지(끝까지 해 봄)' },
  { k: 'price', t: '결과에서 집값을 바꿔 봄' },
  { k: 'dong', t: '결과에서 동네 하나 열어 봄' },
  { k: 'rent', t: '그 동네에서 전월세(집 구경)로 넘어감' },
  { k: 'cand', t: '담은 동네 나란히 봄' },
] as const;
/** 단계 밖 개수: 공유 링크·새로 고침으로 결과부터 연 횟수, 합친 동네 지도 칩 줄을 써 본 횟수(2026-12-07 설계도 0-2 8단계 측정) */
export const EXTRA = [{ k: 'link', t: '링크로 결과부터 연 횟수' }, { k: 'chip', t: '동네 지도 칩 줄에서 묶음·층을 고른 횟수(첫 화면·동 화면, 한 번 들어와 한 번만)' }] as const;
export const EV_KEYS: readonly string[] = [...FUNNEL.map((f) => f.k), ...EXTRA.map((f) => f.k)];
export const isEv = (v: unknown): v is string => typeof v === 'string' && EV_KEYS.includes(v);
/** 운영자 화면에서 한 번에 보는 최대 날수 */
export const MAX_DAYS = 120;

const SCHEMA = 'CREATE TABLE IF NOT EXISTS ev (day TEXT NOT NULL, e TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, e))';
let ready: WeakSet<object> = new WeakSet();
async function ensure(db: D1Like) {
  if (ready.has(db)) return;
  await db.prepare(SCHEMA).bind().run();
  ready.add(db);
}
export const _resetForTest = () => { ready = new WeakSet(); };

/** 한국 날짜 YYYY-MM-DD */
const kstDay = (t: number) => new Date(t + 9 * 3600e3).toISOString().slice(0, 10);

export async function addEv(db: D1Like, e: string, now = Date.now()) {
  await ensure(db);
  await db.prepare('INSERT INTO ev (day, e, n) VALUES (?, ?, 1) ON CONFLICT (day, e) DO UPDATE SET n = n + 1').bind(kstDay(now), e).run();
}

export interface FunnelOut {
  from: string; to: string;
  total: Record<string, number>;
  /** 단계별 '시작한 사람 중 몇 %'(시작이 0이면 null) */
  rate: Record<string, number | null>;
  days: { day: string; n: Record<string, number> }[];
}
/** 최근 days일(오늘 포함) 합계와 날짜별 개수 */
export async function readFunnel(db: D1Like, days = 30, now = Date.now()): Promise<FunnelOut> {
  await ensure(db);
  const d = Math.min(Math.max(Math.floor(days) || 30, 1), MAX_DAYS);
  const from = kstDay(now - (d - 1) * 864e5), to = kstDay(now);
  const { results } = await db.prepare('SELECT day, e, n FROM ev WHERE day >= ? AND day <= ? ORDER BY day DESC').bind(from, to).all<{ day: string; e: string; n: number }>();
  const total: Record<string, number> = Object.fromEntries(EV_KEYS.map((k) => [k, 0]));
  const byDay = new Map<string, Record<string, number>>();
  for (const r of results) {
    if (!EV_KEYS.includes(r.e)) continue;
    total[r.e] += r.n;
    const m = byDay.get(r.day) ?? Object.fromEntries(EV_KEYS.map((k) => [k, 0]));
    m[r.e] += r.n; byDay.set(r.day, m);
  }
  const rate = Object.fromEntries(FUNNEL.map((f) => [f.k, total.open ? Math.round((total[f.k] / total.open) * 1000) / 10 : null]));
  return { from, to, total, rate, days: [...byDay].map(([day, n]) => ({ day, n })) };
}
