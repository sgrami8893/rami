// 전용 글자 '동네콕콕' 여러 모양. o: W 굵기, cap round|square, tick(콕 ㅗ) leaf|line, dongTick leaf|line, o동(ㅇ) circle|coin|pin, curl 마지막 ㄱ 휨, gap 글자 간격
const leaf=(x,y0,y1,c,rot=28,w=9)=>{const h=y1-y0;return `<path transform="rotate(${rot} ${x} ${y1})" d="M${x} ${y1}C${x+w} ${y1-h*.3} ${x+w*.8} ${y0+h*.2} ${x} ${y0}C${x-w*.8} ${y0+h*.2} ${x-w} ${y1-h*.3} ${x} ${y1}Z" fill="${c}" stroke="none"/>`};
const word=(c,o={})=>{const W=o.W??11.5,cap=o.cap??'round',join=cap==='round'?'round':'miter',g=o.gap??100,t=W/2;
 const ieung=o.ieung??'circle';let O;
 if(ieung==='circle') O=`<circle cx="50" cy="84" r="${12.5+(11.5-W)/2}"/>`;
 else if(ieung==='coin') O=`<path d="M50 ${70-W/2}C${66} ${70} ${64+W/2} ${98} 50 ${98+W/2}C${36-W/2} ${98} ${34} ${72} 50 ${70-W/2}Z" fill="${c}" stroke="none"/><path d="M50 76V96" stroke="#fff" stroke-width="${Math.max(2,W*.22)}"/>`;
 else O=`<path d="M50 99C45 92 37 86 37 79A13 13 0 0 1 63 79C63 86 55 92 50 99Z" fill="${c}" stroke="none"/><circle cx="50" cy="79" r="4.6" fill="#fff" stroke="none"/>`;
 const dongTick=o.dongTick==='leaf'?leaf(50,40,56,c,-28,o.lw??9):`<path d="M50 45V55"/>`;
 const kTick=o.tick==='line'?`<path d="M50 44V54"/>`:leaf(48,30,58,c,28,o.lw??9);
 const syl=[`<path d="M78 8H22V34H78M12 61H88"/>${dongTick}${O}`,
  `<path d="M16 12V78H46M48 46H63M63 6V94M86 4V96"/>`,
  `<path d="M20 8H76V33M22 25H72M12 61H88M20 75H78V96"/>${kTick}`,
  `<path d="M20 8H76V33M22 25H72M12 61H88M20 75H78${o.curl===false?'V96':'V85C78 92 74 96 66 99'}"/>${o.tick2==='line'?'<path d="M50 44V54"/>':kTick}`];
 let x=0,out='';syl.forEach((s,i)=>{out+=`<g transform="translate(${x} 0)" fill="none" stroke="${c}" stroke-width="${W}" stroke-linecap="${cap}" stroke-linejoin="${join}">${s}</g>`;x+=(i===1?g+4:g);});
 return `<svg viewBox="-10 -8 ${x+12} 116" height="H">${out}</svg>`;};
module.exports={word};
