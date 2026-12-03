const ot=require('opentype.js'),fs=require('fs');
const cache={};const load=(p)=>cache[p]??=ot.parse(fs.readFileSync(p).buffer.slice(0));
const leafD=(bx,by,h,w)=>`M${bx} ${by}C${bx+w} ${by-h*.3} ${bx+w*.8} ${by-h*.8} ${bx} ${by-h}C${bx-w*.8} ${by-h*.8} ${bx-w} ${by-h*.3} ${bx} ${by}Z`;
// mark: 'none' | 'dots'(지금 방점) | 'leaves'(잎 방점: 콕마다 잎 한 장, 서로 바깥으로 기움) | 'sprout'(두 콕 사이 위에 새싹)
function wordmark(fontPath,opt={}){const font=load(fontPath);const size=100,track=opt.track??-0.03,col=opt.color??'#3B7366',mk=opt.mark??'none';let x=0,body='',extra='',minY=1e9,maxY=-1e9;const kx=[];let ktop=1e9;
 [...'동네콕콕'].forEach((ch)=>{const g=font.charToGlyph(ch);const p=g.getPath(x,90,size);const bb=p.getBoundingBox();minY=Math.min(minY,bb.y1);maxY=Math.max(maxY,bb.y2);const adv=g.advanceWidth/font.unitsPerEm*size;
  if(ch==='콕'){kx.push(x+adv/2);ktop=Math.min(ktop,bb.y1);} body+=`<path d="${p.toPathData(1)}"/>`;x+=adv+track*size;});
 const gy=ktop-size*.05;
 if(mk==='dots') kx.forEach(cx=>extra+=`<circle cx="${cx.toFixed(1)}" cy="${(gy-size*.09).toFixed(1)}" r="${size*.065}" fill="${col}"/>`);
 if(mk==='leaves') kx.forEach((cx,i)=>extra+=`<path transform="rotate(${i?30:-30} ${cx.toFixed(1)} ${gy.toFixed(1)})" d="${leafD(+cx.toFixed(1),+gy.toFixed(1),size*.17,size*.07)}" fill="${col}"/>`);
 if(mk==='sprout'){const cx=(kx[0]+kx[1])/2-size*.01,by=ktop+size*.01,sh=size*.13;extra+=`<path d="M${cx} ${by}V${by-sh}" stroke="${col}" stroke-width="${size*.06}" stroke-linecap="round"/><path transform="rotate(-58 ${cx} ${by-sh+1})" d="${leafD(cx,by-sh+1,size*.2,size*.085)}" fill="${col}"/><path transform="rotate(52 ${cx} ${by-sh-1})" d="${leafD(cx,by-sh-1,size*.27,size*.105)}" fill="${col}"/>`;}
 const W=x-track*size,pad=8,top=minY-pad-(mk==='none'?0:size*.42);
 return `<svg viewBox="${-pad} ${top.toFixed(1)} ${(W+pad*2).toFixed(1)} ${(maxY-top+pad).toFixed(1)}" height="H"><g fill="${col}">${body}</g>${extra}</svg>`;}
module.exports={wordmark};
