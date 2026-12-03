// 전용 글자 '동네콕콕': 굵기 같은 선(둥근 끝)으로 직접 그림. 콕의 ㅗ 꼭지 = 잎, 마지막 ㄱ 끝 = 잎자루처럼 휨
const W=11.5;
const leafTick=(x,y0,y1,c)=>{const h=y1-y0,w=9;return `<path transform="rotate(28 ${x} ${y1})" d="M${x} ${y1}C${x+w} ${y1-h*.3} ${x+w*.8} ${y0+h*.2} ${x} ${y0}C${x-w*.8} ${y0+h*.2} ${x-w} ${y1-h*.3} ${x} ${y1}Z" fill="${c}"/>`};
const syl={
 동:(c)=>`<path d="M78 8H22V34H78M50 45V55M12 61H88" />  <circle cx="50" cy="84" r="12.5"/>`,
 네:(c)=>`<path d="M16 12V78H46M48 46H63M63 6V94M86 4V96"/>`,
 콕:(c)=>`<path d="M20 8H76V33M22 25H72M12 61H88M20 75H78V96"/>${leafTick(48,30,58,c)}`,
 콕2:(c)=>`<path d="M20 8H76V33M22 25H72M12 61H88M20 75H78V85C78 92 74 96 66 99"/>${leafTick(48,30,58,c)}`,
};
const word=(c,leaf=true)=>{let x=0,o='';for(const k of ['동','네',leaf?'콕':'콕x',leaf?'콕2':'콕x']){const kk=k==='콕x'?'콕':k;let s=syl[kk](c);if(!leaf&&kk==='콕')s=s.replace(/<path d="M\d+ 38[^>]*>/,'')+`<path d="M50 42V52"/>`;o+=`<g transform="translate(${x} 0)" fill="none" stroke="${c}" stroke-width="${W}" stroke-linecap="round" stroke-linejoin="round">${s.replace(/fill="[^"]*"/g,`fill="${c}" stroke="none"`)}</g>`;x+=k==='네'?104:100;}return `<svg viewBox="-8 -6 ${x+8} 112" height="H">${o}</svg>`;};
module.exports={word};
