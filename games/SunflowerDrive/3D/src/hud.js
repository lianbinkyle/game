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
export {swipe,dial,emblem}