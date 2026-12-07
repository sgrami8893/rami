// 사용자 참여(2026-12-01 사용자 '사용자 참여 콘텐츠'): 누르기만 하는 두 가지. 글·로그인 없음.
//   동네 한 표   POST/GET /api/vote   동(법정동 8자리)마다 정해 둔 질문에 '그래요/아니에요' 개수만
//   정보 확인    POST/GET /api/check  생활 지도 장소마다 '지금도 있어요 / 문이 잠겨 있어요 / 자리가 달라요 / 없어졌어요' 날짜별 개수만
// 저장은 Cloudflare D1(바인딩 이름 KK_DB). 바인딩이 없으면 503 → 화면이 칸을 숨긴다.
// IP·기기·쿠키·누가 눌렀는지는 저장하지 않는다. 같은 사람이 여러 번 누르는 건 브라우저 표시 + Turnstile(봇 차단)으로 막는다.
// 계산·검사는 이 파일에만 두고(테스트: scripts/test/participate.test.ts), functions/api/*.ts는 요청만 넘긴다.

export interface D1Like {
  prepare(sql: string): { bind(...v: unknown[]): { run(): Promise<unknown>; all<T = Record<string, unknown>>(): Promise<{ results: T[] }> } };
  batch?(s: unknown[]): Promise<unknown>;
}

/** 동네 한 표 질문(화면 src/lib/participate.ts VOTE_QS와 같은 키). 안전·치안·사람에 대한 질문은 넣지 않는다(법적 선: 판정 금지). */
export const VOTE_KEYS = ['quiet', 'hill', 'shop', 'alone', 'deliv', 'kids'] as const;
/** 정보 확인 답 */
export const CHECK_KEYS = ['ok', 'closed', 'moved', 'gone'] as const;
/** 결과를 보여 주는 최소 인원(적으면 한두 사람 느낌이 동네 전체처럼 보임) */
export const VOTE_MIN = 10;
/** '확인 필요' 표시: 최근 CHECK_DAYS일 동안 다르다(closed·moved·gone)는 사람이 CHECK_MIN명 이상이고 '있어요'보다 많을 때 */
export const CHECK_MIN = 3;
export const CHECK_DAYS = 90;

export const isDong = (v: unknown): v is string => typeof v === 'string' && /^\d{8}$/.test(v);
/** 장소 id: 약국 hpid(C1100001 등), 화장실 id, 주차장·발급기 id. 영문·숫자·-_ 만, 40자까지 */
export const isPlace = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(v);
export const PLACE_KINDS = ['pharmacy', 'toilet', 'parking', 'muin'] as const;

const SCHEMA = [
  'CREATE TABLE IF NOT EXISTS votes (d TEXT NOT NULL, q TEXT NOT NULL, y INTEGER NOT NULL DEFAULT 0, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (d, q))',
  'CREATE TABLE IF NOT EXISTS checks (p TEXT NOT NULL, k TEXT NOT NULL, day TEXT NOT NULL, ok INTEGER NOT NULL DEFAULT 0, closed INTEGER NOT NULL DEFAULT 0, moved INTEGER NOT NULL DEFAULT 0, gone INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (p, day))',
];
let ready: WeakSet<object> = new WeakSet();
/** 표가 없으면 만든다(운영자가 SQL을 따로 돌리지 않아도 되게). 함수 인스턴스마다 한 번 */
export async function ensure(db: D1Like) {
  if (ready.has(db)) return;
  for (const s of SCHEMA) await db.prepare(s).bind().run();
  ready.add(db);
}
export const _resetForTest = () => { ready = new WeakSet(); };

export type VoteCounts = Record<string, { y: number; n: number }>;
/** 한 동의 표. 사람 수가 VOTE_MIN보다 적으면 %를 감추고 인원만(화면이 '10명이 모이면' 안내) */
export async function readVotes(db: D1Like, d: string) {
  await ensure(db);
  const { results } = await db.prepare('SELECT q, y, n FROM votes WHERE d = ?').bind(d).all<{ q: string; y: number; n: number }>();
  const out: Record<string, { n: number; yes: number | null }> = {};
  for (const k of VOTE_KEYS) {
    const r = results.find((x) => x.q === k);
    const tot = (r?.y ?? 0) + (r?.n ?? 0);
    out[k] = { n: tot, yes: tot >= VOTE_MIN ? Math.round(((r?.y ?? 0) / tot) * 100) : null };
  }
  return out;
}
export async function addVote(db: D1Like, d: string, q: string, a: 'y' | 'n') {
  await ensure(db);
  const col = a === 'y' ? 'y' : 'n'; // 열 이름은 이 두 값만(사용자 값을 SQL에 넣지 않음)
  await db.prepare(`INSERT INTO votes (d, q, ${col}) VALUES (?, ?, 1) ON CONFLICT (d, q) DO UPDATE SET ${col} = ${col} + 1`).bind(d, q).run();
}

/** 한국 날짜 YYYY-MM-DD */
export const kstDay = (t = Date.now()) => new Date(t + 9 * 3600e3).toISOString().slice(0, 10);

export async function addCheck(db: D1Like, p: string, k: string, a: (typeof CHECK_KEYS)[number], now = Date.now()) {
  await ensure(db);
  await db.prepare(`INSERT INTO checks (p, k, day, ${a}) VALUES (?, ?, ?, 1) ON CONFLICT (p, day) DO UPDATE SET ${a} = ${a} + 1`).bind(p, k, kstDay(now)).run();
}
export interface CheckSummary { okN: number; okLast: string | null; bad: number; flag: boolean }
/** 한 장소의 최근 CHECK_DAYS일 요약 */
export async function readCheck(db: D1Like, p: string, now = Date.now()): Promise<CheckSummary> {
  await ensure(db);
  const from = kstDay(now - CHECK_DAYS * 864e5);
  const { results } = await db.prepare('SELECT day, ok, closed, moved, gone FROM checks WHERE p = ? AND day >= ? ORDER BY day').bind(p, from).all<{ day: string; ok: number; closed: number; moved: number; gone: number }>();
  let okN = 0, bad = 0, okLast: string | null = null;
  for (const r of results) { okN += r.ok; bad += r.closed + r.moved + r.gone; if (r.ok) okLast = r.day; }
  return { okN, okLast, bad, flag: bad >= CHECK_MIN && bad > okN };
}
/** 운영자용: '확인 필요'인 장소 목록(자료를 고칠 때 본다) */
export async function flagged(db: D1Like, now = Date.now()) {
  await ensure(db);
  const from = kstDay(now - CHECK_DAYS * 864e5);
  const { results } = await db.prepare(`SELECT p, k, SUM(ok) ok, SUM(closed) closed, SUM(moved) moved, SUM(gone) gone, MAX(day) last FROM checks WHERE day >= ? GROUP BY p, k
    HAVING SUM(closed) + SUM(moved) + SUM(gone) >= ? AND SUM(closed) + SUM(moved) + SUM(gone) > SUM(ok) ORDER BY last DESC LIMIT 500`).bind(from, CHECK_MIN).all();
  return results;
}

// ───────── 요청 공통 ─────────
export const json = (status: number, body: Record<string, unknown>, cache = 'no-store') =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': cache } });

/** 운영자 키 비교. 글자를 하나씩 끝까지 견줘서(앞에서 틀린 데서 바로 멈추지 않게) 걸린 시간으로 키를 짐작하지 못하게 한다 */
export const sameKey = (given: string | null, real: string | undefined) => {
  if (!real || !given) return false;
  const a = new TextEncoder().encode(given), b = new TextEncoder().encode(real);
  let d = a.length ^ b.length;
  for (let i = 0; i < b.length; i++) d |= (a[i] ?? 0) ^ b[i];
  return d === 0;
};

/** 같은 사이트에서 보낸 요청만 */
export const sameOrigin = (req: Request) => { const o = req.headers.get('origin'); try { return !o || new URL(o).host === new URL(req.url).host; } catch { return false; } };

/** Turnstile 확인. remoteip는 보내지 않는다(최소 처리) */
export async function human(token: unknown, secret: string, url?: string) {
  const t = typeof token === 'string' ? token.slice(0, 2048) : '';
  if (!t) return false;
  const r = await fetch(url || 'https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: new URLSearchParams({ secret, response: t }) })
    .then((x) => x.json() as Promise<{ success?: boolean }>).catch(() => ({ success: false }));
  return !!r.success;
}
export const readBody = async (req: Request): Promise<Record<string, unknown> | null> => {
  try { const j = await req.json(); return j && typeof j === 'object' ? (j as Record<string, unknown>) : null; } catch { return null; }
};
