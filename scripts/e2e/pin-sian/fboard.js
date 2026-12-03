const {wordmark}=require('./wm.js');const {chromium}=require('playwright');const G='#3B7366',K='#191F28';
const fs_='fontsource-';const P=(d,f)=>`${fs_}${d}/package/files/${f}`;
const F=[['프리텐다드 (지금 사이트 글꼴)','package/dist/public/static/Pretendard-ExtraBold.otf','반듯하고 깔끔한 기본형'],
 ['주아','fontsource-jua-5.3.0/package/files/jua-korean-400-normal.woff','둥글고 귀여움. 친근함'],
 ['도현','fontsource-do-hyeon-5.3.0/package/files/do-hyeon-korean-400-normal.woff','좁고 단단함. 간판 같은 힘'],
 ['고운돋움','fontsource-gowun-dodum-5.3.0/package/files/gowun-dodum-korean-400-normal.woff','부드럽고 따뜻함. 손맛'],
 ['IBM 플렉스 산스','fontsource-ibm-plex-sans-kr-5.3.0/package/files/ibm-plex-sans-kr-korean-700-normal.woff','차분하고 믿음직함'],
 ['검은고딕','fontsource-black-han-sans-5.3.0/package/files/black-han-sans-korean-400-normal.woff','아주 굵고 강함'],
 ['해바라기','fontsource-sunflower-5.3.1/package/files/sunflower-korean-700-normal.woff','가볍고 산뜻함'],
 ['고딕 A1','fontsource-gothic-a1-5.3.0/package/files/gothic-a1-korean-800-normal.woff','단정하고 현대적']];
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1600,height:400}});
let h=`<body style="margin:0;padding:34px 44px;background:#fff;font-family:'WenQuanYi Zen Hei',sans-serif;color:${K}">
<div style="font-size:34px;font-weight:700">글자 로고 다시 설계 — 바탕 글꼴 × 우리만의 손질</div>
<div style="font-size:18px;color:#6B7684;margin:6px 0 20px">모두 무료·상업 사용 가능 글꼴(OFL) 위에 직접 손질. 글자는 그대로 두고, 콕콕 위 방점을 ① 동그라미(지금) ② 잎 두 장 ③ 새싹 하나로</div>
<div style="padding:18px 22px;background:#F4F7F6;border-radius:14px;margin-bottom:14px;display:flex;align-items:center;gap:40px"><b style="font-size:22px;width:200px">지금 로고 글자</b>${wordmark(F[0][1],{mark:'dots',track:-.02}).replace('height="H"','height="80"')}<span style="font-size:17px;color:#6B7684">프리텐다드 + 콕콕 위 방점 두 개</span></div>
<div style="display:grid;grid-template-columns:240px 1fr 1fr 1fr;gap:0 26px;align-items:center;font-size:17px;color:#6B7684;padding:6px 0 8px"><span></span><span>① 방점 동그라미</span><span>② 잎 방점 두 장</span><span>③ 새싹 하나</span></div>`;
for(const [n,f,d] of F) h+=`<div style="display:grid;grid-template-columns:240px 1fr 1fr 1fr;gap:0 26px;align-items:center;padding:14px 0;border-top:2px solid #EEF0F2">
<div><div style="font-size:22px;font-weight:700">${n}</div><div style="font-size:16px;color:#6B7684;margin-top:4px">${d}</div></div>
<div>${wordmark(f,{mark:'dots'}).replace('height="H"','height="80"')}</div><div>${wordmark(f,{mark:'leaves'}).replace('height="H"','height="80"')}</div><div>${wordmark(f,{mark:'sprout'}).replace('height="H"','height="80"')}</div></div>`;
await p.setContent(h+'</body>');await p.screenshot({path:'/mnt/project-files/map-pins/20-글자로고-다시설계.png',fullPage:true});await b.close();})();
