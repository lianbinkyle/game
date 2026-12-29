import * as T from 'three'
export const {sin,cos,abs,hypot,sqrt,round,PI,min,max,floor,exp,atan2}=Math
export const clamp=(x,l=0,h=1)=>min(h,max(l,x)),mix=(x,y,t)=>x+(y-x)*t,smooth=(a,b,x)=>{x=clamp((x-a)/(b-a));return x*x*(3-2*x)}
let seed=3876
export function rnd(){seed=Math.imul(seed,1664525)+1013904223|0;return (seed>>>0)/4294967296}
const vals=Float32Array.from({length:65536},()=>rnd()*2-1)
export function noise(x,z){
 let i=floor(x),j=floor(z),a=(i+j*257)&65535
 x-=i;z-=j;x*=x*(3-2*x);z*=z*(3-2*z)
 return mix(mix(vals[a],vals[a+1&65535],x),mix(vals[a+257&65535],vals[a+258&65535],x),z)
}
export const goals=[
 [12,126,'风蚀哨站','校准气象仪','从营地沿双辙下坡，在风向袋旁停车。','低空风速 7.4 m/s。沿河岸向西，白色标杆之间水最浅。'],
 [-87,20,'白石浅滩','采集水样','从西侧标杆之间横渡河道，停在北岸。','水样封存。冲沟以西的高台露出一道砂岩断层。'],
 [-206,-128,'裂谷之眼','扫描断层','往西北爬上断层。岩阶前切低速挡，松软地面降低胎压。','断层测绘完成。东面峡口传来了失联探头的短波信号。'],
 [43,-142,'回声峡口','回收探头','沿崖边转向东，绕过双塔，在峡口回收探头。','黑匣子完好。沿东北山脊上行，去峰顶发回数据。'],
 [204,-244,'日照峰','架设中继台','从东侧发卡弯上山。用绞盘辅助攀爬最后一段。','中继信号已接通，全部科考数据已回传。'],
 [177,129,'盐花盆地','采集盐晶','支线 · 探索河流南侧的干湖床。','干湖床的蒸发岩中留有古河道的印记。'],
 [-226,178,'渡鸦岩台','记录岩画','支线 · 在营地西侧寻找石台。','岩面上的同心圆指向北方的古水源。'],
 [237,-40,'遗落营地','抄录手记','支线 · 寻找东岸的旧勘探营。','末页记录了通往日照峰的之字形山道。']]
export const start=[0,218], ford=-87
export const river=x=>60+sin(x*.028)*12+sin(x*.061)*4
export const paths=[
 [[-4,260,20],[0,218,22],[0,201,21],[-6,182,18],[0,156,13],[12,126,8],[-7,103,5],[-44,91,4],[-74,76,2],[-87,62,1],[-87,38,1],[-87,20,3],[-116,-3,7],[-149,-16,12],[-176,-31,15],[-160,-66,22],[-186,-88,27],[-206,-128,37],[-190,-169,39],[-167,-183,36],[-124,-155,25],[-107,-121,18],[-72,-106,13],[-22,-120,12],[13,-148,15],[43,-142,16],[75,-111,21],[105,-101,24],[142,-110,28],[160,-138,33],[134,-161,40],[144,-182,45],[201,-177,51],[236,-191,59],[236,-218,65],[204,-244,73]],
 [[-2,200,21],[-53,177,19],[-84,149,15],[-137,154,18],[-196,197,26],[-226,178,31],[-232,139,23],[-206,89,8],[-201,44,2],[-174,13,7],[-176,-31,15]],
 [[12,126,8],[67,150,11],[105,169,10],[146,145,6],[177,129,4],[186,90,2],[181,22,4],[211,-12,9],[237,-40,14],[209,-75,17],[142,-110,28]],
 [[-87,20,3],[-59,-15,5],[-14,-40,7],[25,-34,7],[83,-12,6],[125,-22,10],[170,-9,8],[181,22,4]],
 [[-14,-40,7],[-16,-82,11],[-22,-120,12]]
]
export const N=864,S=N+1,unit=.75,limit=324
export const H=new Float32Array(S*S),D=new Float32Array(S*S).fill(99),M=new Float32Array(S*S),roadY=new Float32Array(S*S),ruts=new Float32Array(S*S)
export let lines=[]
const shelves=[[-194,-102,-.47,-.88,2.32],[137,-155,-.66,-.75,2.2],[220,-181,.9,-.43,2.62],[225,-230,-.76,-.65,2.7]]
export function generate(){
 for(let path of paths){
  let curve=new T.CatmullRomCurve3(path.map(([x,z,y])=>new T.Vector3(x,y,z)))
  let points=curve.getPoints(ceilLen(curve))
  lines.push(points.filter((_,i)=>i%8==0))
  for(let p of points){
   let u=p.x/unit+N/2,v=p.z/unit+N/2
   for(let j=round(v)-21;j<=round(v)+21;j++)for(let i=round(u)-21;i<=round(u)+21;i++){
    let k=j*S+i,d=((i-u)**2+(j-v)**2)*unit**2
    if(d<D[k]*D[k]){D[k]=sqrt(d);roadY[k]=p.y}
   }
  }
 }
 for(let j=0;j<S;j++)for(let i=0;i<S;i++){
  let x=(i-N/2)*unit,z=(j-N/2)*unit,k=i+j*S,d=D[k]
  let a=noise(x*.015,z*.015),b=noise(x*.046,z*.046),c=noise(x*.125,z*.125),f=noise(x*.39,z*.39)
  let hill=(xx,zz,r,h)=>h*exp(-((x-xx)**2+(z-zz)**2)/(r*r))
  let h=10+a*6+b*2.3+abs(noise(x*.024+5,z*.024))*4+hill(0,222,72,11)+hill(-213,178,70,16)-hill(176,130,65,9)+hill(-204,-147,80,27)+hill(200,-250,101,60)+hill(-55,-268,80,42)+hill(120,-130,71,12)
  let wall=max(abs(x),abs(z))
  h+=smooth(263,321,wall+a*12)*(52+13*b+17*a)
  h+=.65*c+.24*f+smooth(10,38,h)*(.5*sin(h*1.45)+.22*sin(h*4))
  let t=smooth(2.4,15,d+b*1.1)
  let rough=.11*c+.068*f+.22*b+.025*noise(x*.63,z*.63)
  let ledge=smooth(12,27,roadY[k])*smooth(152,110,z)
  rough+=ledge*(.135*sin(x*.91+z*1.45)+.22*c+.136*f+.10*sin(z*.64-x*.4))
  // Short climbs over sandstone shelves, with a gentler line on the outside.
  for(let [cx,cz,fx,fz,rise] of shelves){
   let rx=x-cx,rz=z-cz
   if(abs(rx)>17||abs(rz)>17)continue
   let s=rx*fx+rz*fz,side=rx*fz-rz*fx
   rough+=rise*(smooth(-3,3,s+.35*c)-smooth(-14,14,s))*smooth(8,1,abs(side))*(1+.042*side)
  }
  h=mix(roadY[k]+rough,h,t)
  let channel=z-river(x),water=abs(channel+.85*c+1.5*b),cross=min(abs(x+87),abs(x-183),abs(x+201))
  let bank=smooth(7,39,water)
  let bed=-.52-.95*smooth(4,20,cross)+.12*c+.09*f+.12*b+.02*channel
  h=mix(bed,mix(.9+.3*b+.1*f,max(.6,h),bank),smooth(4,11,water))
  let wet=max((1-smooth(7,17,water))*smooth(1,4,water),smooth(.45,.85,a*.6+b*.67+c*.2)*smooth(22,5,h),hill(-38,91,14,.94),hill(31,-142,13,.8))
  M[k]=clamp(wet)
  let rut=1-smooth(.06,.55,abs(d-.89))
  ruts[k]=rut;H[k]=h-rut*(.051+.1*wet)
 }
 // Local flattening at the field stations.
 for(let [x,z] of [start,...goals]){
  let base=height(x,z)
  for(let j=round(z/unit)+N/2-9;j<=round(z/unit)+N/2+9;j++)for(let i=round(x/unit)+N/2-9;i<=round(x/unit)+N/2+9;i++){
   let k=i+j*S; H[k]=mix(H[k],base,.89*smooth(6,1,hypot((i-N/2)*unit-x,(j-N/2)*unit-z)))
  }
 }
}
function ceilLen(curve){return Math.ceil(curve.getLength()*3)}
export function at(A,x,z){
 let u=clamp(x/unit+N/2,0,N-.001),v=clamp(z/unit+N/2,0,N-.001),i=floor(u),j=floor(v),k=i+j*S
 u-=i;v-=j
 return mix(mix(A[k],A[k+1],u),mix(A[k+S],A[k+S+1],u),v)
}
export const height=(x,z)=>at(H,x,z)
