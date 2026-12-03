const {wordmark}=require('./wm.js');const {M}=require('../mark/marks5.js');const {chromium}=require('playwright');const G='#3B7366',K='#191F28';
const FP={pre:'package/dist/public/static/Pretendard-ExtraBold.otf',dh:'fontsource-do-hyeon-5.3.0/package/files/do-hyeon-korean-400-normal.woff',ibm:'fontsource-ibm-plex-sans-kr-5.3.0/package/files/ibm-plex-sans-kr-korean-700-normal.woff',jua:'fontsource-jua-5.3.0/package/files/jua-korean-400-normal.woff'};
const nm={V1:['V1 땅에서 돋음 (고르신 것)','작은 잎 + 큰 잎, 아래 둥근 땅'],V2:['V2 동전잎 싹','둥근 유칼립투스 잎, 더 귀여움'],V3:['V3 언덕에서 돋음','땅을 꽉 찬 언덕으로. 작은 크기에서 또렷'],V4:['V4 땅 아래 콕','땅 아래 점 = 내가 뿌리내릴 자리(콕)'],V5:['V5 같은 두 잎','두 잎 같은 크기로 단정하게'],V6:['V6 두 겹 땅','땅 두 줄 = 동네 골목. 조금 더 풍경 같음']};
const svg=(k,c,s)=>`<svg width="${s}" height="${s}" viewBox="0 0 100 100">${M[k](c)}</svg>`;
const tile=(k,s)=>`<span style="display:inline-grid;place-items:center;flex:none;width:${s}px;height:${s}px;border-radius:${s*.24}px;background:${G}">${svg(k,'#fff',s*.76)}</span>`;
const lock=(k,f,col)=>`<span style="display:inline-flex;align-items:center;gap:4px">${svg(k,G,46)}${wordmark(FP[f],{color:col,track:-.02}).replace('height="H"','height="36"')}</span>`;
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1600,height:400}});
let h=`<body style="margin:0;padding:34px 44px;background:#fff;font-family:'WenQuanYi Zen Hei',sans-serif;color:${K}"><div style="font-size:34px;font-weight:700">땅에서 돋은 새싹 — 더 만들어 보기 (V1~V6)</div><div style="font-size:18px;color:#6B7684;margin:6px 0 16px">가로 로고 글꼴: 프리텐다드(지금) · 도현 · IBM 플렉스 · 주아</div>`;
for(const k of Object.keys(M)) h+=`<div style="display:grid;grid-template-columns:120px 100px 300px 1fr;gap:26px;align-items:center;padding:18px 0;border-top:2px solid #EEF0F2">${svg(k,G,112)}${tile(k,92)}
<div><div style="font-size:23px;font-weight:700;color:${k==='V3'?'#24493F':K}">${nm[k][0]}</div><div style="font-size:17px;color:#6B7684;margin:4px 0 10px">${nm[k][1]}</div><div style="display:flex;gap:12px;align-items:center">${tile(k,32)}${tile(k,16)}</div></div>
<div style="display:grid;grid-template-columns:1fr 1fr;gap:12px 24px">${lock(k,'pre',K)}${lock(k,'dh',K)}${lock(k,'ibm',K)}${lock(k,'jua',G)}</div></div>`;
await p.setContent(h+'</body>');await p.screenshot({path:'/mnt/project-files/map-pins/21-땅새싹-V1V6.png',fullPage:true});await b.close();})();
