const G='#3B7366';
// 둥근 유칼립투스 잎(동전잎): 중심 cx,cy, 반지름 r, 각도 a(잎끝 방향)
const coin=(cx,cy,r,a,fill)=>`<path transform="translate(${cx} ${cy}) rotate(${a})" d="M0 ${-r*1.12}C${r*.62} ${-r*.78} ${r} ${-r*.3} ${r} ${r*.12}C${r} ${r*.68} ${r*.55} ${r} 0 ${r}C${-r*.55} ${r} ${-r} ${r*.68} ${-r} ${r*.12}C${-r} ${-r*.3} ${-r*.62} ${-r*.78} 0 ${-r*1.12}Z" fill="${fill}"/>`;
const M={
 X1:(c)=>`<path d="M50 90C50 70 51 46 54 14" fill="none" stroke="${c}" stroke-width="4.6" stroke-linecap="round"/>
   ${coin(35,66,11.5,-62,c)}${coin(66,58,11,58,c)}${coin(38,40,9.5,-55,c)}${coin(65,32,8.5,52,c)}${coin(55,12,6.5,8,c)}`,
 S2:(c)=>`<path d="M50 82V52" stroke="${c}" stroke-width="5.2" stroke-linecap="round"/>
   <path d="M50 54C50 40 41 30 24 30C24 46 33 55 50 54Z" fill="${c}"/><path d="M50 50C50 33 60 20 79 21C79 39 68 50 50 50Z" fill="${c}"/>
   <circle cx="50" cy="88" r="5" fill="${c}"/>`,
 S3:(c,bg='#fff')=>`<path d="M14 86C14 46 40 16 86 14C86 56 58 86 14 86Z" fill="${c}"/>
   <path d="M20 80C38 60 58 40 80 20" fill="none" stroke="${bg}" stroke-width="3.6" stroke-linecap="round"/>
   <path d="M38 61L32 38M52 47L48 27M48 54L70 58M62 40L78 44" fill="none" stroke="${bg}" stroke-width="2.6" stroke-linecap="round"/>
   <circle cx="48" cy="54" r="5.2" fill="${bg}"/>`,
 S4:(c,bg='#fff')=>`<path d="M48.4 94C30 76 16 60 16 41C16 22 29 9 46 7.5C41 30 42 62 48.4 94Z" fill="${c}"/>
   <path d="M51.6 94C70 76 84 60 84 41C84 22 71 9 54 7.5C59 30 58 62 51.6 94Z" fill="${c}"/>`,
 S5:(c,bg='#fff')=>`<path d="M48.4 94C30 76 16 60 16 41C16 22 29 9 46 7.5C41 30 42 62 48.4 94Z" fill="${c}"/>
   <path d="M51.6 94C70 76 84 60 84 41C84 22 71 9 54 7.5C59 30 58 62 51.6 94Z" fill="${c}"/><circle cx="50" cy="38" r="7.5" fill="${bg}"/><circle cx="50" cy="38" r="3.6" fill="${c}"/>`,
};
module.exports={M,G};
