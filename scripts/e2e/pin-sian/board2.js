const {chromium}=require('playwright'); const MM=require('./marks.js').M; const {M}=require('./marks3.js'); const {word}=require('./word.js'); const G='#3B7366';
const all={F1:M.F1,F2:M.F2,F3:M.F3,F4:M.F4,F5:M.F5};
const nm={F1:['F1 핀 속 잎 (지난번)','지도 핀 안에 잎 한 장'],F2:['F2 잎자루가 콕 (추천)','핀 속 잎의 잎자루가 핀 끝까지 내려와 자리를 콕'],F3:['F3 핀 속 두 잎','두 잎 = 콕콕 방점 두 개, 가운데 줄기'],F4:['F4 싹 돋은 핀','핀 위로 새싹 두 잎이 돋음. 새 동네에 뿌리내림'],F5:['F5 선 핀 + 잎','핀은 선으로 가볍게, 속 잎은 꽉 채움']};
const svg=(k,c,s,bg)=>`<svg width="${s}" height="${s}" viewBox="0 0 100 100">${all[k](c,bg)}</svg>`;
const tile=(k,s)=>`<span style="display:inline-grid;place-items:center;flex:none;width:${s}px;height:${s}px;border-radius:${s*.24}px;background:${G}">${svg(k,'#fff',s*.74,G)}</span>`;
(async()=>{const b=await chromium.launch(); const p=await b.newPage({viewport:{width:1600,height:400},deviceScaleFactor:1});
let h=`<body style="margin:0;padding:36px 48px;background:#fff;font-family:'WenQuanYi Zen Hei',sans-serif;color:#191F28">
<div style="font-size:34px;font-weight:700;margin-bottom:6px">핀 속 잎 더 만들어 보기 (F1~F5)</div>
<div style="font-size:20px;color:#6B7684;margin-bottom:26px">전용 글자: 굵기 같은 둥근 선으로 직접 그림. '콕'의 ㅗ 꼭지는 잎, 마지막 ㄱ 끝은 잎자루처럼 살짝 휨</div>
<div style="display:flex;align-items:center;gap:60px;padding:10px 0 30px;border-bottom:2px solid #EEF0F2">${word(G).replace('height="H"','height="110"')}${word('#191F28').replace('height="H"','height="44"')}</div>`;
for(const k of Object.keys(all)) h+=`<div style="display:grid;grid-template-columns:170px 130px 470px 1fr;align-items:center;gap:30px;padding:22px 0;border-bottom:2px solid #EEF0F2">
<div>${svg(k,G,150,'#fff')}</div>${tile(k,110)}
<div style="display:flex;align-items:center;gap:12px">${svg(k,G,62,'#fff')}${word('#191F28').replace('height="H"','height="50"')}</div>
<div><div style="font-size:26px;font-weight:700;color:${k=='F2'?'#24493F':'#191F28'}">${nm[k][0]}</div><div style="font-size:19px;color:#6B7684;margin:6px 0 14px">${nm[k][1]}</div>
<div style="display:flex;align-items:center;gap:18px">${tile(k,48)}${tile(k,32)}${tile(k,16)}${svg(k,G,16,'#fff')}<span style="font-size:16px;color:#8B95A1">파비콘·작은 크기</span></div></div></div>`;
await p.setContent(h); await p.screenshot({path:'/mnt/project-files/map-pins/17-핀속잎-F1F5.png',fullPage:true}); await b.close();})();
