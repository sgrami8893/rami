import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';
import { readFileSync, existsSync } from 'node:fs';
import { SITE_URL, TOOLS, CHECKLIST_VERIFIED } from './src/config.ts';
import { hubNoindexPaths } from './src/lib/hubs.ts';
import { dedupeLots, parkingNoindexPaths } from './scripts/lib/parking.ts';
import { rentNoindexPaths } from './scripts/lib/rent.ts';
import { GUIDES } from './src/lib/guides.ts';
import { LIFE_GUIDES, lifePath } from './src/lib/guides-life.ts';

// 무인발급기: 대체 기기가 없는 상세 페이지는 noindex -> sitemap에서도 제외
const kiosks = JSON.parse(readFileSync(new URL('./src/data/kiosks.json', import.meta.url), 'utf8'));
const noindex = new Set(kiosks.filter((k) => !k.nearby?.length).map((k) => `/muin/${k.sido}/${k.sigungu}/k/${k.id}/`));
// 조건 허브(24h·weekend·registry·family) 중 색인 기준 미달 페이지도 제외 (src/lib/hubs.ts HUB_RULE)
hubNoindexPaths(kiosks, ['seoul', 'gyeonggi', 'incheon']).forEach((p) => noindex.add(p));
if (!CHECKLIST_VERIFIED) noindex.add('/muin/checklist/');
// 주차장: 상세(정보 부족)·얇은 시·군·구·기준 미달 무료 허브는 페이지와 같은 기준으로 사이트맵에서 뺀다
const parkingFile = new URL('./src/data/parking.json', import.meta.url);
if (existsSync(parkingFile)) parkingNoindexPaths(dedupeLots(JSON.parse(readFileSync(parkingFile, 'utf8'))).lots).forEach((p) => noindex.add(p));
// 전월세: 색인 기준 미달 시·군·구·동(scripts/lib/rent.ts RENT_RULE)은 사이트맵에서 뺀다. 실데이터가 없으면 페이지도 없다
const rentFile = new URL('./src/data/rent-stats.json', import.meta.url);
if (existsSync(rentFile)) rentNoindexPaths(JSON.parse(readFileSync(rentFile, 'utf8'))).forEach((p) => noindex.add(p));
// 페이지에 noindex를 직접 단 화면도 사이트맵에서 뺀다(동네 비교는 주소마다 내용이 달라 색인하지 않음)
noindex.add('/rent/compare/');
noindex.add('/my/'); // 담은 곳: 이 브라우저에만 있는 화면(noindex)

// 사이트맵 lastmod: 실제로 내용이 바뀐 날만 적는다(빌드 날짜를 일괄로 적으면 검색엔진이 lastmod를 무시하게 된다).
// 가이드는 글 수정일, 도구 화면은 그 도구 자료를 받은 날. 홈·소개 등 나머지는 적지 않는다.
const readJson = (f) => { const u = new URL(f, import.meta.url); return existsSync(u) ? JSON.parse(readFileSync(u, 'utf8')) : null; };
const day = (iso) => (iso ? new Date(new Date(iso).getTime() + 9 * 3600e3).toISOString().slice(0, 10) : undefined); // 한국 날짜
const rentStats = readJson('./src/data/rent-stats.json');
const parkingReport = readJson('./src/data/parking.report.json');
const toolDate = {
  '/rent/': rentStats && !rentStats.isMock ? day(rentStats.generatedAt) : undefined,
  '/parking/': parkingReport?.fetchedAt ? day(parkingReport.fetchedAt) : undefined,
  '/muin/': kiosks.map((k) => k.baseDate).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d ?? '')).sort().at(-1),
};
const guideDate = new Map([...GUIDES.map((g) => [`/muin/guide/${g.slug}/`, g.modified]), ...LIFE_GUIDES.map((g) => [lifePath(g), g.modified])]);
const lastmodOf = (path) => guideDate.get(path) ?? Object.entries(toolDate).find(([pre, d]) => d && path.startsWith(pre) && !path.includes('/guide/'))?.[1];

// 주차장 한 곳 화면(/parking/…/p/…, 약 5,400개)은 사이트맵에서 뺀다(2026-12-07 검색 노출 스레드). 새 도메인이라 구글이 하루에 보는 양이 적은데
// 사이트맵의 65%가 주차장 한 곳 화면이라 동 화면·집 공부 글이 뒤로 밀렸다. 화면은 그대로 두고 색인도 막지 않음(목록 링크로는 찾아감).
const PARKING_LOT = /^\/parking\/[^/]+\/[^/]+\/p\//;

// 준비 중(status 'soon') 도구 경로는 미리보기 빌드에서 페이지가 생겨도 사이트맵에 넣지 않는다
const notLive = TOOLS.filter((t) => t.status !== 'live').map((t) => t.path);

// 도구별 독립 사이트맵: sitemap-muin-0.xml, sitemap-waste-0.xml … + 허브 공통 페이지는 sitemap-0.xml
const chunks = Object.fromEntries(
  TOOLS.filter((t) => t.status === 'live').map((t) => [t.slug, (item) => (new URL(item.url).pathname.startsWith(t.path) ? item : undefined)]),
);

export default defineConfig({
  site: SITE_URL, // robots.txt 도 이 값으로 생성(src/pages/robots.txt.ts)
  trailingSlash: 'always',
  // 첫 화면까지 왕복 1회를 줄이려고 CSS를 HTML에 넣는다(대부분 검색으로 한 페이지만 보고 나가는 방문이라 이득이 큼).
  // 2026-12-02 따로 떼어(auto) 재 보니 느린 4G 첫 글자가 1.1초→2.0초로 늦어지고(58KB CSS가 그리기를 막음) 지도 스크립트도 그만큼 늦게 돌아 되돌림
  build: { format: 'directory', inlineStylesheets: 'always' },
  // 링크에 손가락·마우스를 올리면 다음 페이지를 미리 받아 둔다(화면에 보이는 링크 전체를 받지는 않음: 데이터 절약)
  prefetch: { prefetchAll: true, defaultStrategy: 'hover' },
  integrations: [sitemap({ filter: (page) => { const p = new URL(page).pathname; return !noindex.has(p) && !notLive.some((t) => p.startsWith(t)) && !PARKING_LOT.test(p); }, chunks,
    serialize: (item) => { const d = lastmodOf(decodeURI(new URL(item.url).pathname)); return d ? { ...item, lastmod: new Date(`${d}T00:00:00+09:00`).toISOString() } : item; } })],
  vite: { plugins: [tailwindcss()] },
});
