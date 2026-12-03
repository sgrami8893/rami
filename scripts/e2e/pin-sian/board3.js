const {chromium}=require('playwright');const {word}=require('./word2.js');const MM=require('./marks3.js').M;const G='#3B7366',K='#191F28';
const V=[['W1 둥근 선 (지난번)','같은 굵기 둥근 끝. 콕 꼭지에 잎, 마지막 ㄱ 휨',{}],
 ['W2 각진 선','끝을 반듯하게 잘라 단단하고 믿음직한 느낌',{cap:'square',W:12.5}],
 ['W3 가는 선','가늘고 넓게. 차분하고 세련됨(작으면 약해짐)',{W:7,gap:106,lw:7}],
 ['W4 굵은 덩어리','두껍게 꽉 차서 작은 크기·간판에 강함',{W:16,gap:96,lw:10}],
 ['W5 ㅇ = 잎','동의 ㅇ이 동전 모양 유칼립투스 잎',{ieung:'coin'}],
 ['W6 ㅇ = 핀','동의 ㅇ이 지도 핀. 콕 꼭지는 잎 (추천)',{ieung:'pin'}],
 ['W7 잎 둘 = 콕콕','두 콕의 꼭지가 모두 잎, ㄱ은 반듯',{curl:false}],
 ['W8 꼭지 모두 잎','동·콕·콕 꼭지 셋 다 잎. 가장 식물 느낌',{dongTick:'leaf'}]];
const ic=(s)=>`<svg width="${s}" height="${s}" viewBox="0 0 100 100">${MM.F2(G,'#fff')}</svg>`;
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1600,height:400}});
let h=`<body style="margin:0;padding:36px 48px;background:#fff;font-family:'WenQuanYi Zen Hei',sans-serif;color:${K}"><div style="font-size:34px;font-weight:700;margin-bottom:22px">전용 글자 '동네콕콕' 여러 모양 (W1~W8)</div><div style="display:grid;grid-template-columns:1fr 1fr;gap:0 60px">`;
for(const [n,d,o] of V) h+=`<div style="padding:22px 0;border-bottom:2px solid #EEF0F2"><div style="font-size:24px;font-weight:700;color:${n.includes('추천')?'#24493F':K}">${n}</div><div style="font-size:18px;color:#6B7684;margin:4px 0 16px">${d}</div>
<div style="display:flex;align-items:center;gap:40px">${word(G,o).replace('height="H"','height="92"')}<span style="display:flex;align-items:center;gap:8px">${ic(44)}${word(K,o).replace('height="H"','height="38"')}</span></div></div>`;
await p.setContent(h+'</div>');await p.screenshot({path:'/mnt/project-files/map-pins/18-전용글자-W1W8.png',fullPage:true});await b.close();})();
