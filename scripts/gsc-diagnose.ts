// 구글 색인이 왜 안 되는지 보기(2026-12-07). 서치 콘솔 API로 사이트맵 제출 상태와 갈래별 표본 주소의 URL 검사 결과를 표로 낸다.
//   node scripts/gsc-diagnose.ts [--per 6]   (GSC_SA_JSON 필요, 읽기 전용)
// 결과는 Actions 요약(GITHUB_STEP_SUMMARY)과 로그에 남는다. 하루 URL 검사 한도 2,000번 안에서 50번 남짓만 쓴다.
import { appendFile } from 'node:fs/promises';
import { createSign } from 'node:crypto';

const args = process.argv.slice(2);
const per = Number(args[args.indexOf('--per') + 1] || 6) || 6;
const SITE = (process.env.SITE_URL || 'https://dongnekokkok.kr').replace(/\/$/, '');
const raw = (process.env.GSC_SA_JSON || '').trim();
if (!raw) { console.log('GSC_SA_JSON 없음'); process.exit(0); }
const fetch = (u: string, o: RequestInit = {}) => globalThis.fetch(u, { ...o, signal: AbortSignal.timeout(25_000) });
const b64u = (s: string | Buffer) => Buffer.from(s).toString('base64url');
async function token(sa: { client_email: string; private_key: string }) {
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
  const urls: string[] = [], queue = [`${SITE}/sitemap-index.xml`];
  for (let i = 0; queue.length && i < 40; i++) {
    const x = await (await fetch(queue.shift()!)).text();
    const locs = [...x.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) => m[1]);
    if (/<sitemapindex/.test(x)) queue.push(...locs); else urls.push(...locs);
  }
  return urls;
}

const lines: string[] = ['## 구글 색인 진단', ''];
const tok = await token(JSON.parse(raw));
const site = process.env.GSC_SITE || 'sc-domain:dongnekokkok.kr';
// 1) 사이트맵 제출 상태
try {
  const j = await gapi<{ sitemap?: { path: string; lastSubmitted?: string; lastDownloaded?: string; isPending?: boolean; errors?: string; warnings?: string; contents?: { type: string; submitted: string; indexed?: string }[] }[] }>(tok, `https://searchconsole.googleapis.com/webmasters/v3/sites/${encodeURIComponent(site)}/sitemaps`);
  lines.push('### 사이트맵', '| 주소 | 제출 | 구글이 받아 감 | 대기 | 오류/경고 | 주소 수 |', '|---|---|---|---|---|---|');
  for (const s of j.sitemap ?? []) lines.push(`| ${s.path.replace(SITE, '')} | ${s.lastSubmitted?.slice(0, 16) ?? '-'} | ${s.lastDownloaded?.slice(0, 16) ?? '-'} | ${s.isPending ? '예' : '아니오'} | ${s.errors ?? 0}/${s.warnings ?? 0} | ${(s.contents ?? []).map((c) => `${c.type} ${c.submitted}`).join(', ')} |`);
  lines.push('');
} catch (e) { lines.push(`사이트맵 조회 실패: ${(e as Error).message}`, ''); }

// 2) 갈래별 표본 URL 검사
const all = await sitemapUrls();
const group = (u: string) => { const p = new URL(u).pathname.split('/').filter(Boolean); return p.length === 0 ? '(홈)' : p.length === 1 ? `/${p[0]}/ 첫 화면` : `/${p[0]}/`; };
const byG = new Map<string, string[]>();
for (const u of all) { const g = group(u); if (!byG.has(g)) byG.set(g, []); byG.get(g)!.push(u); }
const pick: string[] = [];
for (const [, us] of byG) { const n = Math.min(per, us.length), st = us.length / n; for (let i = 0; i < n; i++) pick.push(us[Math.floor(i * st)]); }
type R = { indexStatusResult?: { verdict?: string; coverageState?: string; robotsTxtState?: string; indexingState?: string; pageFetchState?: string; lastCrawlTime?: string; googleCanonical?: string; userCanonical?: string; crawledAs?: string; referringUrls?: string[]; sitemap?: string[] } };
const rows: { g: string; u: string; r: R['indexStatusResult'] | null; err?: string }[] = [];
const q = [...pick];
await Promise.all(Array.from({ length: 4 }, async () => {
  while (q.length) {
    const u = q.shift()!;
    try { const j = await gapi<{ inspectionResult?: R }>(tok, 'https://searchconsole.googleapis.com/v1/urlInspection/index:inspect', { inspectionUrl: u, siteUrl: site, languageCode: 'ko' }); rows.push({ g: group(u), u, r: j.inspectionResult?.indexStatusResult ?? null }); }
    catch (e) { rows.push({ g: group(u), u, r: null, err: (e as Error).message.slice(0, 80) }); }
  }
}));
const tally = new Map<string, number>();
for (const x of rows) { const k = x.r?.coverageState ?? x.err ?? '?'; tally.set(k, (tally.get(k) ?? 0) + 1); }
lines.push(`### 상태 모음 (사이트맵 ${all.length}개 중 ${rows.length}개 검사)`, ...[...tally].sort((a, b) => b[1] - a[1]).map(([k, n]) => `- ${k}: ${n}`), '');
lines.push('### 갈래별', '| 갈래 | 사이트맵 수 | 검사 | 색인됨 | 상태 |', '|---|---|---|---|---|');
for (const [g, us] of byG) {
  const rs = rows.filter((x) => x.g === g), t = new Map<string, number>();
  for (const x of rs) { const k = x.r?.coverageState ?? x.err ?? '?'; t.set(k, (t.get(k) ?? 0) + 1); }
  lines.push(`| ${g} | ${us.length} | ${rs.length} | ${rs.filter((x) => x.r?.verdict === 'PASS').length} | ${[...t].map(([k, n]) => `${k} ${n}`).join(' · ')} |`);
}
lines.push('', '### 주소마다', '| 주소 | 상태 | 마지막 크롤 | 가져오기 | robots | 색인 허용 | 구글 정규 주소 |', '|---|---|---|---|---|---|---|');
for (const x of rows.sort((a, b) => a.u.localeCompare(b.u))) {
  const r = x.r;
  lines.push(`| ${decodeURIComponent(x.u.replace(SITE, ''))} | ${r?.coverageState ?? x.err ?? '-'} | ${r?.lastCrawlTime?.slice(0, 16) ?? '-'} | ${r?.pageFetchState ?? '-'} | ${r?.robotsTxtState ?? '-'} | ${r?.indexingState ?? '-'} | ${r?.googleCanonical && r.googleCanonical !== x.u ? decodeURIComponent(r.googleCanonical.replace(SITE, '')) : '같음'} |`);
}
const md = lines.join('\n');
console.log(md);
if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, md + '\n');
