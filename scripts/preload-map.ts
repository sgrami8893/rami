// 지도 화면 첫 로딩 앞당기기(2026-12-03 개선 20: PC 첫 화면 이름표가 첫 방문에 4~5초).
// 지도 스크립트는 MapView → base → leaflet·지도 종류(explore·rent·pins·my) 순서로 줄줄이 받아졌다(앞 파일을 다 받고 실행해야 다음 import가 시작됨).
// 빌드 뒤 지도 칸이 있는 HTML의 <head>에 <link rel="modulepreload">를 넣어 처음부터 한꺼번에 받게 한다. 파일 이름은 빌드마다 바뀌어 dist/_astro에서 찾는다.
//   npm run build 안에서 astro build 다음에 돈다. 따로: node scripts/preload-map.ts [dist]
import { readdirSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = process.argv[2] ?? 'dist';
const assets = readdirSync(join(root, '_astro'));
const find = (re: RegExp) => assets.find((n) => re.test(n));
const common = [find(/^MapView\.astro_astro_type_script_index_0_lang\.[\w-]+\.js$/), find(/^base\.[\w-]+\.js$/), find(/^leaflet-src\.[\w-]+\.js$/)].filter(Boolean) as string[];
const KIND: Record<string, string | undefined> = Object.fromEntries(['explore', 'rent', 'pins', 'my'].map((k) => [k, find(new RegExp(`^${k}\\.[\\w-]+\\.js$`))]));
if (common.length < 3) { console.log(`✗ 지도 스크립트를 못 찾았어요(${common.join(', ')}). 미리 받기를 넣지 않아요`); process.exit(0); }

let n = 0;
const walk = (d: string) => {
  for (const f of readdirSync(d)) {
    const p = join(d, f);
    if (statSync(p).isDirectory()) { if (f !== '_astro') walk(p); continue; }
    if (!f.endsWith('.html')) continue;
    const html = readFileSync(p, 'utf8');
    if (!html.includes('class="map-canvas') || html.includes('data-kk-mpl')) continue;
    const kind = html.match(/class="map-canvas[^"]*"[^>]*?data-kind="([a-z]+)"/)?.[1] ?? 'pins';
    const files = [...common, KIND[kind]].filter(Boolean) as string[];
    const tags = files.map((x) => `<link rel="modulepreload" href="/_astro/${x}" data-kk-mpl>`).join('');
    const out = html.replace('</head>', `${tags}</head>`);
    if (out !== html) { writeFileSync(p, out); n++; }
  }
};
walk(root);
console.log(`✓ 지도 스크립트 미리 받기: ${n.toLocaleString('ko-KR')}쪽 (${common.length}+1개)`);
