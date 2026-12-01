// 정보 확인(Cloudflare Pages Function). 생활 지도 장소마다 '지금도 있어요 / 문이 잠겨 있어요 / 자리가 달라요 / 없어졌어요'.
// GET  /api/check?p=<장소 id>                       → 최근 90일 '있어요' 인원·마지막 날, 다르다는 인원, 확인 필요 여부
// POST /api/check {p, k:'pharmacy'|'toilet'|..., a, t}  → 그날 개수 +1
// GET  /api/check?list=1 (헤더 x-kk-key: CHECK_ADMIN_KEY) → 운영자용 '확인 필요' 목록(자료 고칠 때)
// 저장은 장소·날짜별 개수만. 누가 눌렀는지는 남기지 않는다.
import { CHECK_KEYS, PLACE_KINDS, isPlace, addCheck, readCheck, flagged, json, sameOrigin, human, readBody, type D1Like } from '../lib/participate.ts';

interface Env { KK_DB?: D1Like; TURNSTILE_SECRET_KEY?: string; TURNSTILE_VERIFY_URL?: string; CHECK_ADMIN_KEY?: string }
type Ctx = { request: Request; env: Env };

export const onRequestGet = async ({ request, env }: Ctx) => {
  if (!env.KK_DB) return json(503, { ok: false, error: 'not_configured' });
  const u = new URL(request.url);
  if (u.searchParams.get('list')) {
    const key = request.headers.get('x-kk-key') ?? '';
    if (!env.CHECK_ADMIN_KEY || key !== env.CHECK_ADMIN_KEY) return json(403, { ok: false, error: 'forbidden' });
    return json(200, { ok: true, list: await flagged(env.KK_DB) });
  }
  const p = u.searchParams.get('p');
  if (!isPlace(p)) return json(400, { ok: false, error: 'bad_request' });
  try { return json(200, { ok: true, ...(await readCheck(env.KK_DB, p)) }, 'public, max-age=30'); } catch { return json(500, { ok: false, error: 'db' }); }
};

export const onRequestPost = async ({ request, env }: Ctx) => {
  if (!env.KK_DB || !env.TURNSTILE_SECRET_KEY) return json(503, { ok: false, error: 'not_configured' });
  if (!sameOrigin(request)) return json(403, { ok: false, error: 'origin' });
  const b = await readBody(request);
  const a = String(b?.a ?? '') as (typeof CHECK_KEYS)[number];
  if (!b || !isPlace(b.p) || !(PLACE_KINDS as readonly string[]).includes(String(b.k)) || !CHECK_KEYS.includes(a)) return json(400, { ok: false, error: 'bad_request' });
  if (!(await human(b.t, env.TURNSTILE_SECRET_KEY, env.TURNSTILE_VERIFY_URL))) return json(400, { ok: false, error: 'captcha' });
  try {
    await addCheck(env.KK_DB, b.p, String(b.k), a);
    return json(200, { ok: true, ...(await readCheck(env.KK_DB, b.p)) });
  } catch { return json(500, { ok: false, error: 'db' }); }
};

export const onRequest = async () => new Response(null, { status: 405, headers: { allow: 'GET, POST' } });
