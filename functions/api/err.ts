// 손님 화면 오류 세기(Cloudflare Pages Function). 설계 메모는 functions/lib/errs.ts.
// POST /api/err  {"k":"TypeError.rent.ours"} → 그날 그 칸 개수 +1. 칸 이름 말고는 아무것도 받지 않는다(메시지·주소·위치·IP·기기 없음).
// GET  /api/err?days=14 (헤더 x-kk-key: CHECK_ADMIN_KEY) → 최근 N일 합계·칸별·날짜별(JSON). 매주 숫자(scripts/weekly-numbers.ts)가 읽는다.
// 필요한 설정: D1 바인딩 KK_DB, 비밀 CHECK_ADMIN_KEY(동네 찾기 통계와 같음). 없으면 503 → 화면은 조용히 넘어간다.
import { isErrKey, addErr, readErrs } from '../lib/errs.ts';
import { json, sameOrigin, sameKey, type D1Like } from '../lib/participate.ts';

interface Env { KK_DB?: D1Like; CHECK_ADMIN_KEY?: string }
type Ctx = { request: Request; env: Env };

export const onRequestPost = async ({ request, env }: Ctx) => {
  if (!env.KK_DB) return new Response(null, { status: 503 });
  if (!sameOrigin(request)) return new Response(null, { status: 403 });
  let k: unknown = null;
  try { const t = (await request.text()).slice(0, 100); k = (JSON.parse(t) as { k?: unknown })?.k; } catch { /* 아래에서 400 */ }
  if (!isErrKey(k)) return new Response(null, { status: 400 });
  try { await addErr(env.KK_DB, k); return new Response(null, { status: 204 }); } catch { return new Response(null, { status: 500 }); }
};

export const onRequestGet = async ({ request, env }: Ctx) => {
  if (!env.KK_DB || !env.CHECK_ADMIN_KEY) return json(503, { ok: false, error: 'not_configured' });
  if (!sameKey(request.headers.get('x-kk-key'), env.CHECK_ADMIN_KEY)) return json(403, { ok: false, error: 'forbidden' });
  try { return json(200, { ok: true, ...(await readErrs(env.KK_DB, Number(new URL(request.url).searchParams.get('days')))) }); }
  catch { return json(500, { ok: false, error: 'db' }); }
};

export const onRequest = async () => new Response(null, { status: 405, headers: { allow: 'GET, POST' } });
