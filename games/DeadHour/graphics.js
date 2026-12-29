'use strict'
const $=id=>document.getElementById(id)
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v))
function randomStream(seed) {
  return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
}
const icons={
 play:'M4 1h2v2h3v2h3v2h3v2h-3v2H9v2H6v2H4z',
 book:'M1 2h6v1h2V2h6v12H9v1H7v-1H1z M3 4v8h4V4z M9 4v8h4V4z',
 phones:'M5 1h6v1h2v2h2v10h-1v1h-4V8h3V5h-2V3H5v2H3v3h3v7H2v-1H1V4h2V2h2z',
 sound:'M1 6h3V4h2V2h2v12H6v-2H4v-2H1z M10 5h1v1h1v4h-1v1h-1z M12 2h1v1h1v2h1v6h-1v2h-1v1h-1v-2h1V4h-1z',
 mute:'M1 6h3V4h2V2h2v12H6v-2H4v-2H1z M10 5h1v1h1v1h1V6h1V5h1v2h-1v2h1v2h-1v-1h-1V9h-1v1h-1v1h-1V9h1V7h-1z',
 full:'M1 1h6v2H3v4H1zM9 1h6v6h-2V3H9zM1 9h2v4h4v2H1zM13 9h2v6H9v-2h4z',
 exit:'M5 1h2v6H1V5h4zM9 1h2v4h4v2H9zM1 9h6v6H5v-4H1zM9 9h6v2h-4v4H9z',
 close:'M2 2h2v2h2v2h4V4h2V2h2v2h-2v2h-2v4h2v2h2v2h-2v-2h-2v-2H6v2H4v2H2v-2h2v-2h2V6H4V4H2z',
 pause:'M3 2h4v12H3zM9 2h4v12H9z',
 eye:'M1 7h1V5h2V4h8v1h2v2h1v2h-1v2h-2v1H4v-1H2V9H1zM3 7v2h2v1h6V9h2V7h-2V6H5v1zM7 6h2v4H7z',
 sun:'M7 1h2v3H7zM3 3h2v2H3zM11 3h2v2h-2zM1 7h2v2H1zM13 7h2v2h-2zM4 10V7h1V6h1V5h4v1h1v1h1v3z M1 11h14v1H1z M4 13h8v1H4z'
}
function icon(id){return '<svg viewBox="0 0 16 16" fill="currentColor" fill-rule="evenodd" aria-hidden="true"><path d="'+icons[id]+'"/></svg>'}
document.querySelectorAll('[data-icon]').forEach(i=>i.innerHTML=icon(i.dataset.icon))

// Block lettering with individually chipped edges, laid out on a 250-pixel grid.
function printLogo(){
 const pen=$('title').getContext('2d'), rand=randomStream(720)
 const paths={
 D:'M0 0H49V4H54V9H58V65H54V70H49V74H0Z M19 15H35V18H39V56H35V59H19Z',
 E:'M0 0H58V15H20V29H52V44H20V59H58V74H0Z',
 A:'M0 74V11H4V5H9V0H49V5H54V11H58V74H39V49H19V74Z M19 16H39V34H19Z',
 H:'M0 0H19V29H39V0H58V74H39V45H19V74H0Z',
 O:'M0 8H4V4H8V0H50V4H54V8H58V66H54V70H50V74H8V70H4V66H0Z M19 16H39V58H19Z',
 U:'M0 0H19V58H39V0H58V66H54V70H50V74H8V70H4V66H0Z',
 R:'M0 0H50V4H54V8H58V36H54V40H48V44H53V51H56V63H59V74H39V64H36V55H33V47H19V74H0Z M19 15H39V32H19Z'
 }
 for(let [i,l] of [...'DEADHOUR'].entries()){
  pen.save();pen.translate(i%4*64,Math.floor(i/4)*81)
  pen.fillStyle=i<4?'#ffefd3':'#ff462c'
  pen.fill(new Path2D(paths[l]),'evenodd')
  for(let n=0;n<170;n++){
   let x=rand()*58|0,y=rand()*74|0
   if(n<65)y=rand()<.5?0:73
   pen.clearRect(x,y,rand()<.15?3:1,rand()<.1?2:1)
  }
  pen.restore()
 }
}
printLogo()
const road=new Image()
road.src=media.road
const screenCanvas=$('world'),ctx=screenCanvas.getContext('2d'),air=$('air'),ash=air.getContext('2d')
let w,h,scale
function resize(){
 const aspect=innerWidth/innerHeight
 h=Math.round(Math.max(392,450/aspect))
 w=Math.round(h*aspect)
 screenCanvas.width=w;screenCanvas.height=h
 air.width=Math.ceil(innerWidth/2);air.height=Math.ceil(innerHeight/2)
 ctx.imageSmoothingEnabled=false
}
resize(); addEventListener('resize',resize)
const embers=Array.from({length:95},()=>[Math.random(),Math.random(),Math.random(),Math.random()])
function particles(t,playing){
 ash.clearRect(0,0,air.width,air.height)
 for(const [x,y,z,b] of embers){
  const u=(x+t*(b+.5)*.018)%1,v=1-(y+t*(.014+z*.033))%1
  ash.fillStyle=z>.58?'#ffac53':'#ff4d24'
  ash.globalAlpha=(.45+.4*Math.sin(b*21+2*t))*(playing?.36:1)
  ash.fillRect(Math.floor(u*air.width+9*Math.cos(t+z*42)),Math.floor(v*air.height),z>.8?2:1,z>.91?3:1)
 }
}
function box(x,y,b,d,c){ctx.fillStyle=c;ctx.fillRect(Math.round(x),Math.round(y),b,d)}
function glow(x,y,r,color,strength=1){
 const fill=ctx.createRadialGradient(x,y,0,x,y,r)
 fill.addColorStop(0,color);fill.addColorStop(1,color.slice(0,7)+'00')
 ctx.save();ctx.globalCompositeOperation='lighter';ctx.globalAlpha*=strength
 ctx.fillStyle=fill;ctx.fillRect(x-r,y-r,2*r,2*r);ctx.restore()
}
function words(label,x,y,color,size=10){
 ctx.fillStyle=color;ctx.textAlign='center';ctx.font='bold '+size+'px Consolas,monospace'
 ctx.fillText(label,x,y)
}
function taxi(car,t){
 const {x,y,a,id}=car,rand=randomStream(129+id)
 ctx.save();ctx.translate(x,-y)
 ctx.rotate(a)
 const left=-44,top=-21
 box(-46,-19,92,47,'#03050bc4');box(-41,-23,82,48,'#070612')
 box(-44,-21,88,42,'#0f0a10');box(-45,-16,90,32,'#130d12')
 box(-42,-20,84,40,'#793321');box(-43,-16,86,32,'#ac521b')
 box(-40,-19,80,35,'#e58a1a');box(-42,-16,84,28,'#e48a17')
 box(-40,-19,80,2,'#ffcc54');box(-41,15,81,3,'#9d3c17')
 box(-44,-12,2,24,'#38232a');box(42,-13,2,26,'#51322a')
 box(-40,-14,14,26,'#bc5916');box(-39,-13,12,24,'#e78219')
 box(23,-14,17,28,'#aa4a0f');box(24,-13,16,25,'#ffac26')
 box(25,-12,14,2,'#ffce51');box(25,10,13,2,'#d87611')
 for(let s of [-1,1]){
  for(let i=-25;i<22;i+=4){
   box(i,s*17-1,2,2,'#1b1519');box(i+2,s*17,2,1,'#1b1519')
  }
  box(16,s*21-1,5,3,'#271a1d');box(16,s*21-2,4,2,'#ffac30')
 }
 box(-26,-15,49,30,'#29181a');box(-25,-14,47,28,'#0e101d')
 box(-24,-12,5,23,'#292234');box(14,-13,6,25,'#332c3d')
 box(17,-12,4,7,'#58505c');box(-24,-10,3,11,'#504351')
 box(-17,-13,2,26,'#847058');box(11,-12,2,24,'#8b7262')
 box(-17,-11,29,22,'#eb8517');box(-16,-11,27,18,'#ffb228')
 box(-16,-11,27,2,'#ffe276');box(-5,-15,2,4,'#e68615');box(-5,11,2,4,'#b66114')
 for(let j=0;j<55;j++)box(left+4+rand()*78,top+4+rand()*34,1+Math.floor(rand()*3),1,'#24091260')
 if(id%3!==1){
  for(let j=0;j<24;j++)box(14+rand()*5,-6+rand()*9,2,2,'#090710')
  for(let j=0;j<6;j++)box(16+j,-4-j,1,2,'#958b80')
 }
 if(id%4===1)for(let j=0;j<23;j++)box(28+rand()*10,-9+rand()*11,2,1+Math.floor(rand()*3),'#771211bd')
 box(-13,-5,21,11,'#3e2217')
 box(-12,-5,19,9,id%4?'#ffed9a':'#c28b48')
 words('TAXI',-2,2,'#170d12',7)
 if(id%4)glow(-3,0,23,'#ffac35',.19)
 const flash=(t*1.6+id*.23)%1<.43
 for(let s of [-1,1]){
  box(-43,s*13-3,3,6,flash?'#ff3615':'#a81e19')
  if(flash)glow(-44,s*13,21,'#ff2409',.65)
  box(40,s*13-3,3,6,id%3?'#d5bba1':'#fff7b8')
  if(id%3===0){
   glow(43,s*13,27,'#ffbd5c',.46)
   for(let k=0;k<42;k++)box(44+k,s*13-3-k*.24,1,6+k*.46,'rgba(255,195,89,'+(.18-k*.004)+')')
  }
 }
 ctx.restore()
}
function fumes(car,t){
 const {id,x,y,a}=car
 if(id%4!==1&&id%5!==0)return
 const ox=x+34*Math.cos(a),oy=-y+34*Math.sin(a)
 const rand=randomStream(411+id)
 for(let i=0;i<20;i++){
  const f=(t*.46+i/20)%1
  const size=3+Math.floor(f*13),s=Math.sin(f*7+t+id)
  const u=ox+f*f*28+s*6+(rand()-.5)*f*22,v=oy-f*62+rand()*5
  box(u-size/2,v,size,size*.75,'rgba(169,149,150,'+(.20*(1-f))+')')
  box(u-size/2,v,size,2,'rgba(246,176,129,'+(.18*(1-f))+')')
 }
}
// Two-pixel articulated sprites. The ground contact point is the collision center.
function person(x,y,t,z,dir=0,walking=true,front=false){
 ctx.save();ctx.translate(Math.round(x),Math.round(y))
 if(dir<0)ctx.scale(-1,1)
 box(-10,-3,20,6,'#04041083');box(-7,0,13,5,'#04021075')
 const gait=walking?Math.sin(t):0,walk=Math.round(gait*3)
 const skin=z?'#b0a388':'#d18b64',coat=z?['#584854','#58605f','#705449'][z%3]:'#293044'
 const rim=z?'#c26a46':'#ffbd65',dark='#0d0b16'
 for(const s of [-1,1]){
  const lx=s*4
  box(lx-3,-13,6,12+walk*s,dark);box(lx-2,-12,3,8+walk*s,'#393043')
  box(lx-3,-3+walk*s,7,4,dark);box(lx-2,-2+walk*s,4,1,'#71544d')
 }
 ctx.translate(z?2:0,Math.round(Math.abs(gait)*2)+(z?2:0))
 box(-7,-24,14,14,dark);box(-6,-23,12,10,coat);box(-5,-13,10,2,'#432934')
 for(const s of [-1,1]){
  let ay=z?-20+Math.round(3*Math.sin(t+s)):-16-walk*s
  box(s*8-3,-23,6,9,dark);box(s*8-2,-22,4,7,coat)
  box(s*9-2,ay-2,5,7,dark);box(s*9-1,ay-1,3,5,skin)
  box(s*8-2,-24,4,2,rim)
  if(z){
   box(s*10-2,ay+2,5,3,'#761929');box(s*10-1,ay+4,1,2,skin)
   box(s*10+1,ay+3,1,3,skin)
  }else if(s>0){
   box(11,ay,2,13,'#978b8a');box(12,ay+11,3,2,'#d68b66')
  }
 }
 if(!z&&!front){
  box(-6,-23,12,13,'#220e1b');box(-5,-22,10,11,'#871932');box(-4,-22,8,2,'#eb4934')
  box(-4,-17,8,5,'#561328');box(-4,-17,8,1,'#da4a39');box(1,-16,2,2,'#fb9039')
 }else{
  box(-2,-21,4,6,'#7d1e2b');box(-3,-16,3,4,'#390f1e')
 }
 if(z)ctx.translate(2,-1)
 box(-6,-32,12,10,dark);box(-5,-34,10,12,dark);box(-4,-35,7,1,rim)
 box(-6,-33,3,3,rim);box(-7,-31,2,4,rim);box(5,-31,1,4,'#eb7c31')
 box(-4,-33,7,2,z?'#695755':'#4c3033');box(-3,-32,6,2,'#281a28')
 if(z||front){
  box(-5,-30,10,6,skin);box(-3,-24,6,2,skin)
  box(-5,-29,10,3,'#2a1520');box(-2,-25,5,3,'#480c17')
  if(z){
   box(-4,-28,3,2,'#ff491f');box(2,-28,2,2,'#ffc682');box(2,-23,2,3,'#a6131e')
   glow(0,-27,10,'#fa2a12',.38)
  }
 }else{box(-4,-25,8,2,'#78372d');box(-5,-24,10,2,'#121421')}
 ctx.restore()
}
