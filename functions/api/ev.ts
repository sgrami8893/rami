// 동네 찾기 단계 세기(Cloudflare Pages Function). 설계 메모는 functions/lib/stats.ts.
// POST /api/ev  {"e":"open"}  → 그날 그 단계 개수 +1. 단계 이름 말고는 아무것도 받지 않는다(IP·기기·쿠키·고른 값 없음).
// GET  /api/ev                → 운영자 통계 화면(검색 제외). 화면이 아래 JSON을 운영자 키로 불러온다.
// GET  /api/ev?days=30 (헤더 x-kk-key: CHECK_ADMIN_KEY) → 최근 N일 단계별 합계·날짜별 개수(JSON)
// 필요한 설정: D1 바인딩 KK_DB(동네 한 표와 같음), 비밀 CHECK_ADMIN_KEY(정보 확인 목록과 같음). 없으면 503 → 화면은 조용히 넘어간다.
import { FUNNEL, EXTRA, isEv, addEv, readFunnel } from '../lib/stats.ts';
import { json, sameOrigin, sameKey, type D1Like } from '../lib/participate.ts';

interface Env { KK_DB?: D1Like; CHECK_ADMIN_KEY?: string }
type Ctx = { request: Request; env: Env };

export const onRequestPost = async ({ request, env }: Ctx) => {
  if (!env.KK_DB) return new Response(null, { status: 503 });
  if (!sameOrigin(request)) return new Response(null, { status: 403 });
  // sendBeacon은 text/plain으로 보낸다. 몸통은 짧은 JSON 하나뿐
  let e: unknown = null;
  try { const t = (await request.text()).slice(0, 100); e = (JSON.parse(t) as { e?: unknown })?.e; } catch { /* 아래에서 400 */ }
  if (!isEv(e)) return new Response(null, { status: 400 });
  try { await addEv(env.KK_DB, e); return new Response(null, { status: 204 }); } catch { return new Response(null, { status: 500 }); }
};

export const onRequestGet = async ({ request, env }: Ctx) => {
  const u = new URL(request.url);
  if (!u.searchParams.has('days')) return new Response(PAGE, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow' } });
  if (!env.KK_DB || !env.CHECK_ADMIN_KEY) return json(503, { ok: false, error: 'not_configured' });
  if (!sameKey(request.headers.get('x-kk-key'), env.CHECK_ADMIN_KEY)) return json(403, { ok: false, error: 'forbidden' });
  try { return json(200, { ok: true, steps: FUNNEL, extra: EXTRA, ...(await readFunnel(env.KK_DB, Number(u.searchParams.get('days')))) }); }
  catch { return json(500, { ok: false, error: 'db' }); }
};

export const onRequest = async () => new Response(null, { status: 405, headers: { allow: 'GET, POST' } });

// 운영자 화면: 키를 넣으면 단계별 막대(시작한 사람 중 몇 %)와 날짜별 표. 키는 이 탭 안에서만 기억(sessionStorage).
const PAGE = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow">
<title>동네 찾기 통계 | 동네콕콕 운영</title>
<style>
:root{--ink:#1f2a27;--ink2:#5b6763;--line:#dfe6e3;--bg:#fff;--soft:#eef4f2;--acc:#3B7366}
body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.6 system-ui,-apple-system,"Apple SD Gothic Neo","Malgun Gothic",sans-serif}
main{max-width:760px;margin:0 auto;padding:24px 16px 48px}
h1{font-size:22px;margin:0 0 4px}p{margin:4px 0;color:var(--ink2)}
form{display:flex;gap:8px;flex-wrap:wrap;margin:16px 0}
input,select,button{font:inherit;padding:8px 12px;border:1px solid var(--line);border-radius:10px;background:#fff;color:var(--ink)}
input{flex:1;min-width:200px}button{background:var(--acc);border-color:var(--acc);color:#fff;cursor:pointer}
.row{display:grid;grid-template-columns:minmax(150px,1fr) 2fr 90px;gap:10px;align-items:center;padding:8px 0;border-bottom:1px solid var(--line)}
.bar{height:12px;background:var(--soft);border-radius:6px;overflow:hidden}.bar i{display:block;height:100%;background:var(--acc)}
.num{text-align:right;font-variant-numeric:tabular-nums}.big{font-size:28px;font-weight:700;color:var(--acc)}
table{width:100%;border-collapse:collapse;margin-top:12px;font-size:14px;font-variant-numeric:tabular-nums}th,td{padding:6px 4px;border-bottom:1px solid var(--line);text-align:right}th:first-child,td:first-child{text-align:left}
.wrap{overflow-x:auto}
</style></head><body><main>
<h1>동네 찾기 통계</h1>
<p>동네 찾기를 처음부터 시작한 사람이 어느 단계까지 갔는지 날짜별 개수만 모아요. 누가 무엇을 골랐는지는 남지 않아요.</p>
<p>페이지 방문 수·어디서 들어왔는지는 Cloudflare 대시보드 → Web Analytics에서 봐요.</p>
<form id="f"><input id="k" type="password" autocomplete="current-password" placeholder="운영자 키(CHECK_ADMIN_KEY)" aria-label="운영자 키" required>
<select id="d" aria-label="기간"><option value="7">최근 7일</option><option value="30" selected>최근 30일</option><option value="90">최근 90일</option></select><button>보기</button></form>
<p id="me" style="margin-top:8px"><label><input id="mec" type="checkbox" style="flex:none;min-width:0;width:auto;margin-right:6px">이 기기(브라우저)는 동네 찾기 숫자에 세지 않기</label> <small>— 운영자·점검 때 누른 것이 섞이지 않게. 주소 끝에 ?me=1을 붙여 열어도 켜져요.</small></p>
<div id="out" aria-live="polite"></div>
</main><script>
const $=(s)=>document.querySelector(s),out=$('#out');
// 운영자·점검 기기 빼기(2026-12-07: 지난주 57번 중 대부분이 우리 점검·시험이었다). 이 기기 저장소에 표시만 하고, 화면 쪽(src/scripts/funnel.ts ME_KEY)이 읽는다
const ME='kk:ev:me';
try{if(new URLSearchParams(location.search).get('me')==='1')localStorage.setItem(ME,'1');$('#mec').checked=localStorage.getItem(ME)==='1'}catch{}
$('#mec').addEventListener('change',(e)=>{try{e.target.checked?localStorage.setItem(ME,'1'):localStorage.removeItem(ME)}catch{}});
const esc=(s)=>String(s).replace(/[&<>"']/g,(c)=>'&#'+c.charCodeAt(0)+';');
try{$('#k').value=sessionStorage.getItem('kk:ev:key')||''}catch{}
async function load(){
  const key=$('#k').value.trim();if(!key)return;
  out.textContent='불러오는 중…';
  const r=await fetch('/api/ev?days='+$('#d').value,{headers:{'x-kk-key':key}}).catch(()=>null);
  if(!r||!r.ok){out.textContent=r&&r.status===403?'키가 맞지 않아요.':r&&r.status===503?'아직 설정이 안 됐어요(KK_DB, CHECK_ADMIN_KEY).':'불러오지 못했어요.';return}
  try{sessionStorage.setItem('kk:ev:key',key)}catch{}
  const j=await r.json(),t=j.total;
  let h='<p>'+esc(j.from)+' ~ '+esc(j.to)+'</p>';
  h+='<p style="margin-top:12px">끝까지 해 본 비율(결과 목록까지)</p><div class="big">'+(j.rate.list==null?'–':j.rate.list+'%')+'</div>';
  h+='<div style="margin-top:16px">'+j.steps.map((s)=>{const p=j.rate[s.k];return '<div class="row"><span>'+esc(s.t)+'</span><span class="bar"><i style="width:'+(p==null?0:Math.min(p,100))+'%"></i></span><span class="num">'+t[s.k].toLocaleString('ko-KR')+(p==null?'':' · '+p+'%')+'</span></div>'}).join('')+'</div>';
  h+=j.extra.map((s)=>'<p style="margin-top:8px">'+esc(s.t)+': <b>'+t[s.k].toLocaleString('ko-KR')+'</b></p>').join('');
  const ks=[...j.steps,...j.extra];
  h+='<div class="wrap"><table><thead><tr><th>날짜</th>'+ks.map((s)=>'<th title="'+esc(s.t)+'">'+esc(s.k)+'</th>').join('')+'</tr></thead><tbody>'+(j.days.map((d)=>'<tr><td>'+esc(d.day)+'</td>'+ks.map((s)=>'<td>'+d.n[s.k]+'</td>').join('')+'</tr>').join('')||'<tr><td colspan="'+(ks.length+1)+'">아직 모인 숫자가 없어요.</td></tr>')+'</tbody></table></div>';
  out.innerHTML=h;
}
$('#f').addEventListener('submit',(e)=>{e.preventDefault();load()});
if($('#k').value)load();
</script></body></html>`;
