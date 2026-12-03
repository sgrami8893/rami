// 공통·도구별 공유 미리보기 이미지와 홈 화면 아이콘(포인트 색 유칼립투스 #3B7366).
// 2026-12-03 새 로고: 판 = 언덕에서 돋은 흰 새싹(V3), 글자 = 주아 '동네콕콕' + 두 '콕' 사이 새싹(lockup.svg = 새싹 아이콘 + 글자 가로 로고). 지도 핀은 잎 카드(초록 띠 + 연한 초록 속).
// 실행(색·문구를 바꿀 때만): node scripts/og/brand.cjs → public/og.png, og-rent.png, og-parking.png, og-muin.png, apple-touch-icon.png
// 2026-12-01 코랄 제거(사용자 '코랄 안 어울림'): 알약은 지도 핀과 같은 '모서리 콕'(왼쪽 아래만 각짐)·짙은 유칼립투스, 고른 것·첫 칩은 활성색 #3B7366.
// 숫자(건수·시세)는 넣지 않는다: 데이터가 바뀌어도 이미지가 틀리지 않게. 위험·추천 같은 판정 말 없이 사실만.
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..', '..');
const font = 'file://' + path.join(ROOT, 'src/styles/fonts/pretendard/pretendard.css');
// 로고 A1(src/components/Logo.astro와 같은 비율): r = 판 반지름 비율(앱 아이콘은 0, iOS가 알아서 둥글게 자름)
const V3 = '<g transform="translate(-2 -4)"><path d="M50 72V52" fill="none" stroke="#fff" stroke-width="5.2" stroke-linecap="round" stroke-linejoin="round"/><path d="M50 56C50 46 43 39 31 39C31 51 38 57 50 56Z" fill="#fff"/><path d="M50 52C50 33 61 19 82 18C82 39 70 52 50 52Z" fill="#fff"/><path d="M22 90C30 76 70 76 78 90Z" fill="#fff"/></g>';
const logo = (s, r = 0.24) => `<span style="display:inline-grid;place-items:center;flex:none;width:${s}px;height:${s}px;border-radius:${s * r}px;background:#3B7366"><svg viewBox="0 0 100 100" style="width:78%;height:78%;display:block">${V3}</svg></span>`;
// 2026-12-03 사용자 '공유 이미지가 사이트와 너무 안 맞다': 사이트 머리말과 같은 가로 로고(새싹 판 + 주아 글자, 글자 몸통을 판 가운데로)
const WM = (() => { const t = fs.readFileSync(path.join(ROOT, 'src/components/Wordmark.astro'), 'utf8'); return t.slice(t.indexOf('<svg'), t.indexOf('</svg>') + 6).replace('height="100%"', 'height="58" style="display:block;color:#1F3D36;transform:translateY(-15%)"'); })();
const LOCK = () => `<span style="display:flex;align-items:center;gap:14px">${logo(64)}${WM}</span>`;
const tileCss = '';
const pill = (x, y, a, b, on) => `<div class="pl${on ? ' on' : ''}" style="left:${x}px;top:${y}px">${a ? `<s>${a}</s>` : ''}<b>${b}</b><i></i></div>`;
// 장소 핀(2026-12-03 '모든 지도 핀을 잎 하나로'): 작은 잎 칩 + 초록 동그라미 아이콘 + 값 하나. 무료만 꽉 찬 유칼립투스
const PK = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M3 5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M10 16V8h2.667C13.403 8 14 8.895 14 10s-.597 2-1.333 2H10"/></svg>';
const chip = (x, y, b, cls = '', ic = PK) => `<div class="pc ${cls}" style="left:${x}px;top:${y}px">${ic ? `<i>${ic}</i>` : ''}<b>${b}</b></div>`;
const SC = {
  home: pill(30, 60, '망원동', '천변 5분 · 역 4분') + pill(240, 150, '연남동', '역까지 평지') + pill(70, 250, '서교동', '20·30대 58%', 1) + pill(250, 330, '합정동', '막차 0:49') + pill(26, 390, '성산동', '도서관 3분'),
  rent: pill(30, 60, '59㎡·18평', '1<small>억</small>/95<small>만</small>') + pill(250, 150, '33㎡·10평', '1,000/62<small>만</small>') + pill(70, 250, '46㎡·14평', '5,000/80<small>만</small>', 1) + pill(250, 330, '26㎡·8평', '500/55<small>만</small>') + pill(26, 390, '84㎡·25평', '2<small>억</small>/150<small>만</small>'),
  parking: chip(46, 80, '무료', 'free') + chip(236, 54, '150<small>원/5분</small>', 'k') + chip(110, 206, '100<small>원/5분</small>', 'k') + chip(56, 350, '무료', 'free') + chip(250, 310, '300<small>원/5분</small>', 'k'),
  muin: chip(46, 80, '24시간', '', '') + chip(250, 54, '~22시', '', '') + chip(140, 206, '24시간', '', '') + chip(50, 350, '~18시', '', '') + chip(270, 310, '24시간', '', ''),
};
const PAGES = [
  // 2026-12-03 사이트 정체성 다시 정함(사용자 '이미 사는 사람도 이사를 준비하는 사람도'): 공통 이미지는 전월세 값 대신 동네 생활 핀
  ['og', '우리 동네도,<br><span class="hl">이사 갈 동네도</span>', '역까지 몇 분 · 막차 · 약국 · 전월세 실거래', ['동네', '동네 찾기', '전월세', '생활 지도'], 'home'],
  ['og-rent', '전월세 실거래,<br><span class="hl">건물마다 3년치</span>', '아파트·빌라·오피스텔 · 보증금/월세 그대로', ['월세', '전세', '건물별 이력'], 'rent'],
  ['og-parking', '공영주차장,<br><span class="hl">요금 비교</span>', '수도권 위치 · 운영시간 · 2시간 요금', ['무료', '24시간', '2시간 요금'], 'parking'],
  ['og-muin', '무인민원발급기,<br><span class="hl">가까운 곳</span>', '수도권 위치 · 운영시간 · 발급 서류', ['24시간', '주말', '등기부'], 'muin'],
];
const css = `*{box-sizing:border-box;margin:0}body{width:1200px;height:630px;overflow:hidden;font-family:"Pretendard Variable",sans-serif;letter-spacing:-.035em;color:#191F28;background:radial-gradient(900px 560px at 100% 0%,#E2EDEA 0%,rgba(226,237,234,0) 70%),#fff}
.wrap{position:absolute;inset:0;padding:72px 84px;display:flex;flex-direction:column;width:690px}.brand{display:flex;align-items:center;gap:18px}
h1{margin-top:40px;font-size:58px;line-height:1.18;white-space:nowrap;font-weight:850;letter-spacing:-.045em}
.hl{background:linear-gradient(transparent 62%,#D8E7E3 62%,#D8E7E3 92%,transparent 92%)}.sub{margin-top:22px;font-size:29px;font-weight:600;color:#4E5968}
.chips{margin-top:auto;display:flex;gap:12px}.chip{height:52px;padding:0 22px;display:flex;align-items:center;border-radius:26px;background:#F2F4F6;font-size:24px;font-weight:700;color:#333D4B}.chip.k{background:#3B7366;color:#fff}
.scene{position:absolute;right:56px;top:70px;width:460px;height:490px;border-radius:36px;overflow:hidden;background:#EEF1F4;box-shadow:0 30px 60px rgba(59,115,102,.14),0 4px 14px rgba(25,31,40,.06)}
.rd{position:absolute;background:#fff}.pk{position:absolute;border-radius:28px;background:#DCEBD5}
.pl{position:absolute;display:flex;flex-direction:column;align-items:stretch;overflow:hidden;border-radius:34px 5px 34px 5px/40px 5px 40px 5px;background:#E6F1EC;color:#191F28;filter:drop-shadow(0 6px 12px rgba(25,31,40,.18))}
.pl s{display:block;text-decoration:none;text-align:left;padding:5px 20px 4px 24px;background:#3B7366;color:#fff;font-size:18px;font-weight:600;letter-spacing:0}.pl b{padding:6px 20px 9px;text-align:center;font-size:26px;font-weight:800;letter-spacing:-.01em}.pl small{font-size:.7em;margin-left:1px}
.pl i{display:none}
.pl.on{transform:scale(1.1);transform-origin:0 100%}.pl.on s{background:#1F4A40}
.pc{position:absolute;display:flex;align-items:center;gap:10px;padding:7px 22px 7px 8px;border-radius:28px 5px 28px 5px/32px 5px 32px 5px;background:#E6F1EC;color:#1F3D36;filter:drop-shadow(0 6px 12px rgba(25,31,40,.18));white-space:nowrap}
.pc i{display:grid;place-items:center;width:38px;height:38px;border-radius:50%;background:#3B7366;color:#fff}.pc.k i{background:#1F3D36}
.pc b{font-size:27px;font-weight:800;letter-spacing:-.01em}.pc small{font-size:.66em;font-weight:700;color:#4F7A6E;margin-left:2px}
.pc.free{background:#3B7366;color:#fff}.pc.free i{background:#fff;color:#3B7366}`;
const roads = '<div class="pk" style="left:300px;top:150px;width:140px;height:110px"></div><div class="rd" style="left:-20px;top:150px;width:520px;height:16px;transform:rotate(-12deg)"></div><div class="rd" style="left:200px;top:-20px;width:14px;height:540px;transform:rotate(14deg)"></div><div class="rd" style="left:-20px;top:300px;width:520px;height:10px;transform:rotate(5deg)"></div><div class="rd" style="left:100px;top:-20px;width:9px;height:540px;transform:rotate(-6deg)"></div>';
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1200, height: 630 } });
  const tmp = path.join(ROOT, 'public', '.og-tmp.html');
  for (const [name, h1, sub, chips, sc] of PAGES) {
    fs.writeFileSync(tmp, `<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="${font}"><style>${css}${tileCss}</style></head><body><div class="wrap"><div class="brand">${LOCK()}</div><h1>${h1}</h1><p class="sub">${sub}</p><div class="chips">${chips.map((c, i) => `<span class="chip${i ? '' : ' k'}">${c}</span>`).join('')}</div></div><div class="scene">${roads}${SC[sc]}</div></body></html>`);
    await p.goto('file://' + tmp); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(300);
    await p.screenshot({ path: path.join(process.env.OG_OUT || path.join(ROOT, 'public'), `${name}.png`) }); console.log(name);
  }
  await p.setViewportSize({ width: 180, height: 180 });
  fs.writeFileSync(tmp, `<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="${font}"><style>${tileCss}</style></head><body style="margin:0;width:180px;height:180px">${logo(180, 0)}</body></html>`);
  await p.goto('file://' + tmp); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(300);
  await p.screenshot({ path: path.join(ROOT, 'public', 'apple-touch-icon.png') });
  fs.unlinkSync(tmp); await b.close();
})();
