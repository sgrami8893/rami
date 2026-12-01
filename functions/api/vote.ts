// 동네 한 표(Cloudflare Pages Function). GET /api/vote?d=11440123 → 질문별 인원·그래요 %(10명 넘을 때만)
// POST /api/vote {d, q, a:'y'|'n', t: Turnstile 토큰} → 한 표 더하고 새 결과. 저장은 개수만(functions/lib/participate.ts).
// 필요한 설정(Cloudflare Pages > 설정): D1 바인딩 KK_DB, 비밀 TURNSTILE_SECRET_KEY(의견 보내기와 같은 값). 없으면 503 → 화면이 칸을 숨긴다.
import { VOTE_KEYS, isDong, readVotes, addVote, json, sameOrigin, human, readBody, type D1Like } from '../lib/participate.ts';

interface Env { KK_DB?: D1Like; TURNSTILE_SECRET_KEY?: string; TURNSTILE_VERIFY_URL?: string }
type Ctx = { request: Request; env: Env };

export const onRequestGet = async ({ request, env }: Ctx) => {
  if (!env.KK_DB) return json(503, { ok: false, error: 'not_configured' });
  const d = new URL(request.url).searchParams.get('d');
  if (!isDong(d)) return json(400, { ok: false, error: 'bad_request' });
  try { return json(200, { ok: true, q: await readVotes(env.KK_DB, d) }, 'public, max-age=30'); } catch { return json(500, { ok: false, error: 'db' }); }
};

export const onRequestPost = async ({ request, env }: Ctx) => {
  if (!env.KK_DB || !env.TURNSTILE_SECRET_KEY) return json(503, { ok: false, error: 'not_configured' });
  if (!sameOrigin(request)) return json(403, { ok: false, error: 'origin' });
  const b = await readBody(request);
  if (!b || !isDong(b.d) || !(VOTE_KEYS as readonly string[]).includes(String(b.q)) || (b.a !== 'y' && b.a !== 'n')) return json(400, { ok: false, error: 'bad_request' });
  if (!(await human(b.t, env.TURNSTILE_SECRET_KEY, env.TURNSTILE_VERIFY_URL))) return json(400, { ok: false, error: 'captcha' });
  try {
    await addVote(env.KK_DB, b.d, String(b.q), b.a);
    return json(200, { ok: true, q: await readVotes(env.KK_DB, b.d) });
  } catch { return json(500, { ok: false, error: 'db' }); }
};

export const onRequest = async ({ request }: Ctx) => new Response(null, { status: 405, headers: { allow: 'GET, POST' } });
