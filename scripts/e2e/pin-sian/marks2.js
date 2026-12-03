const lf=(x,y,len,w,a,c)=>`<path transform="translate(${x} ${y}) rotate(${a})" d="M0 0C${w} ${-len*.22} ${w*.95} ${-len*.72} 0 ${-len}C${-w*.95} ${-len*.72} ${-w} ${-len*.22} 0 0Z" fill="${c}"/>`;
const M={
 D:(c,bg)=>`<path d="M46 90C46 66 50 40 60 12" fill="none" stroke="${c}" stroke-width="4.4" stroke-linecap="round"/>
   ${lf(46.6,70,26,9,-58,c)}${lf(48.6,54,25,9,52,c)}${lf(52,38,21,8,-50,c)}${lf(55.6,26,18,7,58,c)}${lf(59.6,13,12,5,20,c)}<circle cx="46" cy="92" r="0" fill="${c}"/>`,
 E:(c,bg)=>`${lf(50,48,40,13,0,c)}${lf(50,48,40,13,120,c)}${lf(50,48,40,13,240,c)}<circle cx="50" cy="48" r="9" fill="${bg}"/><circle cx="50" cy="48" r="5" fill="${c}"/>`,
 F:(c,bg)=>`<path d="M50 95C40 80 17 63 17 40A33 33 0 0 1 83 40C83 63 60 80 50 95Z" fill="${c}"/>${lf(38,53,34,11,45,bg)}<path d="M39.5 51.5L60 31" stroke="${c}" stroke-width="2.4" stroke-linecap="round"/>`,
 G:(c,bg)=>`<path d="M36 50C38 64 44 74 50 82M64 50C62 64 56 74 50 82" fill="none" stroke="${c}" stroke-width="4.4" stroke-linecap="round"/>${lf(36,52,36,15,-14,c)}${lf(64,52,36,15,14,c)}<circle cx="50" cy="89" r="5" fill="${c}"/>`,
 H:(c,bg)=>`${lf(50,46,40,17,0,c)}<circle cx="50" cy="24" r="6.5" fill="${bg}"/><path d="M50 44V92M50 74H63M50 86H60" fill="none" stroke="${c}" stroke-width="7.5" stroke-linecap="round"/>`,
};
module.exports={M};
