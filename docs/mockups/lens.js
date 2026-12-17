async function drawGlass(background,mode,rev){
const surface=document.getElementById('optics'),card=document.getElementById('card');
const art=new Image();
art.src=assets[background];
const second=mode==='duel'?new Image():null;
if(second)second.src=assets['second-banner'];
await Promise.all([art.decode(),second?.decode(),document.fonts.ready]);
if(rev!==revision)return;
const W=1880,H=Math.round(1880*52.4/96);
surface.width=W;surface.height=H;
const ctx=surface.getContext('2d',{alpha:false});
const composition=document.createElement('canvas');
composition.width=W;composition.height=H;
const paint=composition.getContext('2d',{alpha:false});
function cover(image,left,width){
 const scale=Math.max(width/image.width,H/image.height);
 const w=image.width*scale,h=image.height*scale;
 paint.drawImage(image,left+(width-w)*.5,(H-h)*.5,w,h);
}
if(second){
 const upper=.58*W,lower=.42*W;
 cover(art,0,upper);
 paint.save();
 paint.beginPath();paint.moveTo(upper,0);paint.lineTo(W,0);
 paint.lineTo(W,H);paint.lineTo(lower,H);paint.closePath();paint.clip();
 cover(second,lower,W-lower);
 paint.restore();
 paint.beginPath();paint.moveTo(upper,0);paint.lineTo(lower,H);
 paint.strokeStyle='#151515';paint.lineWidth=15;paint.stroke();
 paint.strokeStyle='#dedede';paint.lineWidth=5;paint.stroke();
}else{
 cover(art,0,W);
}
 // Sample each side of the actual crop, excluding the divider.
 const image=paint.getImageData(0,0,W,H),colors=image.data;
 const dividerAt=y=>(.58-.16*y/H)*W;
 function bannerAccent(right) {
   const offset=[0,0,0];
   let total=0;
   for(let y=8;y<H;y+=16)for(let x=8;x<W;x+=16){
     if(second&&(right?x<dividerAt(y)+20:x>dividerAt(y)-20))continue;
     const i=(y*W+x)*4;
     const red=colors[i],green=colors[i+1],blue=colors[i+2];
     const gray=(red+green+blue)/3;
     const chroma=Math.max(red,green,blue)-Math.min(red,green,blue);
     const weight=.25+chroma/80;
     offset[0]+=(red-gray)*weight;
     offset[1]+=(green-gray)*weight;
     offset[2]+=(blue-gray)*weight;
     total+=weight;
   }
   return offset.map(value=>value/total);
 }
 const leftAccent=bannerAccent(false),rightAccent=second?bannerAccent(true):leftAccent;
 const accentColor=offset=>'rgb('+offset.map(value=>Math.round(210+value*.85)).join(' ')+')';
 const duelists=card.querySelectorAll('.duelist');
 [leftAccent,rightAccent].forEach((accent,i)=>{
   duelists[i]?.style.setProperty('--glass-accent',accentColor(accent));
 });
 const clamp=x=>Math.max(0,Math.min(1,x));
 const smooth=t=>t*t*(3-2*t);
 const output=ctx.createImageData(W,H),out=output.data;
 // Exposed and refracted areas share one graded image. A soft shoulder
 // reserves contrast for text by scaling the bright pixels equally in RGB.
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){
   const k=(y*W+x)*4,u=x/W,v=y/H;
   let light=.58-.18*v-.24*(u-.5)**2;
   let shoulder=1;
   if(mode==='land'){
     const shade=clamp((v-.4)*2.3),left=clamp((.62-u)*2.3);
     light=Math.max(.22,(1-.48*shade-.76*left)*(background==='daily'?.92:1.09));
     shoulder=Math.max(shade,left);
   }
   if(mode==='clan')light=.78;
   if(mode==='podium')light=.51;
   if(mode==='duel')light=.84;
   const luma=(.2126*colors[k]+.7152*colors[k+1]+.0722*colors[k+2])*light;
   const excess=Math.max(0,luma-82);
   const compression=excess/(excess+22);
   const gain=light*(1-shoulder*excess*compression/Math.max(1,luma))*.88;
   for(let ch=0;ch<3;ch++)colors[k+ch]*=gain;
 }
 paint.putImageData(image,0,0);
 ctx.drawImage(composition,0,0);
 ctx.filter='blur(3px)';
 ctx.drawImage(composition,0,0);
 ctx.filter='none';
 const soft=ctx.getImageData(0,0,W,H).data;
 out.set(colors);
 for(let k=0;k<out.length;k+=4){
   for(let ch=0;ch<3;ch++)out[k+ch]+=(soft[k+ch]-colors[k+ch])*.28;
 }
 const sample=(x,y)=>(Math.min(H-1,Math.max(0,Math.round(y)))*W+
                       Math.min(W-1,Math.max(0,Math.round(x))))*4;
 const rect=card.getBoundingClientRect(), scale=W/rect.width;
 const panes=[...card.querySelectorAll('.pane')].map(el=>{
   const r=el.getBoundingClientRect();
   return {x:(r.left-rect.left)*scale,y:(r.top-rect.top)*scale,
     w:r.width*scale,h:r.height*scale,r:parseFloat(getComputedStyle(el).borderTopLeftRadius)*scale};
 });

 // A deterministic normal map. Adjacent triangles sample slightly different
 // bits of the original banner. The strongest facets sit near opposite corners.
 let seed=3419;
 function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
 ctx.fillStyle='rgb(128,128,128)';
 ctx.fillRect(0,0,W,H);
 function facet(a,b,c) {
   const angle=random()*Math.PI*2;
   const shade=128+Math.round((random()-.5)*245);
   ctx.fillStyle='rgb('+Math.round(128+118*Math.cos(angle))+','+
                 Math.round(128+118*Math.sin(angle))+','+shade+')';
   ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.lineTo(...c);
   ctx.closePath();ctx.fill();
 }
 for(const p of panes){
   const cols=Math.max(3,Math.round(p.w/102)),rows=Math.max(3,Math.round(p.h/94));
   const grid=Array.from({length:rows+1},(_,y)=>Array.from({length:cols+1},(_,x)=>[
     p.x+(x+(x&&x<cols?(random()-.5)*.84:0))*p.w/cols,
     p.y+(y+(y&&y<rows?(random()-.5)*.86:0))*p.h/rows
   ]));
   for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){
     const a=grid[y][x],b=grid[y][x+1],c=grid[y+1][x],d=grid[y+1][x+1];
     if(random()<.62){facet(a,b,c);facet(d,c,b)}
     else{facet(a,b,d);facet(a,d,c)}
   }
 }
 const normals=ctx.getImageData(0,0,W,H).data;
 for(const p of panes){
   const cx=p.x+p.w/2,cy=p.y+p.h/2;
   const bevel=Math.min(22,p.h*.12,p.r*.7);
   const cut=Math.min(p.w,p.h)*.62;
   if(!bevel||!cut)continue;
   for(let y=Math.max(0,Math.floor(p.y));y<Math.min(H,p.y+p.h);y++){
     for(let x=Math.max(0,Math.floor(p.x));x<Math.min(W,p.x+p.w);x++){
       const ix=4*(y*W+x),px=x-cx,py=y-cy;
       // Signed distance to a rounded rectangle and outward surface normal.
       const dx=Math.abs(px)-p.w/2+p.r,dy=Math.abs(py)-p.h/2+p.r;
       const ax=Math.max(dx,0),ay=Math.max(dy,0),len=Math.sqrt(ax*ax+ay*ay);
       const depth=p.r-len-Math.min(Math.max(dx,dy),0);
       if(depth<0)continue;
       const nx=Math.sign(px)*(len?ax/len:dx>dy?1:0);
       const ny=Math.sign(py)*(len?ay/len:dy>=dx?1:0);
       const fx=x-p.x,fy=y-p.y;
       const corner=clamp(1-Math.min(fx+fy*.70,(p.w-fx)+(p.h-fy)*.70)/cut);
       const facetWeight=.05+.56*corner+.19*clamp(1-depth/70);
       const rotation=(normals[ix+2]-128)/127;
       const tiltX=(normals[ix]-128)*.10*facetWeight;
       const tiltY=(normals[ix+1]-128)*.10*facetWeight;
       const near=clamp(1-depth/bevel);
       // Refract all channels together so high-contrast edges stay neutral.
       const sine=near*near*(2-near);
       const ray=Math.asin(sine)-Math.asin(sine/1.49);
       const shift=Math.tan(ray)*bevel*2.5;
       const off=sample(x-nx*shift+tiltX,y-ny*shift+tiltY);
       const blurMix=.54+.12*corner-.35*smooth(near);
       const transmission=1+rotation*facetWeight*.075;
       let shine=0;
       if(near>0){
         const light=nx*.59+ny*.81;
         const glint=.5+.5*Math.cos((fx*.78+fy)*.016+cx*.005);
         const specular=Math.abs(light)**6*(.43+.57*glint);
         const outer=Math.exp(-((depth-1.25)**2)/1.52)*(26+82*specular+27*glint);
         const inner=Math.exp(-((depth-bevel*.55)**2)/(bevel*.74))*specular*17;
         shine=outer+inner+specular*near**4*35-10*near**2;
       }
       for(let ch=0;ch<3;ch++){
         const idx=off+ch;
         out[ix+ch]=(colors[idx]+(soft[idx]-colors[idx])*blurMix)*transmission+shine;
       }
     }
   }
 }
 ctx.putImageData(output,0,0);
}
