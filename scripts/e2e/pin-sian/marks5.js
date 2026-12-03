const coin=(x,y,r,a,c)=>`<path transform="translate(${x} ${y}) rotate(${a})" d="M0 0C${r*.9} 0 ${r*1.05} ${-r*.9} ${r*.55} ${-r*1.6}C${r*.3} ${-r*1.9} 0 ${-r*2.05} 0 ${-r*2.05}C0 ${-r*2.05} ${-r*.3} ${-r*1.9} ${-r*.55} ${-r*1.6}C${-r*1.05} ${-r*.9} ${-r*.9} 0 0 0Z" fill="${c}"/>`;
const st=(d,c,w=5.2)=>`<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const L='<path d="M50 56C50 46 43 39 31 39C31 51 38 57 50 56Z" fill="C"/><path d="M50 52C50 33 61 19 82 18C82 39 70 52 50 52Z" fill="C"/>';
const M={
 V1:(c)=>`${st('M50 78V54',c)}${L.replaceAll('C"',c+'"').replaceAll('fill="'+c+'"','fill="'+c+'"')}${st('M30 86C42 80 58 80 70 86',c,5)}`,
 V2:(c)=>`${st('M50 80V50',c)}${coin(48,54,10,-58,c)}${coin(52,49,13.5,52,c)}${st('M28 87C41 80 59 80 72 87',c,5)}`,
 V3:(c)=>`${st('M50 72V52',c)}${L.replaceAll('C"',c+'"')}<path d="M22 90C30 76 70 76 78 90Z" fill="${c}"/>`,
 V4:(c)=>`${st('M50 76V54',c)}${L.replaceAll('C"',c+'"')}${st('M28 82C41 76 59 76 72 82',c,5)}<circle cx="50" cy="92" r="4.6" fill="${c}"/>`,
 V5:(c)=>`${st('M50 80V52',c)}<path d="M50 54C50 40 40 30 22 30C22 47 33 56 50 54Z" fill="${c}"/><path d="M50 54C50 40 60 30 78 30C78 47 67 56 50 54Z" fill="${c}"/>${st('M24 88C40 80 60 80 76 88',c,5)}`,
 V6:(c)=>`${st('M50 74V52',c)}${L.replaceAll('C"',c+'"')}${st('M30 81C42 75 58 75 70 81',c,5)}${st('M20 91C38 85 62 85 80 91',c,4)}`,
};
module.exports={M};
