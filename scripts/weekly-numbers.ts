// 매주 월요일 숫자 세 개 모으기(.github/workflows/weekly-numbers.yml). 계산·글은 scripts/lib/weekly.ts.
//   node scripts/weekly-numbers.ts [--out weekly.md] [--json weekly.json] [--sample 100]
// 키가 없으면 그 칸만 '연결 전'으로 쓰고 나머지는 그대로 낸다(실패로 멈추지 않음). 키 만드는 법: docs/weekly-numbers.md
//   CF_ANALYTICS_TOKEN(없으면 CLOUDFLARE_API_TOKEN) + CLOUDFLARE_ACCOUNT_ID [+ CF_SITE_TAG] → 방문
//   GSC_SA_JSON(구글 서비스 계정 키 JSON 통째로) [+ GSC_SITE] → 검색 노출·클릭, 색인 비율
//   CHECK_ADMIN_KEY → 동네 찾기 단계 수(/api/ev)
import { writeFile } from 'node:fs/promises';
import { createSign } from 'node:crypto';
import { lastWeeks, kstStartIso, sumKok, sumKokSteps, sumErrs, report, type Numbers, type Week } from './lib/weekly.ts';

const args = process.argv.slice(2);
const arg = (k: string, d = '') => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const SITE = (process.env.SITE_URL || 'https://dongnekokkok.kr').replace(/\/$/, '');
const env = (k: string) => (process.env[k] || '').trim();
const UA = 'dongnekokkok-weekly-numbers (GitHub Actions)';
const short = (e: unknown) => String((e as Error)?.message ?? e).slice(0, 120);
// 모든 요청은 25초 안에 끝나야 한다(한 곳이 멈춰도 나머지 숫자는 낸다)
const fetch = (u: string, o: RequestInit = {}) => globalThis.fetch(u, { ...o, signal: AbortSignal.timeout(25_000) });
const T0 = Date.now(), took: string[] = [];
const lap = (k: string) => { took.push(`${k} ${Math.round((Date.now() - T0) / 1000)}s`); console.log(`[weekly] ${k} 끝 ${Math.round((Date.now() - T0) / 1000)}s`); };

const weeks = lastWeeks();
const out: Numbers = { weeks, visits: { last: null, prev: null }, google: { last: null, prev: null }, kok: { last: null, prev: null } };

// 1) Cloudflare Web Analytics(GraphQL rumPageloadEventsAdaptiveGroups)
async function cfWeek(token: string, account: string, w: Week) {
  const f: Record<string, unknown>[] = [{ datetime_geq: kstStartIso(w.from) }, { datetime_lt: kstStartIso(new Date(Date.parse(w.to + 'T00:00:00Z') + 864e5).toISOString().slice(0, 10)) }];
  if (env('CF_SITE_TAG')) f.push({ siteTag: env('CF_SITE_TAG') });
  const query = `query($a:String!,$f:AccountRumPageloadEventsAdaptiveGroupsFilter_InputObject){viewer{accounts(filter:{accountTag:$a}){rumPageloadEventsAdaptiveGroups(limit:1,filter:$f){count sum{visits}}}}}`;
  const r = await fetch('https://api.cloudflare.com/client/v4/graphql', {
    method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json', 'user-agent': UA },
    body: JSON.stringify({ query, variables: { a: account, f: { AND: f } } }),
  });
  const j = await r.json() as { data?: { viewer: { accounts: { rumPageloadEventsAdaptiveGroups: { count: number; sum: { visits: number } }[] }[] } }; errors?: { message: string }[] };
  if (j.errors?.length) throw new Error(j.errors[0].message);
  const g = j.data?.viewer.accounts[0]?.rumPageloadEventsAdaptiveGroups[0];
  return { visits: g?.sum.visits ?? 0, views: g?.count ?? 0 };
}
/** 지난주 날짜·주소별 페이지 본 수(동네 찾기로 들어오는 길을 보려고, 2026-12-07). 실행 기록에만 쓰고, /kok/ 합계는 보고 한 줄에 */
async function cfPaths(token: string, account: string, w: Week) {
  const f: Record<string, unknown>[] = [{ datetime_geq: kstStartIso(w.from) }, { datetime_lt: kstStartIso(new Date(Date.parse(w.to + 'T00:00:00Z') + 864e5).toISOString().slice(0, 10)) }];
  if (env('CF_SITE_TAG')) f.push({ siteTag: env('CF_SITE_TAG') });
  const query = `query($a:String!,$f:AccountRumPageloadEventsAdaptiveGroupsFilter_InputObject){viewer{accounts(filter:{accountTag:$a}){rumPageloadEventsAdaptiveGroups(limit:1000,filter:$f,orderBy:[count_DESC]){count sum{visits} dimensions{date requestPath}}}}}`;
  const r = await fetch('https://api.cloudflare.com/client/v4/graphql', {
    method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json', 'user-agent': UA },
    body: JSON.stringify({ query, variables: { a: account, f: { AND: f } } }),
  });
  const j = await r.json() as { data?: { viewer: { accounts: { rumPageloadEventsAdaptiveGroups: { count: number; sum: { visits: number }; dimensions: { date: string; requestPath: string } }[] }[] } }; errors?: { message: string }[] };
  if (j.errors?.length) throw new Error(j.errors[0].message);
  return j.data?.viewer.accounts[0]?.rumPageloadEventsAdaptiveGroups ?? [];
}
{
  const token = env('CF_ANALYTICS_TOKEN') || env('CLOUDFLARE_API_TOKEN'), account = env('CLOUDFLARE_ACCOUNT_ID');
  if (!token || !account) out.visits.note = 'Cloudflare 키 없음';
  else try { out.visits.last = await cfWeek(token, account, weeks.last); out.visits.prev = await cfWeek(token, account, weeks.prev); }
  catch (e) { out.visits.note = `Cloudflare: ${short(e)}`; console.error('Cloudflare', e); }
  if (token && account) try {
    const g = await cfPaths(token, account, weeks.last);
    const byPath = new Map<string, number>();
    for (const x of g) byPath.set(x.dimensions.requestPath, (byPath.get(x.dimensions.requestPath) ?? 0) + x.count);
    console.log(`[weekly] paths top ${JSON.stringify([...byPath].sort((a, b) => b[1] - a[1]).slice(0, 25))}`);
    for (const x of g.filter((x) => x.dimensions.requestPath === '/' || x.dimensions.requestPath.startsWith('/kok')).sort((a, b) => a.dimensions.date.localeCompare(b.dimensions.date))) console.log(`[weekly] path ${x.dimensions.date} ${x.dimensions.requestPath} views ${x.count} visits ${x.sum.visits}`);
    if (out.visits.last) out.visits.last.kokViews = byPath.get('/kok/') ?? 0;
  } catch (e) { console.error('Cloudflare paths', e); }
  lap('cloudflare');
}

// 2) 구글 서치 콘솔(서비스 계정 → 검색 실적 + URL 검사 표본)
const b64u = (s: string | Buffer) => Buffer.from(s).toString('base64url');
async function googleToken(sa: { client_email: string; private_key: string }) {
  const now = Math.floor(Date.now() / 1000);
  const head = b64u(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = b64u(JSON.stringify({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/webmasters.readonly', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 }));
  const sig = createSign('RSA-SHA256').update(`${head}.${claim}`).sign(sa.private_key).toString('base64url');
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${head}.${claim}.${sig}` }) });
  const j = await r.json() as { access_token?: string; error_description?: string };
  if (!j.access_token) throw new Error(j.error_description || '구글 로그인 실패');
  return j.access_token;
}
async function gapi<T>(tok: string, url: string, body?: unknown): Promise<T> {
  const r = await fetch(url, { method: body ? 'POST' : 'GET', headers: { authorization: `Bearer ${tok}`, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json() as T & { error?: { message: string } };
  if (!r.ok) throw new Error(j.error?.message || `HTTP ${r.status}`);
  return j;
}
async function sitemapUrls(): Promise<string[]> {
  const seen = new Set<string>(), urls: string[] = [];
  const queue = [`${SITE}/sitemap-index.xml`];
  while (queue.length && seen.size < 40) {
    const u = queue.shift()!; if (seen.has(u)) continue; seen.add(u);
    const r = await fetch(u, { headers: { 'user-agent': UA } }).catch(() => null); if (!r?.ok) continue;
    const x = await r.text();
    const locs = [...x.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) => m[1]);
    if (/<sitemapindex/.test(x)) queue.push(...locs); else urls.push(...locs);
  }
  return urls;
}
{
  const raw = env('GSC_SA_JSON');
  if (!raw) { out.google.note = '구글 키 없음'; out.indexNote = '구글 키 없음'; }
  else try {
    const tok = await googleToken(JSON.parse(raw));
    // 속성 이름: 지정이 없으면 도메인 속성 → 주소 속성 순서로 시도
    const cands = env('GSC_SITE') ? [env('GSC_SITE')] : ['sc-domain:dongnekokkok.kr', `${SITE}/`];
    let site = '';
    for (const c of cands) { try { await gapi(tok, `https://searchconsole.googleapis.com/webmasters/v3/sites/${encodeURIComponent(c)}`); site = c; break; } catch { /* 다음 후보 */ } }
    if (!site) throw new Error('서치 콘솔에 서비스 계정이 사용자로 추가되지 않았어요');
    const perf = async (w: Week) => {
      const j = await gapi<{ rows?: { clicks: number; impressions: number }[] }>(tok, `https://searchconsole.googleapis.com/webmasters/v3/sites/${encodeURIComponent(site)}/searchAnalytics/query`, { startDate: w.from, endDate: w.to, dataState: 'all' });
      return { clicks: j.rows?.[0]?.clicks ?? 0, impressions: j.rows?.[0]?.impressions ?? 0 };
    };
    out.google.last = await perf(weeks.last); out.google.prev = await perf(weeks.prev);
    // 색인 비율: 사이트맵 주소에서 고르게 표본을 뽑아 URL 검사(하루 2,000번 한도 안)
    try {
      const all = await sitemapUrls();
      lap(`sitemap ${all.length}`);
      const n = Math.min(Number(arg('--sample', '100')), all.length);
      const step = all.length / Math.max(n, 1), pick = Array.from({ length: n }, (_, i) => all[Math.floor(i * step)]);
      // 5개씩 나란히, 전체 5분 안(넘으면 거기까지 본 것으로 비율을 낸다)
      let indexed = 0, checked = 0, stop = false; const until = Date.now() + 5 * 60e3;
      const work = async () => {
        while (!stop && pick.length && Date.now() < until) {
          const u = pick.shift()!;
          try {
            const j = await gapi<{ inspectionResult?: { indexStatusResult?: { verdict?: string } } }>(tok, 'https://searchconsole.googleapis.com/v1/urlInspection/index:inspect', { inspectionUrl: u, siteUrl: site, languageCode: 'ko' });
            checked++; if (j.inspectionResult?.indexStatusResult?.verdict === 'PASS') indexed++;
          } catch (e) { console.error('inspect', short(e)); if (/quota|rate|permission/i.test(short(e))) stop = true; }
        }
      };
      await Promise.all(Array.from({ length: 5 }, work));
      out.index = { submitted: all.length, checked, indexed };
      if (!checked) out.indexNote = '검사한 주소가 없어요';
    } catch (e) { out.indexNote = `색인 검사: ${short(e)}`; }
  } catch (e) { out.google.note = `구글: ${short(e)}`; out.indexNote = out.google.note; console.error('Google', e); }
  lap('google');
}

// 3) 동네 찾기 단계 수(/api/ev, 운영자 키)
{
  const key = env('CHECK_ADMIN_KEY');
  if (!key) out.kok.note = '운영자 키 없음';
  else try {
    const r = await fetch(`${SITE}/api/ev?days=15`, { headers: { 'x-kk-key': key, 'user-agent': UA } });
    if (!r.ok) throw new Error(r.status === 403 ? '운영자 키가 맞지 않아요' : `HTTP ${r.status}`);
    const j = await r.json() as { days: { day: string; n: Record<string, number> }[] };
    out.kok.last = { ...sumKok(j.days, weeks.last), steps: sumKokSteps(j.days, weeks.last) }; out.kok.prev = sumKok(j.days, weeks.prev);
    // 날짜별 단계 개수(개수만, 개인정보 없음)를 실행 기록에 남긴다 — 우리 점검·시험으로 생긴 날을 가려 보려고
    for (const d of [...j.days].sort((a, b) => a.day.localeCompare(b.day))) console.log(`[weekly] kok ${d.day} ${JSON.stringify(d.n)}`);
  } catch (e) { out.kok.note = `동네 찾기: ${short(e)}`; }
  lap('kok');
}

// 4) 손님 화면 오류(/api/err, 운영자 키, 2026-12-07 자동화 7)
{
  const key = env('CHECK_ADMIN_KEY');
  out.errs = { last: null, prev: null };
  if (!key) out.errs.note = '운영자 키 없음';
  else try {
    const r = await fetch(`${SITE}/api/err?days=15`, { headers: { 'x-kk-key': key, 'user-agent': UA } });
    if (!r.ok) throw new Error(r.status === 403 ? '운영자 키가 맞지 않아요' : `HTTP ${r.status}`);
    const j = await r.json() as { days: { day: string; n: Record<string, number> }[] };
    out.errs = { last: sumErrs(j.days, weeks.last), prev: sumErrs(j.days, weeks.prev) };
  } catch (e) { out.errs.note = `화면 오류: ${short(e)}`; }
  lap('errs');
}

const rep = report(out);
rep.md += `\n\n<!-- 걸린 시간: ${took.join(', ')} -->`;
console.log(rep.md);
if (arg('--out')) await writeFile(arg('--out'), rep.md + '\n');
if (arg('--json')) await writeFile(arg('--json'), JSON.stringify({ ...out, line: rep.line }, null, 2));
