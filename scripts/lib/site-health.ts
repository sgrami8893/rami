// 사이트 지킴이(2026-12-01) 순수 함수: 사이트맵 읽기, HTML 점검, 지난주와 비교. 네트워크는 scripts/site-health.ts가 맡는다.

export type Problem = { key: string; kind: 'link' | 'page' | 'data' | 'speed' | 'sitemap' | 'site'; text: string };

/** 사이트 점검 기준(한 곳에서만 고친다) */
export const RULES = {
  urlDrop: 0.1, // 사이트맵 주소 수가 지난주보다 10% 넘게 줄면
  dataDrop: 0.2, // 지도·검색 자료 건수가 20% 넘게 줄면
  minText: 120, // 본문 글자가 이보다 적으면 '거의 빈 화면'
  slowHardMs: 4000, // 이 시간을 넘기면 바로 알림(중앙값)
  slowRatio: 1.8, slowFloorMs: 1200, // 지난주의 1.8배 이상 + 1.2초 이상이 2주 연속이면 알림
  heavyRatio: 1.3, heavyFloorKB: 400, // HTML이 지난주의 1.3배 이상 + 400KB 이상
};

const decode = (s: string) =>
  s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'").replace(/&nbsp;/g, ' ');

/** <loc> 목록(사이트맵 색인이면 하위 사이트맵 주소) */
export function parseLocs(xml: string): string[] {
  return [...xml.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/g)].map((m) => decode(m[1]));
}

export function isSitemapXml(xml: string, kind: 'index' | 'urlset'): boolean {
  const tag = kind === 'index' ? 'sitemapindex' : 'urlset';
  return xml.includes(`<${tag}`) && xml.includes(`</${tag}>`);
}

/** 사람이 보는 글자만(스크립트·스타일·태그 제거) */
export function visibleText(html: string): string {
  return decode(
    html
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(/<(script|style|noscript|template|svg)\b[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<[^>]+>/g, ' '),
  ).replace(/\s+/g, ' ').trim();
}

/** 같은 사이트 안 링크·자원(a·link·img·script). 해시는 떼고, 다른 사이트·mailto 등은 뺀다 */
export function internalLinks(html: string, pageUrl: string): string[] {
  const origin = new URL(pageUrl).origin;
  const out = new Set<string>();
  const noScript = html.replace(/<script\b(?![^>]*\bsrc=)[^>]*>[\s\S]*?<\/script>/gi, ' ');
  for (const m of noScript.matchAll(/<(a|link|img|script|source)\b[^>]*?\s(href|src)\s*=\s*("([^"]*)"|'([^']*)')/gi)) {
    const raw = decode(m[4] ?? m[5] ?? '').trim();
    if (!raw || /^(#|mailto:|tel:|javascript:|data:|blob:|sms:)/i.test(raw)) continue;
    if (m[1].toLowerCase() === 'link' && /rel\s*=\s*["']?(preconnect|dns-prefetch|canonical|alternate)/i.test(m[0])) continue;
    let u: URL;
    try { u = new URL(raw, pageUrl); } catch { continue; }
    if (u.origin !== origin) continue;
    u.hash = '';
    out.add(u.href);
  }
  return [...out];
}

/** 화면에 새어 나온 프로그램 값(undefined·NaN 등) */
export function leakedValues(text: string): string[] {
  const hits = new Set<string>();
  for (const m of text.matchAll(/\b(undefined|NaN|Infinity)\b|\[object Object\]|\bnull(?=\s*(원|건|곳|㎡|평|만|%))/g)) hits.add(m[0]);
  return [...hits];
}

/** 한 페이지 HTML 점검 → 문제 문장 목록 */
export function checkPage(html: string, path: string): string[] {
  const issues: string[] = [];
  const title = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1]?.trim();
  if (!title) issues.push('제목(<title>)이 비어 있어요');
  if (!/<h1\b/i.test(html)) issues.push('큰 제목(h1)이 없어요');
  const text = visibleText(html);
  if (text.length < RULES.minText) issues.push(`글자가 ${text.length}자뿐이라 거의 빈 화면이에요`);
  const leaks = leakedValues(text);
  if (leaks.length) issues.push(`화면에 프로그램 값이 보여요: ${leaks.join(', ')}`);
  if (/(href|src)=["'][^"']*\b(undefined|NaN|null)\b/i.test(html)) issues.push('링크 주소에 undefined·NaN·null이 들어 있어요');
  return issues.map((t) => `${path} — ${t}`);
}

/** JSON 자료 건수: 배열이면 길이, GeoJSON이면 features 수, 아니면 안쪽 끝값(문자열·숫자) 수 */
export function countJson(v: unknown): number {
  if (Array.isArray(v)) return v.length;
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>;
    if (Array.isArray(o.features)) return o.features.length;
    const leaves = (x: unknown, d: number): number =>
      x && typeof x === 'object' && d < 4 ? Object.values(x).reduce((n: number, y) => n + leaves(y, d + 1), 0) : x == null ? 0 : 1;
    return leaves(o, 0);
  }
  return 0;
}

export const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : 0;
};

/** 이번 주 확인할 페이지 묶음: 사이트맵을 몇 주에 걸쳐 돌아가며 전부 본다 */
export function weeklySlice(urls: string[], size: number, now = Date.now()): { pick: string[]; week: number; weeks: number } {
  const sorted = [...urls].sort();
  const weeks = Math.max(1, Math.ceil(sorted.length / size));
  const week = Math.floor(now / (7 * 864e5)) % weeks;
  return { pick: sorted.filter((_, i) => i % weeks === week), week, weeks };
}

export type SpeedState = { ms: number; kb: number; baseMs?: number; slowWeeks?: number };

/** 속도·무게 판정. 한 번 튀는 건 무시하고(2주 연속 느려야 알림), 아주 느리면 바로 알림 */
export function judgeSpeed(path: string, cur: { ms: number; kb: number }, prev?: SpeedState): { state: SpeedState; problems: Problem[] } {
  const problems: Problem[] = [];
  const s = (ms: number) => `${(ms / 1000).toFixed(1)}초`;
  const base = prev?.baseMs ?? prev?.ms;
  const slow = !!base && cur.ms >= base * RULES.slowRatio && cur.ms >= RULES.slowFloorMs;
  const state: SpeedState = { ...cur, baseMs: slow ? base : cur.ms, slowWeeks: slow ? (prev?.slowWeeks ?? 0) + 1 : 0 };
  if (cur.ms >= RULES.slowHardMs) problems.push({ key: `speed:${path}`, kind: 'speed', text: `${path} 여는 데 ${s(cur.ms)} 걸려요(기준 ${s(RULES.slowHardMs)})` });
  else if (slow && state.slowWeeks! >= 2) problems.push({ key: `speed:${path}`, kind: 'speed', text: `${path} ${state.slowWeeks}주째 느려요: ${s(cur.ms)}(평소 ${s(base!)})` });
  if (prev && prev.kb > 0 && cur.kb >= prev.kb * RULES.heavyRatio && cur.kb >= RULES.heavyFloorKB)
    problems.push({ key: `heavy:${path}`, kind: 'speed', text: `${path} 페이지가 ${Math.round(prev.kb)}KB → ${Math.round(cur.kb)}KB로 무거워졌어요` });
  return { state, problems };
}

/** 문제 묶음의 지문: 같은 문제면 같은 값(이슈에 같은 내용을 또 쓰지 않으려고) */
export function fingerprint(problems: Problem[]): string {
  const keys = [...new Set(problems.map((p) => p.key))].sort().join('\n');
  let h = 2166136261;
  for (let i = 0; i < keys.length; i++) h = Math.imul(h ^ keys.charCodeAt(i), 16777619);
  return (h >>> 0).toString(16).padStart(8, '0');
}

const KIND_NAME: Record<Problem['kind'], string> = {
  site: '사이트 접속', sitemap: '사이트맵', link: '깨진 링크', page: '빈 화면·이상한 값', data: '지도·검색 자료', speed: '속도·무게',
};

/** 이슈 본문(쉬운 한국어) */
export function reportMarkdown(o: { site: string; problems: Problem[]; notes: string[]; stats: string[]; limit?: number }): string {
  const limit = o.limit ?? 30;
  const lines: string[] = [];
  if (!o.problems.length) lines.push(`**문제 없어요.** ${o.site}`);
  else {
    lines.push(`**${o.problems.length}가지 문제를 찾았어요.** ${o.site}`, '');
    for (const kind of Object.keys(KIND_NAME) as Problem['kind'][]) {
      const ps = o.problems.filter((p) => p.kind === kind);
      if (!ps.length) continue;
      lines.push(`### ${KIND_NAME[kind]} (${ps.length})`);
      ps.slice(0, limit).forEach((p) => lines.push(`- ${p.text}`));
      if (ps.length > limit) lines.push(`- …그리고 ${ps.length - limit}개 더(실행 기록의 요약에 전부 있어요)`);
      lines.push('');
    }
  }
  if (o.notes.length) lines.push('', '**참고**', ...o.notes.map((n) => `- ${n}`));
  if (o.stats.length) lines.push('', '<details><summary>이번 점검 숫자</summary>', '', ...o.stats.map((s) => `- ${s}`), '</details>');
  return lines.join('\n');
}
