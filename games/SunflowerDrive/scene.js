"use strict";
const world=$('world'),ctx=world.getContext('2d',{alpha:false});
let redraw=true;
let W=1600,H=900,unit=1,horizon,foot,span,amp,phase,offset,depth,clock=0,viewX=0;
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
function resize(){
 redraw=true;
 let dpr=min(2,devicePixelRatio,2000/innerWidth,1500/innerHeight);
 world.width=Math.round(innerWidth*dpr);world.height=Math.round(innerHeight*dpr);
 W=H*world.width/world.height; unit=world.height/H;
 ctx.setTransform(unit,0,0,unit,0,0)
}
function center(t){
 let u=limit(1-t,0,1);
 return W*.5-offset*t+amp*(u**1.7)*(.46+.54*sin(pi*u))*sin(phase+10.8*u-4.45)
}
function project(d){
 let t=21/(21+d);
 return {t,x:center(t),y:horizon+depth*t,r:span*t}
}
function landscape(c,z){
 let bh=woods?623:498,wide=max(W*1.085,bh*(W>950?2.1:1.76));
 let dx=(W-wide)*.5+min(W*.033,72)*sin(phase*.83)-viewX*W*.008;
 if(W<850&&!woods)dx=(W-wide)*.5-.17*wide+14*sin(phase);
 dx=limit(dx,W-wide,0);
 c.drawImage(woods?art.forest:art.sky,dx,0,wide,bh);
 const y=horizon+14;
 if(woods){
  // Fade from the forest floor in the distant painting to moving leaf litter.
  for(let i=0;i<80;i+=2){
   c.globalAlpha=i/80;
   c.drawImage(art.ground[1],0,i*650/(H-y),1300,3.5,0,y+i,W,2.4)
  }
  c.globalAlpha=1;
  const cut=80*650/(H-y);
  c.drawImage(art.ground[1],0,cut,1300,650-cut,0,y+80,W,H-y-80)
 }else c.drawImage(art.ground[0],0,y,W,H-y);
 // Composite asphalt over flowers instead of clipping every flower to a complex path.
 if(!woods)sunflowers(c,z);
 // A projected strip of paint stays attached to each piece of the road.
 let texture=art.road[+woods],step=max(1,Math.round(1.7*unit))/unit;
 
 for(let yy=horizon+6;yy<H;yy+=step){
  let t=(yy-horizon)/depth,r=span*t*1.2245,x=center(t);
  let v=frac((21/t-21+z)/46+.04),source=1200*(1-v);
  let size=limit(1200*step*21/(46*t*t*depth),1,80);
  if(woods&&t<.2)c.globalAlpha=limit((t-.05)/.15,0,1);
  else c.globalAlpha=1;
  let trim=woods?0:limit(105-50*(t-.35),38,110)+5*sin(yy*.55);
  let half=r*(1-trim/600);
  c.drawImage(texture,trim,min(1200-size,source),1200-2*trim,size,x-half,yy,half*2,step+.68/unit);

 }
}
function sunflowers(c,z){
 let start=floor((z-16)/4.2);

 for(let i=start+47;i>=start;i--){
  let d=i*4.2-z;
  let {x,y,r,t}=project(d);
  if(d>=168||y>H+r*.74||r<3)continue;
  for(let side of [-1,1]){
   let maxCols=min(20,Math.ceil((W*.5+abs(x-W*.5))/r*1.98));
   for(let k=maxCols;k>=0;k--){
    let n=i*92+k*13+side*41,rand=hash(n);
    let w=r*(.53+.28*rand),h=w*(.69+.22*hash(n+1));
    let X=x+side*r*(1.4+k*.5+.18*hash(n+2)),Y=y+r*(.116+.12*hash(n+3));
    if(X<-w*.6||X>W+w*.6||Y-h>H)continue;
    let img=w>380?art.flowers:art.small[w>190?0:w>94?1:w>44?2:w>24?3:4];
    let tilt=.15*(hash(n+4)-.5)+.038*sin(clock*1.75+X*.009+i*.52);
    c.save();c.translate(X,Y);c.rotate(tilt);if(rand>.53)c.scale(-1,1);
    if(d>115)c.globalAlpha=limit((168-d)/53,0,1);
    c.drawImage(img,-w/2,-h,w,h);c.restore()
   }
  }
 }
}
function dab(c,image,x,y,length,width,angle){
 c.save();c.translate(x,y);c.rotate(angle);c.drawImage(image,0,-width*.5,length,width);c.restore()
}
function forest(c,z){
 let base=floor((z-12)/10.7);
 for(let i=base+11;i>=base;i--){
  for(let k=0;k<5;k++){
   let side=k%2?-1:1,n=i*33+k*67;
   let {x,y,r,t}=project(i*10.7-z+hash(n)*7);
   let X=x+side*r*(1.44+.4*hash(n+1)+floor(k/2)*1.1);
   if(t<=.25||y>1020||X<-r*.35||X>W+r*.35)continue;
   let w=(.32+hash(n+2)*.24)*r,h=w*10.6;
   c.save();c.globalAlpha=limit((t-.25)*3.6,0,1);
   if(k<=1){
    let len=min(W*2,r*(2.9+hash(n+3)*2.7));
    c.save();c.translate(X+w*.09,y);c.rotate(-.202);
    c.drawImage(art.treeShade,-len,-r*.175,len*1.01,r*.3);c.restore()
   }
   shadow(c,X,y,w*.42,w*.09);
   c.translate(X,y+3);c.transform(1,0,.09*(hash(n+5)-.5)+sin(clock*.96+n)*.009,1,0,0);
   c.drawImage(art.trees[Math.abs(i+k)%4],-w*.5,-h,w,h);
   c.drawImage(art.floorLeaves[abs(n)%6],-w*.47,-w*.15,w*.94,w*.3)
   if(y>h*.61)for(let f=0;f<68;f++){
    let a=(hash(n+f*3.3)-.5)*w*5,b=hash(n+f*.7)*w*1.4-h*.84;
    if(b+y < -w*.16)continue;
    mark(c,a,b,w*(.12+.12*sin(clock*1.5+n+f*.48)),w*.09,w*.088,colors[f%6])
   }
   c.restore()
  }
 }
}
function breeze(c,z){
 if(woods&&!reduced){
  // Flecks of sunlit paint shift in groups as the breeze moves across the canopy.
  for(let i=0;i<260;i++){
   const x=W*hash(i+8),y=(hash(i-6)**1.75)*310;
   const wind=sin(1.42*clock-x*.008+y*.007);
   const angle=.8*sin(i*9+clock*.65)+wind*.58;
   const len=6+hash(i+3)*17;
   c.globalAlpha=.09+.32*Math.pow((wind+1)*.5,2);
   dab(c,art.dabs[i%3?6:7],x+wind*12,y,len,2+hash(i+88)*6,angle)
  }
  c.globalAlpha=1
 }
 let num=woods?122:32;
 for(let i=0;i<num;i++){
  let p=hash(i+2),v=clock*(.65+p*.66)*(reduced?.25:1);
  let x=frac(hash(i*7.1)+v*.044+z*.00027)*W,y=frac(hash(i+5)+v*(woods?.062:.031)+z*.0007);
  let a=sin(v*1.7+i)+v*.4,s=.19+p*p*.55;
  if(woods){
   if(y>.54&&abs(x-W/2)<span*.87)continue;
   c.save();c.translate(x+cos(v*.74+i)*38,y*H);c.rotate(a);
   c.drawImage(art.leaves[i%6],-18*s,-18*s,36*s,36*s);c.restore();
   if(i%3===1)mark(c,x,y*H,12+30*sin(v+i),-13*cos(v*.84+i),5,'#ffe98990')
  }else if(y>.38&&abs(x-W/2)>span*.49){
   mark(c,x,y*H,15*s*cos(a),22*s*sin(a),8*s,i%3?'#ffe257':'#ffb20d')
  }
 }
}
function shadow(c,x,y,w,h){
 c.save();c.translate(x,y);c.scale(w,h);
 let g=c.createRadialGradient(0,0,.12,0,0,1);g.addColorStop(0,'#100f23ed');g.addColorStop(.56,'#191329b3');g.addColorStop(1,'#16112b00');oval(c,0,0,1,1,g);c.restore()
}
function sparkle(c,x,y,s){
 c.fillStyle='#ffffdc';c.beginPath();c.moveTo(x,y-s);c.lineTo(x+s*.25,y-s*.23);c.lineTo(x+s*.85,y);
 c.lineTo(x+s*.2,y+s*.23);c.lineTo(x,y+s);c.lineTo(x-s*.2,y+s*.23);c.lineTo(x-s*.85,y);c.lineTo(x-s*.2,y-s*.23);c.fill()
}
function object(c,item,d){
 const {x,y,t,r}=project(d),X=x+item.lane*r;
 if(item.kind==='gate'){
  for(let sign of [-1,1]){
   let px=x+r*sign*1.02;
   line(c,px,y,px,y-r*.9,max(1,r*.019),'#542721');
   line(c,px+r*.008,y,px+r*.008,y-r*.9,max(1,r*.006),'#ffecb4');
   for(let j=0;j<4;j++)for(let a=0;a<5;a++){
    c.fillStyle=(a+j)%2?'#162946':'#ffefb3';c.fillRect(px+r*.06*a,y-r*(.9-j*.06),r*.061,r*.061)
   }
  }
  line(c,x-r,y,x+r,y,max(2,r*.025),'#ffcf45');return
 }
 if(item.kind==='gift'){
  let size=r*.246,Y=y-size*(.65+.12*sin(clock*3.3+d*.05));
  shadow(c,X,y,size*.52,size*.1);
  let glow=c.createRadialGradient(X,Y,0,X,Y,size*.87);glow.addColorStop(0,'#ffffa8');glow.addColorStop(.53,'#ffc7169c');glow.addColorStop(1,'#fff57e00');
  oval(c,X,Y,size*.87,size*.87,glow);oval(c,X,Y,size*.49,size*.49,'#fff7ae');oval(c,X,Y,size*.46,size*.46,'#d58015');
  c.drawImage($('token'),X-size*.49,Y-size*.49,size*.98,size*.98);
  sparkle(c,X+size*.4,Y-size*.36,size*(.09+.06*sin(clock*5)));
 }else{
  let w=r*(woods?.68:.59),h=w*(woods?.42:.5);
  shadow(c,X,y,w*.71,w*.11);c.drawImage(woods?art.log:art.barrier,X-w*.5,y-h,w,h);
  if(!woods&&sin(clock*6)>0)for(let a of [-.34,.34])oval(c,X+a*w,y-h*.86,h*.052,h*.05,'#fff4a3')
 }
}
function hero(c,z){
 let X=W*.5-offset+trip.x*span,Y=foot,active=state==='playing';
 let bob=active?sin(z*(woods?.87:1.2))*(woods?2.8:1.25):0;
 if(woods){
  let h=min(225,span*.69),w=art.walker.width/4/art.walker.height*h;
  let frame=floor(z*.53)%4;
  mark(c,X+16,Y,-h*1.48,h*.62,h*.32,"#341947a1");
  shadow(c,X,Y,w*.46,11);c.save();c.translate(X,Y+bob);c.rotate(trip.turn*.047);
  c.drawImage(art.walker,frame*300,0,300,art.walker.height,-w*.5,-h,w,h);c.restore()
 }else{
  let w=min(span*.445,193),h=w*.92;
  shadow(c,X-12,Y-3,w*.79,w*.164);oval(c,X,Y-6,w*.49,w*.059,'#101426c9');
  c.save();c.translate(X,Y+bob);c.rotate(trip.turn*.056);
  c.drawImage(art.car,-w*.5,-h,w,h);
  if(braking&&active)for(let s of [-1,1]){c.shadowBlur=18;c.shadowColor='red';oval(c,w*s*.388,-h*.315,w*.045,w*.048,'#ff7051')}
  c.restore()
 }
}
// The three slots stay aligned with the lanes even when a bend hides an object.
function laneGuide(c){
 const scale=woods?.215:1;
 const hazard=trip.items.find(o=>o.kind==='block'&&!o.done&&o.at>=trip.pos-scale);
 const near=hazard&&(hazard.at-trip.pos)/scale < (woods?36:55);
 const gift=near&&trip.items.find(o=>o.kind==='gift'&&!o.done&&o.at<hazard.at&&o.at>trip.pos-scale);
 let targetY=foot+54;
 if(matchMedia('(pointer:coarse), (max-width:760px)').matches&&(innerHeight<500||innerWidth<560&&innerHeight<810))targetY=338;
 c.save();c.translate(W/2,targetY);let size=limit(H/innerHeight,.86,1.38);
 c.scale(size,size);c.beginPath();c.roundRect(-71,-16,142,34,17);
 c.fillStyle='#0b1d38de';c.fill();c.strokeStyle='#fff6cb78';c.lineWidth=1;c.stroke();
 for(let lane=-1;lane<=1;lane++){
  let x=lane*43,bad=near&&hazard.lane===lane*.63,prize=gift&&gift.lane===lane*.63;
  if(bad){
   c.fillStyle='#f35839';c.beginPath();c.roundRect(x-14,-7,28,10,3);c.fill();
   for(let dx of [-9,0,9])line(c,x+dx-3,2,x+dx+3,-6,3.5,'#ffedd2')
  }else if(prize){
   c.drawImage($('token'),x-9,-11,18,18)
  }else{
   c.fillStyle='#fffbde8a';c.beginPath();c.roundRect(x-12,-4,24,4,2);c.fill()
  }
 }
 let x=trip.x/.63*43;
 c.fillStyle='#fff9dc';c.beginPath();c.moveTo(x,4);c.lineTo(x-6,12);c.lineTo(x+6,12);c.fill();
 c.restore()
}
function render(dt){
 const c=ctx,z=trip.pos/(woods?.215:1);
 phase=z/38+(woods?.29:0);
 horizon=woods?428:405;foot=W<930?688:712;
 span=min(woods?373:420,W*(woods?.53:.52));
 depth=foot-horizon;amp=min(W*.225,woods?182:256);
 viewX+=(trip.x-viewX)*(1-Math.exp(-dt*6.5));
 offset=viewX*span*(W<925?.58:.27);
 landscape(c,z);
 if(woods)forest(c,z);
 breeze(c,z);
 let after=[];
 for(let i=trip.items.length-1;i>=0;i--){
  let obj=trip.items[i],d=(obj.at-trip.pos)/(woods?.215:1);
  if(d>(woods?94:116)||d< -8||obj.taken||obj.at<=trip.cp*trip.step)continue;
  if(d<0)after.push([obj,d]);else object(c,obj,d)
 }
 hero(c,z);
 for(let [obj,d] of after)object(c,obj,d);
 for(let a of particles){
  c.globalAlpha=limit(a.life*2,0,1);
  if(a.shape)leaf(c,a.x,a.y,a.size*.055,a.life*5,a.color);
  else sparkle(c,a.x,a.y,a.size*a.life*1.65)
 }
 c.globalAlpha=1
 if(state==='playing')laneGuide(c)
}