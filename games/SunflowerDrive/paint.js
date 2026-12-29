"use strict";
const $=id=>document.getElementById(id);
const pi=Math.PI,{sin,cos,abs,max,min,floor,sqrt}=Math;
const limit=(a,b,c)=>max(b,min(c,a));
const frac=a=>a-floor(a);
const hash=a=>frac(sin(a*127.1+332.23)*43758.545);
let seed=863;
function random(){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296}
function make(w,h,paint){
 const el=document.createElement('canvas');el.width=w;el.height=h;
 paint(el.getContext('2d'),w,h);return el
}
function oval(c,x,y,w,h,color,angle=0){
 c.fillStyle=color;c.beginPath();c.ellipse(x,y,w,h,angle,0,pi*2);c.fill()
}
function line(c,x,y,X,Y,w,color){
 c.strokeStyle=color;c.lineWidth=w;c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.stroke()
}
function mark(c,x,y,dx,dy,width,color){
 let f=width/(Math.hypot(dx,dy)||1),a=-dy*f,b=dx*f;
 c.fillStyle=color;c.beginPath();c.moveTo(x,y);
 c.lineTo(x+dx*.23+a*.56,y+dy*.23+b*.56);c.lineTo(x+dx+a*.24,y+dy+b*.24);
 c.lineTo(x+dx*.88-a*.28,y+dy*.88-b*.28);c.lineTo(x+dx*.13-a*.48,y+dy*.13-b*.48);c.fill()
}
function swipe(el,thin){
 const c=el.getContext("2d"),w=el.width,h=el.height;
 for(let i=0;i<410;i++){
  let r=random(), y=(.09+.82*r)*h, edge=abs(r-.5)*2;
  let x=(.035+random()*.075+edge**3*.092)*w;
  let end=w*(.88+random()*.094-edge**4*.054);
  if(thin){x*=.58;end+=12}
  c.globalAlpha=i<95?.88:.19;
  let col=i<95?"#ffca34":random()>.5?"#ffea74":"#ed9517";
  mark(c,x,y+sin(r*4)*h*.04,end-x,-h*(.048+random()*.04),h*(i<95?.18:.03)*random()+1,col)
 }
 c.globalAlpha=1
}
function leaf(c,x,y,s,angle,tone){
 c.save();c.translate(x,y);c.rotate(angle);c.scale(s,s);
 c.beginPath();c.moveTo(0,11);
 for(let i=0;i<11;i++){let a=(i-5)*.44,r=i%2?8:14;c.lineTo(r*sin(a),-r*cos(a))}
 c.closePath();c.fillStyle=tone;c.fill();line(c,0,15,0,-8,1.3,"#993f27");c.restore()
}
function emblem(el,woods){
 const c=el.getContext('2d'),s=el.width;c.clearRect(0,0,s,s);
 c.save();c.scale(s/160,s/160);c.translate(80,80);
 if(woods){leaf(c,0,0,4.6,.6,'#ffb72d');leaf(c,13,4,3.25,.9,'#f57424')}
 else {
  for(let k=0;k<2;k++)for(let j=0;j<21;j++){
   c.rotate(pi*2/21);let r=59+random()*18-7*k;
   c.save();c.rotate(.135*k);c.beginPath();c.moveTo(-8,-22);c.quadraticCurveTo(-18,-49,2,-r);
   c.quadraticCurveTo(16,-38,5,-25);c.fillStyle=k?'#ffcf20':'#e79212';c.fill();
   mark(c,-6,-32,7,-r+34,5,"#fff372");mark(c,4,-30,1,31-r,7,"#f8a20c");c.restore()
  }
  oval(c,0,0,37,37,"#9d470e");oval(c,0,0,33,33,"#482423");oval(c,0,0,24,24,"#281c27");
  for(let j=0;j<350;j++){let a=random()*pi*2,r=sqrt(random())*35;oval(c,r*cos(a),r*sin(a),1.35,1,random()<r/56?"#cf7321":"#623327",a)}
 }
 c.restore()
}
function dial(speed,woods){
 const c=$('dial').getContext('2d');c.clearRect(0,0,400,400);c.save();c.translate(200,200);
 for(let i=0;i<=48;i++){
  c.save();c.rotate(-2.28+i*4.56/48);line(c,0,-174,0,i%6?-158:-142,i%6?3.5:6,i>38?'#ffa440':'#fff2ce');c.restore()
 }
 c.rotate(-2.28+4.56*min(1,speed/(woods?12:108)));mark(c,0,-101,0,-83,24,'#ffb733');c.restore()
}
const colors=['#ffbd21','#ffdd46','#fa8b23','#f05713','#ffd680','#cf4e17'];
function texture(woods){
 return make(1200,1200,(c,w,h)=>{
  c.fillStyle=woods?'#b15026':'#8d7c32';c.fillRect(0,0,w,h);
  let asphalt=woods?['#ffbf68','#fabe68','#ffc976','#e6913f','#ffdb92','#e78b44','#ffe5a5']:['#506990','#6b81a1','#7c92ae','#5d7195','#435782','#465d84','#9499a5','#8b99ad'];
  let edge=woods?colors:['#a67130','#b8823c','#efb444','#eac065','#ffe379','#bcb354','#fdcd63'];
  let left=110,right=1090;
  c.fillStyle=woods?'#e8a348':'#657b99';c.fillRect(left,0,980,h);
  for(let i=0;i<32500;i++){
   let x=random()*w,y=random()*h,d=abs(x-w/2),outer=d>490+random()*10-5;
   let palette=outer?edge:asphalt;
   let v=random(),dx=(random()-.5)*29,dy=(11+v*78),sw=3+random()*19;
   if(woods){dx=(random()-.62)*64;dy=10+random()*31;sw*=1.35}
   c.globalAlpha=.16+random()*.64;
   let color=palette[floor(random()*palette.length)];
   if(!woods&&!outer&&d>435&&random()<.72)color="#283760";
   if(!woods&&d>545)color=random()>.5?'#637623':'#344e31';
   for(let yy=y;yy<h+dy;yy+=h){
    mark(c,x,yy,dx,-dy,sw,color);
    mark(c,x-sw*.37,yy,dx,-dy,sw*.1,'#fff1bb66');
    mark(c,x+sw*.38,yy,dx,-dy,sw*.19,'#25144655')
   }
  }
  if(!woods){
   for(let i=0;i<1850;i++){
    let x=random()<.5?128:1072,y=random()*h;
    if(i%3===0){
      if(y%225>104)continue;
      x=600
    }
    c.globalAlpha=random()*.55+.25;
    line(c,x+(random()-.5)*13,y,x+(random()-.5)*14,y+random()*36,1+random()*5,random()<.5?'#ffedb1':'#fff9df')
   }
  }else for(let i=0;i<1400;i++)leaf(c,random()*w,random()*h,.2+random()*.52,random()*6.28,colors[i%6]);
  c.globalAlpha=1
 })
}
function verge(woods){
 return make(1300,650,(c,w,h)=>{
  let g=c.createLinearGradient(0,0,0,h);g.addColorStop(0,woods?'#eba653':'#ffc21f');g.addColorStop(.22,woods?'#de762c':'#879226');g.addColorStop(.84,woods?'#a9491a':'#254531');c.fillStyle=g;c.fillRect(0,0,w,h);
  for(let i=0;i<27000;i++){
   let x=random()*w,y=random()**1.4*h,s=1+y*.056,p=woods?colors:['#ffcc04','#ffdf31','#fa9706','#a57913','#425e23','#2e5132','#909526'];
   mark(c,x,y,(random()-.62)*s*2.3,s*(random()+.1),s*(.4+random()*.54),p[floor(random()*(woods?6:y<42?4:7))])
  }
 })
}
function trunk(n){
 return make(260,1680,(c,w,h)=>{
  const base=n%2===0?'#ffc06d':'#84403f';
  let mid=y=>130+20*sin(y*.004+n)+y*.015-18;
  let size=y=>21+18*y/h+24*(y/h)**18;
  for(let j=0;j<3;j++){
   let y=240+j*390;
   line(c,mid(y),y,n%2?0:w,y-316,21,'#572948')
  }
  for(let y=0;y<h;y++){
   let x=mid(y),s=size(y);c.fillStyle='#422446';c.fillRect(x-s,y,2*s,1.1);c.fillStyle=base;c.fillRect(x-.35*s,y,s*1.34,1.1)
  }
  for(let j=0;j<3350;j++){
   let y=random()*h,s=size(y),p=2*random()-1,x=mid(y)+s*p;
   let a=p<-.2?['#301e43','#6d3f68','#502341']:p<.5?['#794849','#bf6740','#692e36']:['#ffda89','#f19855','#fff4b4'];
   c.globalAlpha=.68;mark(c,x,y,(random()-.45)*6,random()*65,1+random()*11,a[j%3]);
   if(j%22==0)mark(c,x,y,random()*33,random()*7,random()*15,'#311631')
  }
 })
}
function logImage(){
 return make(430,180,(c,w,h)=>{
  c.lineCap='round';line(c,184,109,250,19,23,'#48203a');line(c,240,34,253,17,12,'#f49737');
  line(c,55,127,373,86,95,'#4c2334');
  for(let i=0;i<190;i++){
   let u=random(),x=50+random()*309;
   mark(c,x,80+u*84-(x-50)*.13,26+random()*47,-8,random()*16,u<.4?['#d0722e','#ffa641','#79351d'][i%3]:i%2?'#844527':'#3c2033')
  }
  for(let i=0;i<5;i++)oval(c,57,124,41-i*8,45-i*9,i%2?'#bd602c':'#ffbc62',-.28)
 })
}
function assetsReady(){
 for(let k of ['car','flowers','walker','barrier']){
  let src=art[k],w={car:620,flowers:640,walker:1200,barrier:500}[k];
  art[k]=make(w,Math.round(w*src.height/src.width),(c,W,H)=>{c.imageSmoothingQuality='high';c.drawImage(src,0,0,W,H)})
 }
 art.road=[texture(false),texture(true)];art.ground=[verge(false),verge(true)];
 art.trees=[0,1,2,3].map(trunk);art.log=logImage();
 // Reuse painted stamps while letting each leaf drift and turn independently.
 art.floorLeaves=Array.from({length:6},(_,n)=>make(300,96,c=>{
  for(let j=0;j<28;j++){
   let x=150+(hash(n+j*.68)-.5)*220,y=48+(hash(n-j-8)-.5)*28;
   mark(c,x,y,32,-10,15,colors[j%6])
  }
 }));
 art.treeShade=make(1024,96,c=>{
  for(let j=0;j<5;j++)mark(c,1016,62-j*4,-1004,-j*5,34+j*4.4,
   ['#3720628e','#67296654','#32195536','#aa447622','#8f316314'][j]);
 });
 art.leaves=colors.map(tone=>make(72,72,c=>leaf(c,36,36,2,0,tone)));
 art.dabs=colors.concat(['#ffda57','#ff8a14']).map(tone=>make(72,32,c=>mark(c,1,16,70,0,28,tone)));
 art.small=[310,160,78,42,22].map(s=>make(s,s,c=>c.drawImage(art.flowers,0,0,s,s)));
 document.querySelectorAll('.paint canvas').forEach(c=>swipe(c,false));swipe($('underline'),true)
}
const art={};
async function preload(){
 await Promise.all(['sky','car','forest','walker','flowers','barrier'].map(async name=>{
  let image=new Image();image.src='assets/'+name+'.png';await image.decode();art[name]=image
 }));assetsReady()
}