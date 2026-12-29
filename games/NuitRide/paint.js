import * as T from 'three'
let seed=16464
export function r(a=0,b=1){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return a+(b-a)*seed/4294967296}
export const pick=a=>a[Math.floor(r(0,a.length))], pi=Math.PI, tau=2*pi
const {sin,cos,floor}=Math
export function paint(w,h,fn,repeat=true){
 const c=document.createElement('canvas');c.width=w;c.height=h
 const g=c.getContext('2d');g.lineCap='round';g.lineJoin='round'
 fn(g,w,h)
 const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace
 if(repeat)t.wrapS=t.wrapT=T.RepeatWrapping
 t.anisotropy=4
 return t
}
function fill(g,c,x,y,w,h){g.fillStyle=c;g.fillRect(x,y,w,h)}
function oval(g,c,x,y,w,h,a=0){
 g.fillStyle=c;g.beginPath();g.ellipse(x,y,w,h,a,0,tau);g.fill()
}
function stroke(g,c,l,x,y,u,v){g.lineWidth=l;g.strokeStyle=c;g.beginPath();g.moveTo(x,y);g.lineTo(u,v);g.stroke()}
function wash(g,x,y,r,colors){
 const grad=g.createRadialGradient(x,y,0,x,y,r)
 colors.forEach((c,i)=>grad.addColorStop(i/(colors.length-1),c));fill(g,grad,x-r,y-r,r*2,r*2)
}
function grain(g,n,w,h){
 for(let i=0;i<n;i++){
 const x=r(0,w),y=r(0,h),a=r(-1.5,1.5),d=r(2,20)
 stroke(g,pick(['#feffdd18','#04123f23','#121d600f','#94dfff26']),r(.4,2.5),x,y,x+cos(a)*d,y+sin(a)*d)
 }
}
export function skyMap(){
 return paint(6144,1536,(g,w,h)=>{
 const k=w/tau,Y=1190
 const grad=g.createLinearGradient(0,200,0,1310)
 ;['#061032','#071952','#0e3375','#215fa7','#5faabd','#edb272'].forEach((c,i)=>grad.addColorStop([0,.45,.68,.84,.93,1][i],c))
 fill(g,grad,0,0,w,h)
 // The paint follows a flowing ribbon, curled around several independent vortices.
 const vort=[[-.253,.286,.236,6.4],[.176,.135,.132,-5.8],[.73,.46,.27,5],[-.84,.33,.24,-6]]
 for(let i=0;i<24;i++){let x=r(-3,3);if(Math.abs(x)>1||i<6)vort.push([x,r(Math.abs(x)<1?.8:.06,1.1),r(.15,.39),r(4,7)*pick([-1,1])])}
 function warp(x,y){
 y+=.043*sin(x*9+y*5)+.021*sin(x*17-y*7)+.06*cos(x*4-y*3)
 for(const [cx,cy,rad,power] of vort){
 let u=x-cx,v=y-cy,d=(u*u+v*v)/(rad*rad)
 if(d>1)continue
 let a=(1-Math.sqrt(d))**1.75*power*1.65
 x=cx+u*cos(a)-v*sin(a);y=cy+u*sin(a)+v*cos(a)
 }
 return [w*.5+x*k,Y-y*k]
 }
 const palette=['#031344','#09205a','#0b2977','#123e95','#145aba','#2278ca','#3f98d5','#6ab5e1','#96d3e2','#d3e5be']
 for(let layer=0;layer<3;layer++){
 for(let i=0;i<[25000,48000,33000][layer];i++){
 const x=r(-3.26,3.26),y=r(-.16,1.32)
 let c=2.75+1.4*cos(y*46+sin(x*6))+1.1*sin(x*10+y*29)+r(-1.8,1.8)
 c+=Math.max(0,1-Math.abs(y-.31)*26)*3+Math.max(0,1-Math.abs(y-.15)*19)*3
 if(y>.5)c-=.6
 if(y<.11)c+=1.5
 const len=r(.012,.062),th=[r(7,17),r(2,7),r(.6,2.3)][layer],skew=r(-.004,.004)
 g.globalAlpha=r(.35,.86);g.strokeStyle=palette[Math.max(0,Math.min(9,floor(c)))]
 g.lineWidth=th;g.beginPath()
 for(let j=0;j<=4;j++){let [u,v]=warp(x+j*len/4,y+skew*j/4);g.lineTo(u,v)}
 g.stroke()
 }
 }
 g.globalAlpha=1
 for(let i=0;i<2500;i++){let x=r(0,w),y=r(0,Y);oval(g,pick(['#ffdc69','#cafffe','#fff8cd']),x,y,r(.4,1.95),r(.6,2))}
 function star(a,b,R,moon=false){
 let x=w*.5+a*k,y=Y-b*k
 wash(g,x,y,R*2.2,['#ffff96cc','#ffbf3588','#fff68b22','#ffff6400'])
 for(let i=0;i<R*16;i++){
 let f=r(.24,1.65),d=f*R,t=r(0,tau),z=t+r(.03,.48)
 g.strokeStyle=f>1.06?pick(['#fffb8c66','#d9ffba66','#73cce998','#70c8ff85']):f>.7?pick(['#fdcb4cab','#ffe06fcc','#ffffb197']):pick(['#ffb221','#ffd22a','#fff66b','#ffffb7'])
 g.lineWidth=r(.7,R*.092);g.beginPath();g.arc(x,y,d,t,z);g.stroke()
 }
 if(moon){
 let rr=.86*R
 oval(g,'#ffdd42',x,y,rr,rr)
 for(let j=0;j<390;j++){
 let d=r(.15,1)*rr;g.strokeStyle=pick(['#fff482','#fff895','#ffb825','#fffbc1']);g.lineWidth=r(.5,3);g.beginPath();g.arc(x,y,d,r(0,tau),r(0,tau));g.stroke()
 }
 oval(g,'#1a5092',x-rr*.38,y-rr*.3,rr*.81,rr*.81)
 for(let i=0;i<140;i++){let d=r(.15,.8)*rr;g.lineWidth=r(1,4);g.strokeStyle=pick(['#2872b9','#11438a','#58a7c2','#1a5194']);g.beginPath();g.arc(x-rr*.38,y-rr*.30,d,r(0,tau),r(0,tau));g.stroke()}
 }else{
 oval(g,'#fff890',x,y,R*.53,R*.53)
 oval(g,'#ffffda',x,y,R*.32,R*.32)
 if(R>12){
 g.fillStyle='#fff9b6';g.beginPath()
 for(let j=0;j<8;j++){const rad=j%2?R*.23:R*1.18;g.lineTo(x+cos(j*pi/4)*rad,y+sin(j*pi/4)*rad)}
 g.fill()
 }
 }
 }
 for(let i=0;i<112;i++){let x=r(-3.1,3.1),y=r(.03,1.18);if(Math.abs(x)>.87||y>.57)star(x,y,r(5,32))}
 ;[[-.5,.337,37],[-.35,.143,14],[-.097,.397,28],[-.172,.244,10],[.087,.217,17],[.347,.396,33],[.34,.181,23],[.59,.28,12],[-.7,.49,13],[-.03,.132,9],[.124,.49,12],[.695,.445,31],[-.4,.485,11],[.02,.314,7]].forEach(s=>star(...s))
 star(.19,.339,63,true)
 // Fade the rear join.
 for(let i=0;i<85;i++){g.globalAlpha=1-i/85;g.drawImage(g.canvas,w-1-i,0,1,h,i,0,1,h)}
 g.globalAlpha=1
 },false)
}
export function sky(){
 const m=new T.ShaderMaterial({uniforms:{art:{value:skyMap()}},side:T.BackSide,depthWrite:false,
 vertexShader:`varying vec3 dir;void main(){dir=position;vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position=p.xyww;}`,
 fragmentShader:`uniform sampler2D art;varying vec3 dir;void main(){vec3 n=normalize(dir);float x=atan(n.x,-n.z)*.15915494+.5;float y=asin(n.y)*.63661977+.22526;gl_FragColor=texture2D(art,vec2(x,clamp(y,.01,.999)));
 #include <colorspace_fragment>
 }`})
 const obj=new T.Mesh(new T.SphereGeometry(10,48,24),m);obj.frustumCulled=false;obj.renderOrder=-99;return obj
}
export function stones(roof=false){
 return paint(1024,1024,(g,w,h)=>{
 fill(g,roof?'#101938':'#16213b',0,0,w,h)
 let rows=roof?18:24,cols=roof?14:15,H=h/rows,W=w/cols
 for(let j=0;j<rows;j++){
 let prev=(j%2)*W/2
 for(let i=0;i<cols;i++){
 let next=((j%2)*.5+i+1)*W+(i==cols-1?0:r(-12,12)),shift=r(-3,3),W1=next-prev-3,h1=H-r(1,4)
 const color=pick(roof?['#283566','#333d70','#243565','#395384','#284378','#25325d']:['#617899','#52678a','#435782','#7386a6','#576995','#526c95','#485a80','#808aa2','#494e74','#536d8b'])
 const tile=(x,y)=>{
 g.save();g.translate(x+1.5,y+1);g.rotate(shift*.022)
 g.beginPath();g.roundRect(0,0,W1,h1,roof?[3,3,15,15]:[9,12,8,12]);g.fillStyle=color;g.fill();g.clip()
 stroke(g,'#040e3390',8,1,h1-1,W1-2,h1-1)
 stroke(g,roof?'#77acda':'#b0cae0aa',r(2,6),4,2,W1-12,3)
 stroke(g,'#b4c9ed83',2,2,3,3,h1*.64)
 for(let k=0;k<24;k++){
 let a=r(0,W1),b=r(0,h1)
 stroke(g,pick(['#89c4f44a','#0b153448','#0f23433b','#d1eff734']),r(.6,4),a,b,a+r(4,34),b+r(-8,4))
 }
 g.restore()
 }
 tile(prev,j*H);if(next>=w)tile(prev-w,j*H);prev=next
 }
 }
 grain(g,21000,w,h)
 })
}
export function plaster(){
 return paint(512,512,(g,w,h)=>{
 fill(g,'#aabede',0,0,w,h)
 for(let i=0;i<5300;i++){
 let a=r(0,w),b=r(0,h),d=r(4,60),f=Math.sin(a*.024+b*.018)
 stroke(g,pick(['#35539730','#03245a1d','#ffedc830','#689aca48','#e7f5ff50']),r(1,10),a,b,a+d*.55,b+d*f)
 }
 grain(g,9000,w,h)
 })
}
export function lightMap(){
 return paint(128,128,(g)=>wash(g,64,64,64,['#ffffffff','#ffffff82','#ffffff31','#ffffff0e','#ffffff00']),false)
}
export function glass(){
 return paint(128,192,(g,w,h)=>{
 fill(g,'#fa8022',0,0,w,h);wash(g,67,88,130,['#ffffbd','#ffdf54','#fa903b55','#ff922700'])
 for(let i=0;i<310;i++){const x=r(0,w),y=r(0,h);stroke(g,pick(['#fffed65d','#ffb52c69','#ffe5b078']),r(1,6),x,y,x+r(-5,5),y+r(4,36))}
 })
}
export function orbArt(){
 return paint(256,256,(g)=>{
 wash(g,128,128,128,['#fffbb3','#ffcb4dbb','#ffa52959','#ffc64321','#ffae1600'])
 wash(g,128,128,46,['#ffffff','#ffffd5','#fff364','#ffbc29','#ffdc5699'])
 g.strokeStyle='#fff7b8';g.lineWidth=3;g.beginPath();g.arc(128,128,43,0,tau);g.stroke()
 oval(g,'#fffffa',128,128,24,24)
 g.fillStyle='#fffef3';g.beginPath()
 for(let i=0;i<8;i++){let d=i%2?12:i%4?79:62;g.lineTo(128+cos(pi*i/4)*d,128+sin(pi*i/4)*d)}g.fill()
 for(let i=0;i<18;i++){let d=r(53,93),a=r(0,tau);oval(g,'#ffffa4',128+cos(a)*d,128+sin(a)*d,1.7,2.2)}
 },false)
}
