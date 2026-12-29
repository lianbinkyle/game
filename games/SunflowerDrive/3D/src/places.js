import {T,group,mesh,mat,box,orb,cyl,tube,ring,bake,geometry,instances,PI,TAU,sin,cos,abs,V,clamp,lerp,plain,wind,clock,rng,road,slope,path,height,smooth,min,max,floor,hypot,pos} from './lib.js'
const dark=0x312541,wood=0x71381c,light=0xffe8b4,red=0xc23817,white=0xfff6d9,navy=0x163053
function house(g,x,s,tower,hue){
 let home=group(g,x,height(x,s)-1,-s)
 home.rotation.y=-.62
 let h=tower?11:4.78
 box(home,hue,0,h*.5,0,5,h,4)
 if(tower){
  box(home,light,0,h+.1,0,5.38,.42,4.41)
  cyl(home,0x922c1b,0,h+3,0,.09,3.87,6,4).rotation.y=.785
  box(home,wood,0,h+6.55,0,.14,1.72,.17)
  box(home,wood,0,h+6.62,0,1.25,.17,.16)
  for(let i of [-1,1])box(home,dark,i*.81,h-1.7,2.012,.71,1.58,.13)
 }else{
  for(let i of [-1,1]){
   box(home,0xb93e11,0,h+.62,1.16*i,5.76,.28,2.84).rotation.x=.54*i
   box(home,0x295169,1.39*i,h-1.4,2.012,.81,1.12,.13)
   box(home,0x295169,2.51*i,h-1.4,0,.11,1.12,.83)
  }
  box(home,hue,0,h+.29,0,4.99,1.1,2.18)
  box(home,wood,0,h-2.56,2.02,1.03,2.85,.18)
  box(home,hue,-1.55,h+1.2,-.58,.57,2.61,.65)
 }
}
function windmill(g,x,s){
 let hub=group(g,x,height(x,s),-s)
 hub.rotation.y=-.43
 cyl(hub,light,0,3.77,0,1.88,2.87,9.94,16)
 cyl(hub,0xaf3b25,0,10.1,0,.06,2.51,3.15,16)
 cyl(hub,wood,0,8.64,0,2.4,2.37,.34,16)
 for(let i=0;i<3;i++)
 box(hub,dark,0,1.21+2.4*i,2.67-.25*i,.86,1.6,.25)
 const blades=group(hub,0,7.39,2.96)
 for(let i=0;i<4;i++){
  let f=group(blades);f.rotation.z=i*PI/2
  box(f,wood,0,3.33,0,.18,6.67,.19)
  box(f,0xffedc4,.66,4.35,0,1.2,4.3,.12)
  for(let j=0;j<6;j++)box(f,wood,.65,2.19+j*.85,.08,1.33,.074,.1)
 }
 orb(blades,wood,0,0,0,.52,.52,.45)
 bake(blades);return blades
}
function barrier(scene,x,s,w){
 let root=group(scene,x,height(x,s)+.065,-s)
 root.rotation.y=-Math.atan(slope(s))
 for(let d of [-1,1]){
  let px=d*w*.376
  for(let k of [-1,1])box(root,wood,px,.46,k*.19,.174,1.04,.15).rotation.x=-k*.375
  cyl(root,navy,px,1.05,0,.128,.126,.092)
  orb(root,0xff870c,px,1.21,0,.137,.161,.134,1)
 }
 box(root,red,0,.77,0,w,.498,.23)
 for(let i=-2;i<=2;i++)for(let side of [-1,1])
  box(root,white,i*w*.187,.77,.118*side,w*.089,.565,.018).rotation.z=-.53
 bake(root);return {root,x,s,w,yaw:Math.atan(slope(s))}
}
function gate(scene,x,s,onFoot=false){
 let root=group(scene,x,height(x,s)+.09,-s),w=onFoot?2.33:5.19,h=onFoot?3.51:5.52
 let posts=group(root)
 root.rotation.y=onFoot?0:-Math.atan(slope(s))
 for(let sign of [-1,1]){
  let px=sign*w
  cyl(posts,wood,px,h/2-.3,0,.083,.156,h+.7)
  orb(posts,0xffc320,px,h+.12,0,.174,.174,.174,1)
  for(let i=0;i<3;i++)box(posts,white,px,.93+i*.54,0,.29,.212,.29)
  if(!onFoot)for(let row=0;row<4;row++)for(let k=0;k<6;k++)
   box(posts,(w+k*.28+.117)*sign,h-.28-row*.28,0,.285,.285,.081,(0)).material=mat((row+k)%2?white:navy)
 }
 for(let j=0;j<17;j++){
  let f=j/16,px=lerp(-w,w,f),y=h-.045-4*f*(1-f)*.42
  if(j<16){
   let f1=(j+1)/16
   tube(posts,wood,V(px,y,0),V(lerp(-w,w,f1),h-.045-4*f1*(1-f1)*.42,0),.021)
  }
  if(j>0&&j<16)cyl(posts,[0xffbe18,0xd94114,0xfff7d4,0x278b92][j%4],px,y-.159,0,w*.057,.006,onFoot?.28:.44,3).rotation.y=PI/2
 }
 bake(posts)
 return {root,x,s}
}
export function medal(scene,walk){
 let g=group(scene)
 ring(g,0xffbd13,0,0,0,.473,.066)
 ring(g,0xffea8f,0,0,0,.411,.026)
 cyl(g,walk?0x793738:0x8a4219,0,0,0,.412,.412,.077,28).rotation.x=PI/2
 for(let q of [-1,1]){
  if(walk){
   for(let i=-2;i<=2;i++){
    let a=i*.672;orb(g,0xffb712,.122*sin(a),.014+.116*cos(a),q*.063,.07,i===0?.227:.16,.026,1).rotation.z=-a
   }
   box(g,0xffd257,0,-.131,.06*q,.032,.24,.036)
  }else{
   for(let i=0;i<12;i++){
    let a=i*TAU/12;orb(g,0xffdb0e,.233*cos(a),.233*sin(a),q*.078,.125,.062,.033,1).rotation.z=a
   }
   orb(g,0x51241a,0,0,.067*q,.157,.157,.083)
  }
 }
 bake(g);return g
}
export function places(scene){
 const rnd=rng(3131),mills=[],blocks=[],gates=[],coins=[],solid=[],distant=[],property=[]
 // Irregular, solid mountain ridges extend around the entire valley.
 for(let side of [-1,1])for(let layer=0;layer<2;layer++){
  let vs=[],rgb=[],idx=[]
  for(let s=-480;s<=1770;s+=18){
   let peak=(23+10*layer+12*rnd()+12*sin(.038*s+side+layer))
   for(let r=0;r<4;r++){
    let c=new T.Color([0x596b76,0x655e89,0x6071ad,0xa09cbd][r]).multiplyScalar(.7+rnd()*.38)
    rgb.push(c.r,c.g,c.b)
    vs.push(15+(121+r*17+layer*37+15*rnd())*side,-6+(peak+4*rnd())*r/3,-s+13*rnd())
    let a=vs.length/3-1
    if(s> -480&&r)idx.push(a-5,a-4,a,a-5,a,a-1)
   }
  }
  mesh(scene,geometry(vs,rgb,idx),new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,fog:false})).castShadow=false
 }
 for(let s of [-180,1380])for(let i=-9;i<=9;i++){
  let h=22+rnd()*31
  cyl(scene,0x696b97,i*24,h/2-9,-s,.16,30,h,7).castShadow=false
 }
 const poplar=group()
 cyl(poplar,wood,0,1,0,.08,.2,2)
 orb(poplar,0x254829,0,3.61,0,.71,3.19,.74,1)
 orb(poplar,0x44601c,.142,4.13,-.1,.56,2.76,.62,1)
 const pg=bake(poplar).geometry
 for(let n=0;n<10;n++){
  let s=62+125*n,x=road(s)+28
  let g=group(scene);property.push({g,s})
  mills.push(windmill(g,x-8,s-16));solid.push({x:x-8,s:s-16,r:2.95})
  let neighborhood=group(g)
  for(let j=0;j<8;j++){
   let x1=x+(j%4)*7,y1=s+floor(j/4)*9+2*sin(j)
   house(neighborhood,x1,y1,j===5,j%2?0xffe2a1:0xffce86)
   solid.push({x:x1,s:y1,r:3.34})
  }
  bake(neighborhood)
  for(let j=0;j<52;j++){
   let s1=s+rnd()*125-62,x1=road(s1)+(rnd()<.8?10+rnd()*55:-8-rnd()*3.1)
   let scale=.64+rnd()*.97
   if(abs(s1-40*Math.round(s1/40))<3.8||s1<22&&x1<road(s1))continue
   distant.push([x1,height(x1,s1),-s1,scale,rnd()*TAU])
   solid.push({x:x1,s:s1,r:.23})
  }
  for(let a=0;a<3;a++){
   let g=group(scene),s0=40*(n*3+a),pX=road(s0)-7.7
   let board=group(g,pX,height(pX,s0),-s0)
   cyl(board,wood,0,1.14,0,.081,.106,2.42)
   box(board,0x18544c,0,1.93,0,1.69,.59,.149)
   for(let i of [-1,1]){
    box(board,light,-.408,1.93+.073*i,.088,.282,.075,.04).rotation.z=.63*i
    box(board,light,.003,1.94,0,.039,.4,.226)
   }
   box(board,light,-.27,1.93,.09,.488,.073,.037)
   for(let j=0;j<3;j++)cyl(board,0xffb424,.413,1.87+.076*j,.109,.002,.207-j*.027,.24,5)
   const offset=6.23
   for(let j=0;j<6;j++){
    let s1=s0+6+j*3.3,x1=road(s1)+offset,y1=height(x1,s1)
    box(g,wood,x1,y1+.5,-s1,.18,1.12,.18)
    if(j<5)for(let h of [.43,.912]){
     let x2=road(s1+3.3)+offset;tube(g,0xbc7332,V(x1,y1+h,-s1),pos(x2,s1+3.3,h),.079,.079,5)
    }
   }
   bake(g);property.push({g,s:s0})
  }
 }
 instances(scene,pg,wind(.006,8),distant,true)
 for(let n=0;n<4;n++){
  const s=(n+1)*300
  gates.push(gate(scene,road(s),s))
  for(let [j,d] of [37,89,144,201,258].entries()){
   let at=n*300+d,lane=[-2.45,0,2.41,-1.44,1.82][(j+n)%5]
   blocks.push(barrier(scene,road(at)+lane,at,2.66))
   if(n>1&&j%2===1)blocks.push(barrier(scene,road(at)+lane*.43-2.1*Math.sign(lane||1),at+20,2.19))
   let s1=at-8,x=road(s1)+(lane<0?1.65:-1.76)
   coins.push({x,s:s1,root:medal(scene,false)})
  }
 }
 const walkGates=Array.from({length:4},()=>gate(scene,0,0,true))
 const leaves=Array.from({length:16},()=>medal(scene,true))
 return {solid,mills,blocks,gates,coins,walkGates,leaves,update(x,s,t){
  for(let el of property)el.g.visible=abs(el.s-s)<267
  for(let a of mills)a.rotation.z=t*.35+.49
  for(let b of blocks)b.root.visible=abs(b.s-s)<200
 }}
}