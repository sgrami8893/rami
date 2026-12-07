// 화면 그림 견주기(2026-12-07 자동화 5). 기준(dev 미리보기)과 PR 그림을 픽셀로 견줘, 바뀐 것만 '기준 | PR | 차이' 한 장으로 붙인다.
// 쓰는 법: NODE_PATH=$(npm root -g) node scripts/e2e/shot-diff.mjs shots/base shots/head shots/out [그림 주소 앞부분]
//   → shots/out/*.png(바뀐 것만), shots/out/rows.json, shots/out/report.md
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, readdirSync, existsSync, mkdirSync } from 'node:fs';
import { isChanged, diffReport, SHOT_PAGES, SHOT_WIDTHS, shotName } from '../lib/shots.ts';

const req = createRequire(import.meta.url);
const load = (m) => { try { return req(m); } catch { return req(req.resolve(m, { paths: (process.env.NODE_PATH ?? '').split(':') })); } };
const { PNG } = load('pngjs');
const pm = load('pixelmatch'); const pixelmatch = pm.default ?? pm;
const [BASE, HEAD, OUT, IMG = '.'] = process.argv.slice(2);
mkdirSync(OUT, { recursive: true });
const names = [...new Set([...readdirSync(BASE), ...readdirSync(HEAD)].filter((f) => f.endsWith('.png')))].sort();
const read = (f) => (existsSync(f) ? PNG.sync.read(readFileSync(f)) : null);
// 파일 이름 → 주소·폭
const WHO = new Map(SHOT_PAGES.flatMap((path) => SHOT_WIDTHS.map((width) => [shotName(path, width), { path, width }])));
const who = (name) => WHO.get(name) ?? { path: name, width: Number(name.match(/-(\d+)\.png$/)?.[1] ?? 0) };

// 가로세로 반으로(2×2 평균)
const half = (img) => {
  const w = img.width >> 1, h = img.height >> 1, o = new PNG({ width: w, height: h });
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 4; c++) {
    const at = (xx, yy) => img.data[((yy * img.width + xx) << 2) + c];
    o.data[((y * w + x) << 2) + c] = (at(2 * x, 2 * y) + at(2 * x + 1, 2 * y) + at(2 * x, 2 * y + 1) + at(2 * x + 1, 2 * y + 1)) >> 2;
  }
  return o;
};
const rows = [];
for (const name of names) {
  const a = read(`${BASE}/${name}`), b = read(`${HEAD}/${name}`);
  const { path, width } = who(name);
  if (!a || !b) { rows.push({ name, path, width, diffPx: 0, totalPx: 1, sizeDiff: true, changed: true, missing: a ? 'head' : 'base' }); continue; }
  const W = Math.max(a.width, b.width), H = Math.max(a.height, b.height);
  const sizeDiff = a.width !== b.width || a.height !== b.height;
  const pad = (img) => { if (img.width === W && img.height === H) return img; const o = new PNG({ width: W, height: H }); o.data.fill(255); PNG.bitblt(img, o, 0, 0, img.width, img.height, 0, 0); return o; };
  const A = pad(a), B = pad(b), D = new PNG({ width: W, height: H });
  const diffPx = pixelmatch(A.data, B.data, D.data, W, H, { threshold: 0.12, includeAA: false, alpha: 0.35 });
  const row = { name, path, width, diffPx, totalPx: W * H, sizeDiff, changed: false };
  row.changed = isChanged(row);
  rows.push(row);
  if (row.changed) {
    const gap = 12, C = new PNG({ width: W * 3 + gap * 2, height: H }); C.data.fill(255);
    [A, B, D].forEach((img, i) => PNG.bitblt(img, C, 0, 0, W, H, i * (W + gap), 0));
    // PC 폭은 반으로 줄여 저장(PR 댓글 그림이 너무 크지 않게: 1440 × 3 → 2,166px)
    writeFileSync(`${OUT}/${name}`, PNG.sync.write(width >= 1024 ? half(C) : C));
  }
}
writeFileSync(`${OUT}/rows.json`, JSON.stringify(rows, null, 1));
const md = diffReport(rows, IMG);
writeFileSync(`${OUT}/report.md`, md);
console.log(md.split('\n').slice(1, 3).join('\n'));
