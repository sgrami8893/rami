// 사이트 지킴이(2026-12-01). 배포된 사이트를 밖에서 열어 보고 문제를 찾는다(매주 GitHub Actions: .github/workflows/site-health.yml).
//   npm run site-health -- --site https://dongnekokkok.kr [--prev prev.json] [--state next.json] [--out report.md] [--summary all.md] [--json result.json]
//   로컬 빌드 점검: npm run preview 뒤 --site http://localhost:4321 --no-canonical
// 1) 사이트맵: 색인·하위 사이트맵이 제대로 열리는지, 주소가 겹치거나 다른 사이트를 가리키지 않는지, 주소 수가 확 줄지 않았는지
// 2) 사이트맵 속 모든 주소: 200으로 열리는지(HEAD 요청이라 가볍다)
// 3) 이번 주 묶음(몇 주에 걸쳐 전체를 돈다) + 주요 화면: 제목·h1·본문이 있는지, undefined·NaN이 새지 않는지, 페이지 안 링크가 깨지지 않았는지
// 4) 지도·검색 자료(JSON): 열리는지, 비지 않았는지, 건수가 확 줄지 않았는지
// 5) 주요 화면 속도·무게: 아주 느리면 바로, 평소보다 느려진 건 2주 연속일 때만 알린다(한 번 튀는 건 무시)
// 사이트맵 속 정식 주소(도메인을 바꾸면 그 주소)가 열리면 그쪽을 점검한다 → 도메인을 바꿔도 이 파일은 고칠 필요 없다.
import { readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import {
  RULES, type Problem, type SpeedState, parseLocs, isSitemapXml, checkPage, internalLinks, countJson, median, weeklySlice, judgeSpeed, fingerprint, reportMarkdown,
} from './lib/site-health.ts';

const args = process.argv.slice(2);
const arg = (k: string, d = '') => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const START = (arg('--site') || process.env.SITE_URL || 'https://dongnekokkok.kr').trim().replace(/\/$/, '');
const SAMPLE = Number(arg('--sample', '2000'));
const CONC = Number(arg('--concurrency', '6'));
const UA = 'dongnekokkok-site-health (+GitHub Actions weekly check)';

// 주요 화면(속도도 잰다). 없어진 화면은 문제로 알린다
// /muin/은 무인발급기 페이지를 빼며(#252) 첫 화면으로 넘김(public/_redirects 301)이라 뺐다: 넣어 두면 매주 '다른 주소로 넘어감'으로 이슈가 닫히지 않음
const KEY_PAGES = ['/', '/rent/', '/parking/', '/guide/', '/about/'];
// 사이트맵에서 일부러 뺀 주소(before: 이 때보다 앞서 잰 지난 점검과 견줄 때만, UTC). 그 사이 줄어든 건 문제로 치지 않고 알림만(배포가 늦어도 2주는 덮음)
const PLANNED_URL_DROPS = [{ before: '2026-12-21T00:00:00Z', why: '주차장 한 곳 화면(/parking/…/p/…)을 사이트맵에서 뺐어요(#407, 화면·색인은 그대로)' }];
// 지도·검색이 불러오는 자료
const DATA_FILES = ['/search.json', '/geo/muin.json', '/geo/parking.json', '/geo/rent/sgg.json', '/geo/rent/dongs.json', '/geo/area/sido.json', '/geo/area/sgg.json', '/geo/area/tools.json'];

// recheck: 지난번 문제가 있던 페이지(돌아가며 보는 묶음에서 빠져도 고쳐질 때까지 매주 다시 본다)
type State = { at: string; site: string; urls: number; data: Record<string, number>; speed: Record<string, SpeedState>; recheck?: string[] };
const prev: State | null = existsSync(arg('--prev')) ? JSON.parse(await readFile(arg('--prev'), 'utf8')) : null;

const problems: Problem[] = [];
const notes: string[] = [];
const stats: string[] = [];
const add = (kind: Problem['kind'], key: string, text: string) => problems.push({ kind, key, text });
const path = (u: string) => { try { return decodeURI(new URL(u).pathname); } catch { return u; } };
const fmt = (n: number) => n.toLocaleString('ko-KR');

async function req(url: string, method: 'GET' | 'HEAD' = 'GET', tries = 2): Promise<{ status: number; body: string; ms: number; ttfb: number; ctype: string; location: string }> {
  let last = { status: 0, body: '', ms: 0, ttfb: 0, ctype: '', location: '' };
  for (let t = 0; t < tries; t++) {
    const t0 = performance.now();
    try {
      const r = await fetch(url, { method, redirect: 'manual', headers: { 'user-agent': UA, 'accept-encoding': 'gzip, br' }, signal: AbortSignal.timeout(30_000) });
      const ttfb = performance.now() - t0;
      const body = method === 'GET' ? await r.text() : '';
      last = { status: r.status, body, ms: performance.now() - t0, ttfb, ctype: r.headers.get('content-type') ?? '', location: r.headers.get('location') ?? '' };
      if (r.status === 405 && method === 'HEAD') return req(url, 'GET', tries);
      if (r.status < 500 && r.status !== 429) return last;
    } catch (e) { last = { ...last, status: 0, body: String((e as Error).message) }; }
    await new Promise((ok) => setTimeout(ok, 2000 * (t + 1)));
  }
  return last;
}

async function pool<T, R>(items: T[], fn: (x: T) => Promise<R>, n = CONC): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k]); } }));
  return out;
}
const statusText = (s: number) => (s === 0 ? '응답 없음' : s === 404 ? '없는 페이지(404)' : s >= 300 && s < 400 ? `다른 주소로 넘어감(${s})` : `오류 ${s}`);

// ── 1) 사이트맵과 점검할 주소 정하기 ──
let SITE = START;
let pageUrls: string[] = [];
async function readSitemap(origin: string): Promise<{ ok: boolean; locs: string[]; children: string[] }> {
  const idx = await req(`${origin}/sitemap-index.xml`);
  if (idx.status !== 200 || !isSitemapXml(idx.body, 'index')) return { ok: false, locs: [], children: [] };
  return { ok: true, locs: [], children: parseLocs(idx.body) };
}
const home = await req(`${START}/`);
if (home.status !== 200) {
  add('site', 'site:down', `첫 화면(${START}/)이 열리지 않아요: ${statusText(home.status)}`);
} else {
  let sm = await readSitemap(START);
  // 사이트맵이 다른 주소(정식 도메인)를 가리키면, 그 주소가 열릴 때 그쪽을 점검한다
  const canon = sm.children[0] ? new URL(sm.children[0]).origin : START;
  if (canon !== START && args.includes('--no-canonical')) notes.push(`사이트맵은 ${canon} 주소를 쓰지만, 요청대로 ${START}에서 점검했어요`);
  else if (canon !== START) {
    const alt = await readSitemap(canon);
    if (alt.ok) { SITE = canon; sm = alt; notes.push(`사이트맵 속 정식 주소 ${canon}에서 점검했어요`); }
    else add('sitemap', 'sitemap:canon-down', `사이트맵 속 주소(${canon})가 열리지 않아요. 도메인 연결이나 Cloudflare의 SITE_URL 값을 확인해 주세요`);
  }
  if (!sm.ok) add('sitemap', 'sitemap:index', `${START}/sitemap-index.xml 이 열리지 않거나 사이트맵 형식이 아니에요`);
  if (sm.ok && !sm.children.length) add('sitemap', 'sitemap:empty-index', '사이트맵 색인에 하위 사이트맵이 하나도 없어요');
  const seen = new Map<string, number>();
  const otherHost = new Set<string>();
  const local = (u: string) => (SITE === new URL(u).origin ? u : `${SITE}${new URL(u).pathname}`); // --no-canonical일 때 같은 경로를 이 사이트에서
  for (const child of sm.children) {
    const r = await req(local(child));
    const name = path(child);
    if (r.status !== 200 || !isSitemapXml(r.body, 'urlset')) { add('sitemap', `sitemap:child:${name}`, `${name} 사이트맵이 열리지 않거나 형식이 깨졌어요(${statusText(r.status)})`); continue; }
    const locs = parseLocs(r.body);
    if (!locs.length) add('sitemap', `sitemap:child-empty:${name}`, `${name} 사이트맵에 주소가 하나도 없어요`);
    for (const l of locs) {
      seen.set(l, (seen.get(l) ?? 0) + 1);
      if (new URL(l).origin !== new URL(sm.children[0]).origin) otherHost.add(new URL(l).origin);
    }
    const badLastmod = [...r.body.matchAll(/<lastmod>([^<]+)<\/lastmod>/g)].filter((m) => Number.isNaN(Date.parse(m[1]))).length;
    if (badLastmod) add('sitemap', `sitemap:lastmod:${name}`, `${name} 사이트맵 날짜(lastmod) ${badLastmod}개가 날짜 형식이 아니에요`);
  }
  const dup = [...seen].filter(([, n]) => n > 1).length;
  if (dup) add('sitemap', 'sitemap:dup', `사이트맵에 같은 주소가 두 번 이상 들어간 게 ${fmt(dup)}개예요`);
  if (otherHost.size) add('sitemap', 'sitemap:host', `사이트맵에 다른 사이트 주소가 섞여 있어요: ${[...otherHost].join(', ')}`);
  pageUrls = [...seen.keys()].map(local);
  stats.push(`사이트맵 주소 ${fmt(pageUrls.length)}개`);
  // 일부러 줄인 것: 지난 점검이 그 변경 배포 전에 쟀으면 문제 대신 알림만(다음 주부터는 줄어든 숫자끼리 견줌)
  const planned = prev?.urls && pageUrls.length < prev.urls * (1 - RULES.urlDrop) ? PLANNED_URL_DROPS.find((d) => prev.at < d.before) : undefined;
  if (planned) notes.push(`사이트맵 주소가 지난주 ${fmt(prev!.urls)}개 → ${fmt(pageUrls.length)}개로 줄었어요. 일부러 뺀 거예요: ${planned.why}`);
  else if (prev?.urls && pageUrls.length < prev.urls * (1 - RULES.urlDrop))
    add('sitemap', 'sitemap:drop', `사이트맵 주소가 지난주 ${fmt(prev.urls)}개 → ${fmt(pageUrls.length)}개로 확 줄었어요(페이지가 빠졌을 수 있어요)`);
}

// ── 2) 사이트맵 속 모든 주소가 열리는지(HEAD) ──
const okUrl = new Set<string>();
const heads = await pool(pageUrls, async (u) => ({ u, r: await req(u, 'HEAD') }));
const deadPages = heads.filter(({ r }) => r.status !== 200);
for (const { u, r } of heads) if (r.status === 200) okUrl.add(u);
for (const { u, r } of deadPages) add('page', `dead:${path(u)}`, `${path(u)} — 사이트맵에 있는데 ${statusText(r.status)}`);

// ── 3) 이번 주 묶음 + 주요 화면 내용·링크 ──
const { pick, week, weeks } = weeklySlice(pageUrls, SAMPLE);
const keyUrls = KEY_PAGES.map((p) => `${SITE}${p}`);
const recheck = new Set<string>();
const again = (prev?.recheck ?? []).map((p) => `${SITE}${p}`);
const toRead = [...new Set([...keyUrls, ...again, ...pick])];
const linkFrom = new Map<string, string>(); // 링크 → 처음 본 페이지
const pages = await pool(toRead, async (u) => ({ u, r: await req(u) }));
for (const { u, r } of pages) {
  if (r.status !== 200) { if (!deadPages.some((d) => d.u === u)) add('page', `dead:${path(u)}`, `${path(u)} — ${statusText(r.status)}`); continue; }
  okUrl.add(u);
  if (!r.ctype.includes('html')) continue;
  for (const t of checkPage(r.body, path(u))) { add('page', `content:${t}`, t); recheck.add(new URL(u).pathname); }
  for (const l of internalLinks(r.body, u)) if (!linkFrom.has(l)) linkFrom.set(l, u);
}
stats.push(`내용 확인 ${fmt(toRead.length)}쪽(지난번 문제 페이지 ${again.length}쪽 포함, 사이트맵을 ${weeks}주에 나눠 도는 중, 이번이 ${week + 1}번째 묶음)`);

const links = [...linkFrom.keys()].filter((l) => !okUrl.has(l));
const linkRes = await pool(links, async (l) => ({ l, r: await req(l, 'HEAD') }));
let broken = 0;
for (const { l, r } of linkRes) {
  // 끝에 /를 빼먹은 내부 링크는 Cloudflare가 /붙은 주소로 넘겨 준다(308) → 열리면 문제 아님
  if (r.status >= 300 && r.status < 400 && r.location) { const n = await req(new URL(r.location, l).href, 'HEAD'); if (n.status === 200) continue; }
  if (r.status === 200) continue;
  broken++;
  recheck.add(new URL(linkFrom.get(l)!).pathname);
  add('link', `link:${path(l)}`, `${path(linkFrom.get(l)!)} 안의 링크 ${path(l)} — ${statusText(r.status)}`);
}
stats.push(`페이지 안 링크 ${fmt(linkFrom.size)}개 확인(깨진 것 ${broken}개)`);

// ── 4) 지도·검색 자료 ──
const data: Record<string, number> = {};
if (pageUrls.length || home.status === 200) {
  for (const f of DATA_FILES) {
    const r = await req(`${SITE}${f}`);
    if (r.status !== 200) { add('data', `data:${f}`, `${f} 자료가 열리지 않아요: ${statusText(r.status)}`); continue; }
    let n = 0;
    try { n = countJson(JSON.parse(r.body)); } catch { add('data', `data:${f}`, `${f} 자료가 깨졌어요(JSON 형식 아님)`); continue; }
    data[f] = n;
    if (!n) add('data', `data:${f}`, `${f} 자료가 비어 있어요(지도·검색에 아무것도 안 나와요)`);
    else if (prev?.data?.[f] && n < prev.data[f] * (1 - RULES.dataDrop)) add('data', `data-drop:${f}`, `${f} 자료가 지난주 ${fmt(prev.data[f])}건 → ${fmt(n)}건으로 확 줄었어요`);
  }
  stats.push(`자료: ${Object.entries(data).map(([f, n]) => `${f} ${fmt(n)}`).join(' · ')}`);
}

// ── 5) 주요 화면 속도·무게(한 번 데운 뒤 5번 재서 중앙값) ──
const speed: Record<string, SpeedState> = {};
for (const u of keyUrls) {
  const p = path(u);
  const first = await req(u);
  if (first.status !== 200) continue;
  const runs: number[] = [];
  for (let i = 0; i < 5; i++) { const r = await req(u, 'GET', 1); if (r.status === 200) runs.push(r.ms); }
  if (!runs.length) continue;
  const cur = { ms: Math.round(median(runs)), kb: Math.round(Buffer.byteLength(first.body) / 1024) };
  const j = judgeSpeed(p, cur, prev?.speed?.[p]);
  speed[p] = j.state;
  problems.push(...j.problems);
}
stats.push(`속도(중앙값): ${Object.entries(speed).map(([p, s]) => `${p} ${(s.ms / 1000).toFixed(2)}초·${s.kb}KB`).join(' · ')}`);
if (!prev) notes.push('첫 점검이라 지난주와 비교한 항목(주소 수·자료 건수·속도 변화)은 다음 주부터 봐요');

// ── 6) 동네 한 표·정보 확인 저장소(Cloudflare D1 KK_DB). 503이면 바인딩이 빠져 두 칸이 화면에서 숨은 상태 ──
for (const [name, u] of [['동네 한 표', '/api/vote?d=11440123'], ['정보 확인', '/api/check?p=A1401315']] as const) {
  const r = await req(new URL(u, SITE).href, 'GET', 2);
  let ok = false; try { ok = r.status === 200 && JSON.parse(r.body).ok === true; } catch { /* 아래에서 알림 */ }
  if (ok) stats.push(`${name} 저장소 연결됨`);
  else add('site', `api:${u.split('?')[0]}`, r.status === 503 ? `${name} 저장소(D1 KK_DB)가 연결돼 있지 않아 화면에서 숨어 있어요 → docs/participate.md` : `${name} 저장소 응답이 이상해요(HTTP ${r.status})`);
}

// ── 결과 ──
const state: State = { at: new Date().toISOString(), site: SITE, urls: pageUrls.length || prev?.urls || 0, data: { ...prev?.data, ...data }, speed: { ...prev?.speed, ...speed }, recheck: [...recheck].slice(0, 300) };
const md = reportMarkdown({ site: SITE, problems, notes, stats });
const fp = fingerprint(problems);
if (arg('--state')) await writeFile(arg('--state'), JSON.stringify(state, null, 1));
if (arg('--out')) await writeFile(arg('--out'), md);
if (arg('--summary')) await writeFile(arg('--summary'), reportMarkdown({ site: SITE, problems, notes, stats, limit: 5000 }));
if (arg('--json')) await writeFile(arg('--json'), JSON.stringify({ site: SITE, count: problems.length, fingerprint: fp, problems }, null, 1));
console.log(md);
console.log(`\n문제 ${problems.length}개 · 지문 ${fp}`);
