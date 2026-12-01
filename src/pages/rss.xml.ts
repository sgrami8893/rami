// 가이드 글 RSS 2.0 (네이버 서치어드바이저 'RSS 제출'용, 구글도 피드로 인식).
// 사이트맵과 같은 정식 주소(SITE_URL)로 링크를 만든다. 본문 전체가 아니라 요약만 싣는다.
import type { APIRoute } from 'astro';
import { SITE_URL, SITE_NAME } from '../config.ts';
import { GUIDES } from '../lib/guides.ts';
import { LIFE_GUIDES, lifePath } from '../lib/guides-life.ts';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// 날짜만 있는 값은 한국 시간 오전 9시로 본다(RFC 822 형식 필요)
const rfc822 = (d: string) => new Date(`${d}T09:00:00+09:00`).toUTCString();

export const GET: APIRoute = () => {
  // 생활 가이드(/guide/, 전월세·주차)와 무인발급기 가이드(/muin/guide/)를 한 피드에(최근 고친 글이 먼저)
  const all = [...LIFE_GUIDES.map((g) => ({ ...g, path: lifePath(g) })), ...GUIDES.map((g) => ({ ...g, path: `/muin/guide/${g.slug}/` }))];
  const items = all.sort((a, b) => b.modified.localeCompare(a.modified) || a.slug.localeCompare(b.slug));
  const latest = items[0]?.modified ?? '2026-11-25';
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
<channel>
<title>${esc(`${SITE_NAME} 생활 가이드`)}</title>
<link>${SITE_URL}/guide/</link>
<description>전월세 계약·이사, 공영주차장, 무인민원발급기를 쓸 때 알아 두면 좋은 내용을 법령과 공식 안내를 바탕으로 정리했어요.</description>
<language>ko</language>
<lastBuildDate>${rfc822(latest)}</lastBuildDate>
<atom:link href="${SITE_URL}/rss.xml" rel="self" type="application/rss+xml" />
${items.map((g) => `<item>
<title>${esc(g.title)}</title>
<link>${SITE_URL}${g.path}</link>
<guid isPermaLink="true">${SITE_URL}${g.path}</guid>
<description>${esc(g.description)}</description>
<pubDate>${rfc822(g.published)}</pubDate>
</item>`).join('\n')}
</channel>
</rss>
`;
  return new Response(xml, { headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' } });
};
