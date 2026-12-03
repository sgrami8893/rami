const lf=(x,y,len,w,a,c)=>`<path transform="translate(${x} ${y}) rotate(${a})" d="M0 0C${w} ${-len*.22} ${w*.95} ${-len*.72} 0 ${-len}C${-w*.95} ${-len*.72} ${-w} ${-len*.22} 0 0Z" fill="${c}"/>`;
const P='M50 95C40 80 17 63 17 40A33 33 0 0 1 83 40C83 63 60 80 50 95Z';
const M={
 F1:(c,bg)=>`<path d="${P}" fill="${c}"/>${lf(38,53,34,11,45,bg)}<path d="M39.5 51.5L60 31" stroke="${c}" stroke-width="2.4" stroke-linecap="round"/>`,
 F2:(c,bg)=>`<path d="${P}" fill="${c}"/>${lf(45,57,40,12.5,18,bg)}<path d="M45 57L56.5 23" stroke="${c}" stroke-width="2.4" stroke-linecap="round"/><path d="M45 56C44.5 66 47 75 50 84" fill="none" stroke="${bg}" stroke-width="3.6" stroke-linecap="round"/>`,
 F3:(c,bg)=>`<path d="${P}" fill="${c}"/>${lf(50,58,30,10.5,-32,bg)}${lf(50,58,30,10.5,32,bg)}<path d="M50 57V74" stroke="${bg}" stroke-width="3.6" stroke-linecap="round"/>`,
 F4:(c,bg)=>`<g transform="translate(7 14) scale(.86)"><path d="${P}" fill="${c}"/></g><circle cx="50" cy="48.5" r="10.5" fill="${bg}"/>${lf(55,22,24,8.5,42,c)}${lf(47,22,15,6,-48,c)}`,
 F5:(c,bg)=>`<path d="M50 91C41 78 21 62 21 40.5A29 29 0 0 1 79 40.5C79 62 59 78 50 91Z" fill="none" stroke="${c}" stroke-width="7" stroke-linejoin="round"/>${lf(40,55,32,11,40,c)}<path d="M41 53.5L59.5 32" stroke="${bg}" stroke-width="2.2" stroke-linecap="round"/>`,
};
module.exports={M};
