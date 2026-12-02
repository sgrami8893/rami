// 공통·도구별 공유 미리보기 이미지와 홈 화면 아이콘(2026-12-01 포인트 색 유칼립투스 #3B7366, 로고 A1 정사각형 '동네/콕콕'+방점 확정).
// 실행(색·문구를 바꿀 때만): node scripts/og/brand.cjs → public/og.png, og-rent.png, og-parking.png, og-muin.png, apple-touch-icon.png
// 2026-12-01 코랄 제거(사용자 '코랄 안 어울림'): 알약은 지도 핀과 같은 '모서리 콕'(왼쪽 아래만 각짐)·짙은 유칼립투스, 고른 것·첫 칩은 활성색 #3B7366.
// 숫자(건수·시세)는 넣지 않는다: 데이터가 바뀌어도 이미지가 틀리지 않게. 위험·추천 같은 판정 말 없이 사실만.
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..', '..');
const font = 'file://' + path.join(ROOT, 'src/styles/fonts/pretendard/pretendard.css');
// 로고 A1(src/components/Logo.astro와 같은 비율): r = 판 반지름 비율(앱 아이콘은 0, iOS가 알아서 둥글게 자름)
const logo = (s, r = 0.24) => `<span style="display:inline-grid;place-items:center;flex:none;width:${s}px;height:${s}px;border-radius:${s * r}px;background:#3B7366"><span style="display:grid;grid-template-columns:1fr 1fr;row-gap:${s * 0.12}px;font-size:${s * 0.29}px;font-weight:760;line-height:1;letter-spacing:-.01em;color:#fff;text-align:center"><b class="t">동</b><b class="t">네</b><b class="t d">콕</b><b class="t d">콕</b></span></span>`;
const tileCss = '.t{position:relative;display:block;font-weight:inherit}.t.d::before{content:"";position:absolute;left:50%;top:-.22em;width:.13em;height:.13em;border-radius:50%;background:#fff;transform:translate(-50%,-50%)}';
const pill = (x, y, a, b, on) => `<div class="pl${on ? ' on' : ''}" style="left:${x}px;top:${y}px">${a ? `<s>${a}</s>` : ''}<b>${b}</b><i></i></div>`;
const SC = {
  rent: pill(40, 70, '59㎡', '2.3<small>억</small>') + pill(250, 46, '33㎡', '1.6<small>억</small>') + pill(150, 190, '46㎡', '2.0<small>억</small>', 1) + pill(36, 330, '26㎡', '1.2<small>억</small>') + pill(270, 300, '84㎡', '5.1<small>억</small>'),
  parking: pill(46, 70, 'P', '무료') + pill(240, 50, 'P', '2시간 2,400<small>원</small>') + pill(120, 196, 'P', '2시간 1,200<small>원</small>', 1) + pill(60, 336, 'P', '무료') + pill(270, 300, 'P', '2시간 3,000<small>원</small>'),
  muin: pill(46, 70, '', '24시간') + pill(250, 50, '', '발급기') + pill(140, 196, '', '24시간', 1) + pill(50, 336, '', '발급기') + pill(270, 300, '', '24시간'),
};
const PAGES = [
  ['og', '세입자 편에서 보는<br><span class="hl">동네 지도</span>', '출퇴근 시간 · 실제 전월세 값 · 동네의 좋은 점', ['동네 찾기', '전월세', '생활 지도'], 'rent'],
  ['og-rent', '빌라·오피스텔 전월세,<br><span class="hl">건물마다 실거래</span>', '수도권 동별 시세와 건물별 3년 이력', ['전세', '월세', '동네 비교'], 'rent'],
  ['og-parking', '공영주차장,<br><span class="hl">요금 비교</span>', '수도권 위치 · 운영시간 · 2시간 요금', ['무료', '24시간', '2시간 요금'], 'parking'],
  ['og-muin', '무인민원발급기,<br><span class="hl">가까운 곳</span>', '수도권 위치 · 운영시간 · 발급 서류', ['24시간', '주말', '등기부'], 'muin'],
];
const css = `*{box-sizing:border-box;margin:0}body{width:1200px;height:630px;overflow:hidden;font-family:"Pretendard Variable",sans-serif;letter-spacing:-.035em;color:#191F28;background:radial-gradient(900px 560px at 100% 0%,#E2EDEA 0%,rgba(226,237,234,0) 70%),#fff}
.wrap{position:absolute;inset:0;padding:72px 84px;display:flex;flex-direction:column;width:690px}.brand{display:flex;align-items:center;gap:18px}
.wm{font-size:50px;font-weight:850;letter-spacing:-.02em;padding-top:10px}.wm b{color:#3B7366;font-weight:inherit}.wm i{position:relative;font-style:normal}.wm i::before{content:'';position:absolute;left:50%;top:-.06em;width:.2em;height:.2em;border-radius:50%;background:#3B7366;transform:translate(-50%,-50%)}h1{margin-top:40px;font-size:58px;line-height:1.18;white-space:nowrap;font-weight:850;letter-spacing:-.045em}
.hl{background:linear-gradient(transparent 62%,#D8E7E3 62%,#D8E7E3 92%,transparent 92%)}.sub{margin-top:22px;font-size:29px;font-weight:600;color:#4E5968}
.chips{margin-top:auto;display:flex;gap:12px}.chip{height:52px;padding:0 22px;display:flex;align-items:center;border-radius:26px;background:#F2F4F6;font-size:24px;font-weight:700;color:#333D4B}.chip.k{background:#3B7366;color:#fff}
.scene{position:absolute;right:56px;top:70px;width:460px;height:490px;border-radius:36px;overflow:hidden;background:#EEF1F4;box-shadow:0 30px 60px rgba(59,115,102,.14),0 4px 14px rgba(25,31,40,.06)}
.rd{position:absolute;background:#fff}.pk{position:absolute;border-radius:28px;background:#DCEBD5}
.pl{position:absolute;display:flex;flex-direction:column;align-items:center;padding:8px 16px;border-radius:14px 14px 14px 3px;background:#24483F;color:#fff;box-shadow:0 6px 16px rgba(25,31,40,.2)}
.pl s{text-decoration:none;font-size:16px;font-weight:600;opacity:.75}.pl b{font-size:26px;font-weight:800}.pl small{font-size:.7em;margin-left:1px}
.pl i{display:none}
.pl.on{background:#3B7366;transform:scale(1.12);box-shadow:0 10px 24px rgba(25,31,40,.22)}`;
const roads = '<div class="pk" style="left:300px;top:150px;width:140px;height:110px"></div><div class="rd" style="left:-20px;top:150px;width:520px;height:16px;transform:rotate(-12deg)"></div><div class="rd" style="left:200px;top:-20px;width:14px;height:540px;transform:rotate(14deg)"></div><div class="rd" style="left:-20px;top:300px;width:520px;height:10px;transform:rotate(5deg)"></div><div class="rd" style="left:100px;top:-20px;width:9px;height:540px;transform:rotate(-6deg)"></div>';
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1200, height: 630 } });
  const tmp = path.join(ROOT, 'public', '.og-tmp.html');
  for (const [name, h1, sub, chips, sc] of PAGES) {
    fs.writeFileSync(tmp, `<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="${font}"><style>${css}${tileCss}</style></head><body><div class="wrap"><div class="brand"><span class="wm">동네<b><i>콕</i><i>콕</i></b></span></div><h1>${h1}</h1><p class="sub">${sub}</p><div class="chips">${chips.map((c, i) => `<span class="chip${i ? '' : ' k'}">${c}</span>`).join('')}</div></div><div class="scene">${roads}${SC[sc]}</div></body></html>`);
    await p.goto('file://' + tmp); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(300);
    await p.screenshot({ path: path.join(ROOT, 'public', `${name}.png`) }); console.log(name);
  }
  await p.setViewportSize({ width: 180, height: 180 });
  fs.writeFileSync(tmp, `<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="${font}"><style>${tileCss}</style></head><body style="margin:0;width:180px;height:180px">${logo(180, 0)}</body></html>`);
  await p.goto('file://' + tmp); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(300);
  await p.screenshot({ path: path.join(ROOT, 'public', 'apple-touch-icon.png') });
  fs.unlinkSync(tmp); await b.close();
})();
