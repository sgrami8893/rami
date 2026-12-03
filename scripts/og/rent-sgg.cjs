// 시·군·구별 공유 미리보기 이미지(2026-11-27 제미나이 합의: 시·군·구 단위만, 동 화면은 소속 시·군·구 이미지를 쓴다).
// 숫자(시세)는 넣지 않는다: 데이터를 갱신해도 이미지가 틀리지 않게. 이름 + 그 시·군·구 동 경계 모양만.
// 실행(개발 PC·클라우드, 행정구역이 바뀔 때만): node scripts/og/rent-sgg.cjs  → public/og/rent/{sido}__{slug}.jpg (1200×630)
// 필요: playwright(크로미움). 사이트 빌드·배포에는 쓰지 않는다.
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..', '..');
const stats = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/rent-stats.json'), 'utf8'));
const SIDO = { seoul: '서울', gyeonggi: '경기', incheon: '인천' };
const OUT = path.join(ROOT, 'public/og/rent');
const font = 'file://' + path.join(ROOT, 'src/styles/fonts/pretendard/pretendard.css');
// 로고 A1(scripts/og/brand.cjs·src/components/Logo.astro와 같은 비율)
const LOGO = `<span style="display:inline-grid;place-items:center;flex:none;width:64px;height:64px;border-radius:15.4px;background:#3B7366;box-shadow:0 10px 22px rgba(59,115,102,.25)"><span style="display:grid;grid-template-columns:1fr 1fr;row-gap:7.7px;font-size:18.6px;font-weight:760;line-height:1;letter-spacing:-.01em;color:#fff;text-align:center"><b class="t">동</b><b class="t">네</b><b class="t d">콕</b><b class="t d">콕</b></span></span>`;
const LOCK = fs.readFileSync(path.join(__dirname, 'lockup.svg'), 'utf8').replace('<svg ', '<svg height="84" ');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

function svgOf(fc, W, H, pad) {
  let x0 = 180, y0 = 90, x1 = -180, y1 = -90;
  const each = (g, fn) => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates).forEach((p) => p.forEach((r) => r.forEach(fn)));
  const k = Math.cos((37.5 * Math.PI) / 180);
  fc.features.forEach((f) => each(f.geometry, ([x, y]) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }));
  const s = Math.min((W - pad * 2) / ((x1 - x0) * k), (H - pad * 2) / (y1 - y0));
  const ox = (W - (x1 - x0) * k * s) / 2, oy = (H - (y1 - y0) * s) / 2;
  const P = ([x, y]) => `${(ox + (x - x0) * k * s).toFixed(1)},${(oy + (y1 - y) * s).toFixed(1)}`;
  // 한 가지 색만 쓴다(사이트 지도에서 색은 시세 높낮이라, 여러 색이면 시세처럼 읽힐 수 있다)
  return fc.features.map((f) => {
    const d = (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates).map((p) => p.map((r) => 'M' + r.map(P).join('L') + 'Z').join('')).join('');
    return `<path d="${d}" fill="#C9DDD8" stroke="#fff" stroke-width="2.2" stroke-linejoin="round"/>`;
  }).join('');
}

const html = (name, sd, n, svg) => `<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="${font}"><style>
*{box-sizing:border-box;margin:0}
body{width:1200px;height:630px;overflow:hidden;font-family:"Pretendard Variable",sans-serif;letter-spacing:-.035em;color:#191F28;
 background:radial-gradient(900px 560px at 100% 0%,#E2EDEA 0%,rgba(226,237,234,0) 70%),#FFFFFF}
.wrap{position:absolute;inset:0;padding:72px 84px;display:flex;flex-direction:column;width:690px}
.brand{display:flex;align-items:center;gap:18px}.t{position:relative;display:block;font-weight:inherit}.t.d::before{content:"";position:absolute;left:50%;top:-.22em;width:.13em;height:.13em;border-radius:50%;background:#fff;transform:translate(-50%,-50%)}
.wm{font-size:50px;font-weight:850;letter-spacing:-.02em;padding-top:10px}.wm b{color:#3B7366;font-weight:inherit}.wm i{position:relative;font-style:normal}.wm i::before{content:'';position:absolute;left:50%;top:-.06em;width:.2em;height:.2em;border-radius:50%;background:#3B7366;transform:translate(-50%,-50%)}
.sd{margin-top:54px;font-size:30px;font-weight:700;color:#3B7366}
h1{margin-top:8px;font-size:${name.length > 5 ? 76 : 88}px;line-height:1.1;font-weight:850;letter-spacing:-.045em}
h1 .hl{background:linear-gradient(transparent 62%,#D8E7E3 62%,#D8E7E3 92%,transparent 92%)}
.sub{margin-top:18px;font-size:32px;font-weight:700;color:#333D4B}
.chips{margin-top:auto;display:flex;gap:12px}
.chip{height:52px;padding:0 22px;display:flex;align-items:center;border-radius:26px;background:#fff;box-shadow:0 2px 10px rgba(25,31,40,.07);font-size:24px;font-weight:700;color:#3B7366}
.chip.k{background:#3B7366;color:#fff}
.scene{position:absolute;right:56px;top:70px;width:460px;height:490px;border-radius:36px;background:#fff;box-shadow:0 30px 60px rgba(59,115,102,.16),0 4px 14px rgba(25,31,40,.06)}
</style></head><body><div class="wrap"><div class="brand">${LOCK}</div>
<p class="sd">${esc(sd)}</p><h1><span class="hl">${esc(name)}</span></h1><p class="sub">빌라·오피스텔 전월세 시세</p>
<div class="chips"><span class="chip k">동별 비교</span><span class="chip">전세</span><span class="chip">월세</span></div></div>
<div class="scene"><svg width="460" height="490" viewBox="0 0 460 490">${svg}</svg></div></body></html>`;

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1200, height: 630 } });
  const tmp = path.join(OUT, '.tmp.html');
  let n = 0;
  for (const a of stats.areas.filter((x) => x.dong === null)) {
    const f = path.join(ROOT, 'src/data/geo/emd', `${a.sido}__${a.sigungu}.json`);
    if (!fs.existsSync(f)) continue;
    const fc = JSON.parse(fs.readFileSync(f, 'utf8'));
    const dongs = stats.areas.filter((x) => x.dong !== null && x.sido === a.sido && x.sigungu === a.sigungu).length;
    fs.writeFileSync(tmp, html(a.sigunguName, SIDO[a.sido] ?? '', dongs, svgOf(fc, 460, 490, 34)));
    await p.goto('file://' + tmp); await p.evaluate(() => document.fonts.ready);
    await p.screenshot({ path: path.join(OUT, `${a.sido}__${a.sigungu}.jpg`), type: 'jpeg', quality: 86 });
    n++;
  }
  fs.unlinkSync(tmp); await b.close();
  console.log(`${n}장 → public/og/rent/`);
})();
