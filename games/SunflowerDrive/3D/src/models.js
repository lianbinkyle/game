import {T,group,mesh,mat,box,orb,cyl,tube,ring,bake,contact,geometry,PI,TAU,sin,cos,abs,V,max,clamp,lerp,plain} from './lib.js'

// Cross sections define a continuous curved shell, including the window band.
function shell(parent,color,sections,roundness=.52){
 const verts=[],idx=[],steps=48,pow=v=>Math.sign(v)*abs(v)**roundness
 for(let [i,[y,w,l,z=0]] of sections.entries()){
  for(let j=0;j<steps;j++){
   let a=j*TAU/steps;verts.push(w*pow(cos(a)),y,z+l*pow(sin(a)))
   if(i){let v=(i-1)*steps+j,u=(i-1)*steps+(j+1)%steps;idx.push(v,v+steps,u,u,v+steps,u+steps)}
  }
 }
 let last=verts.length/3-steps
 for(let j=1;j<steps-1;j++)idx.push(0,j,j+1,last,last+j+1,last+j)
 return mesh(parent,geometry(verts,null,idx),color)
}
function flowerBadge(o,x,y,z,r){
 for(let j=0;j<10;j++){let a=j*TAU/10;orb(o,0xffd322,x+r*cos(a)*.69,y+r*sin(a)*.69,z,.44*r,.22*r,.11*r,0).rotation.z=a}
 orb(o,0x663114,x,y,z+.015,r*.5,r*.5,.02,1)
}
const lacquer=new T.MeshPhongMaterial({vertexColors:true,shininess:32,specular:0x434040})
const tire=0x191926,cream=0xfff2cd,brass=0xffbb3d,chrome=0xbcd2de,steel=0x35475d,leather=0x803211
export function carModel(scene){
 const root=group(scene),tilt=group(root),body=group(tilt,0,0,0),rims=[]
 const paint=0xf39a12,burnt=0xc2610c,brown=0x7a3909
 contact(root,2.86,5.52)
 box(body,tire,0,.4,0,1.61,.26,3.52,.11)
 shell(body,paint,[[.39,.78,1.72],[.49,.9,1.9],[.73,.95,1.98],[.98,.96,1.94],[1.11,.89,1.75],[1.18,.84,1.45],[1.23,.82,1.28]],.47)
 shell(body,burnt,[[.48,.9,1.88],[.55,.947,1.935],[.61,.95,1.944]],.47)
 shell(body,brass,[[.998,.958,1.937],[1.029,.951,1.913]],.46)
 // Dark rubber seal, sculpted rear glass and a domed roof.
 shell(body,steel,[[1.16,.88,1.41,.12],[1.25,.868,1.36,.13]],.44)
 const glass=new T.MeshPhongMaterial({color:0x254b67,emissive:0x10283c,specular:0x96c9e3,shininess:14})
 glass.onBeforeCompile=sh=>{sh.fragmentShader=sh.fragmentShader.replace('#include <opaque_fragment>',`
  vec3 skyReflect=reflect(-normalize(vViewPosition),normal);
  outgoingLight+=vec3(0.07,0.19,0.23)*smoothstep(-.2,.8,skyReflect.y)+vec3(0.066,0.09,0.105)*(1.-smoothstep(.0,.12,abs(skyReflect.x-.35)));
  #include <opaque_fragment>`)}
 shell(tilt,glass,[[1.22,.87,1.36,.13],[1.53,.81,1.15,.13],[1.72,.765,1.022,.13]],.4)
 shell(body,paint,[[1.684,.78,1.04,.13],[1.718,.82,1.09,.13],[1.78,.793,1.036,.13],[1.84,.69,.91,.13],[1.877,.38,.61,.13]],.48)
 shell(body,brass,[[1.696,.806,1.067,.13],[1.72,.827,1.095,.13]],.48)
 for(let sign of [-1,1]){
  tube(body,paint,V(.74*sign,1.18,1.335),V(.665*sign,1.726,1.039),.146,.105)
  tube(body,paint,V(.747*sign,1.18,-1.06),V(.66*sign,1.75,-.79),.094,.085)
  tube(body,paint,V(.87*sign,1.19,.12),V(.762*sign,1.74,.16),.062)
  box(body,chrome,sign*.933,.994,-.012,.048,.041,2.38,.018)
  box(body,steel,sign*.968,.97,.31,.055,.066,.23,.024)
  box(body,chrome,sign*.991,.985,.32,.035,.039,.19,.017)
  box(body,steel,sign*.947,.41,0,.22,.09,1.65,.033)
  tube(body,steel,V(.81*sign,1.21,-.75),V(1.113*sign,1.37,-.66),.027)
  orb(body,paint,1.108*sign,1.396,-.67,.151,.116,.084)
  orb(body,chrome,1.113*sign,1.396,-.616,.132,.094,.033)
  for(let end of [-1,1]){
   const z=end*1.206
   // Rolled wheel arches leave clearance around each spinning wheel.
   for(let j=0;j<13;j++){
    const a=PI*j/13,b=PI*(j+1)/13
    tube(body,paint,V(sign*.934,.448+.475*sin(a),z+.511*cos(a)),V(sign*.934,.448+.475*sin(b),z+.511*cos(b)),.094,.094,8)
   }
   const pivot=group(root,sign*.944,.435,z),hub=group(pivot)
   ring(hub,tire,0,0,0,.323,.113).rotation.y=PI/2
   cyl(hub,tire,0,0,0,.335,.335,.209,24).rotation.z=PI/2
   ring(hub,cream,sign*.115,0,0,.276,.036).rotation.y=PI/2
   cyl(hub,steel,sign*.123,0,0,.232,.232,.046,24).rotation.z=PI/2
   orb(hub,chrome,sign*.151,0,0,.06,.184,.184,16)
   for(let a=0;a<5;a++)orb(hub,steel,sign*.203,.099*cos(a*TAU/5),.099*sin(a*TAU/5),.013,.02,.02,0)
   bake(hub,lacquer);rims.push({pivot,hub,front:end===-1})
   tube(body,steel,V(sign*.62,.51,end*1.84),V(sign*.62,.51,end*2.044),.071)
   box(body,steel,.64*sign,.547,end*2.066,.112,.26,.099,.038)
   box(body,chrome,.64*sign,.57,end*2.104,.069,.201,.076,.029)
  }
  orb(body,paint,.716*sign,.85,1.733,.264,.326,.245,16)
  orb(body,steel,.735*sign,.85,1.919,.178,.178,.076,16)
  orb(body,chrome,.735*sign,.85,1.95,.166,.166,.058,16)
  orb(body,0xda2310,.735*sign,.85,1.981,.136,.136,.058,16)
  orb(body,0xff8050,.705*sign,.89,2.033,.052,.032,.014,1)
  orb(body,chrome,.664*sign,.873,-1.878,.213,.213,.139,16)
  orb(body,0xfff4bc,.664*sign,.873,-1.957,.175,.177,.117,16)
  box(body,brass,.835*sign,.715,-1.949,.105,.061,.074,.026)
  cyl(body,steel,.56*sign,.333,1.859,.059,.059,.36).rotation.x=PI/2
 }
 for(let end of [-1,1])box(body,chrome,0,.536,end*2.005,1.941,.125,.139,.057)
 for(let j=-3;j<=3;j++)box(body,steel,0,.801+j*.047,-1.994,.752,.031,.032,.01)
 for(let i=-2;i<=2;i++)for(let s of [-1,1])box(body,brown,s*(.222+i*.068),1.093,1.787,.037,.14,.028,.01).rotation.x=-.88
 box(body,cream,0,.774,1.992,.636,.269,.053,.026)
 box(body,0x132746,0,.774,2.02,.593,.224,.046,.015)
 flowerBadge(body,0,.78,2.058,.09)
 for(let s of [-1,1])for(let y of [.756,.808])box(body,cream,s*.19,y,2.051,.112,.018,.014)
 // Roof rack with leather trunk, buckles, handle and brass corner guards.
 for(let j=-1;j<=1;j++)box(body,chrome,0,1.89,.14+j*.44,1.39,.047,.056,.017)
 for(let s of [-1,1])box(body,steel,s*.55,1.862,.14,.055,.097,1.06,.024)
 box(body,leather,0,2.071,.135,1.23,.324,.82,.081)
 box(body,0xa5501e,0,2.162,.135,1.244,.148,.831,.049)
 for(let s of [-1,1]){
  box(body,0x4b2920,.402*s,2.077,.135,.084,.352,.862,.024)
  box(body,brass,.402*s,2.077,.579,.09,.094,.019,.01)
  box(body,0x592313,.402*s,2.077,.59,.054,.055,.011)
  for(let j of [-1,1])box(body,brass,s*.564,2.165,.135+.36*j,.105,.105,.105,.035)
 }
 box(body,0x482227,0,2.068,.579,.285,.052,.054,.017)
 bake(body,lacquer)
 const bulbs=new T.MeshBasicMaterial({color:0xff2e19})
 for(let s of [-1,1])orb(tilt,bulbs,s*.735,.846,2.038,.084,.085,.014,12)
 return {root,animate(dt,speed,steer,brake){
  for(let wheel of rims){wheel.hub.rotation.x-=speed*dt/.435;if(wheel.front)wheel.pivot.rotation.y=-steer*.47}
  tilt.rotation.z=lerp(tilt.rotation.z,steer*clamp(speed*.004,-.05,.073),1-Math.exp(-dt*8))
  tilt.rotation.x=lerp(tilt.rotation.x,brake?-.035:0,1-Math.exp(-dt*10))
  bulbs.color.set(brake?0xffce91:0xdf2110)
 }}
}

export function walkerModel(scene){
 const root=group(scene),torso=group(root,0,.94),coat=group(torso),limbs=[],red=0xcc3c1c,blue=0x1c4354,skin=0xcb7942,hair=0x401d1d
 contact(root,1.1,1.05)
 shell(coat,red,[[-.24,.258,.211],[.02,.185,.152],[.386,.238,.168],[.474,.172,.135]],.77)
 cyl(coat,0x642320,0,.01,0,.207,.219,.07,14).scale.z*=.8
 cyl(coat,skin,0,.527,0,.096,.088,.2)
 orb(coat,skin,0,.671,-.022,.171,.192,.167,2)
 orb(coat,hair,0,.732,.006,.182,.173,.175,2)
 orb(coat,hair,0,.699,.102,.167,.14,.111,1)
 orb(coat,hair,0,.878,.122,.108,.107,.112,1)
 for(let s of [-1,1]){
  orb(coat,tire,.067*s,.667,-.174,.016,.023,.018,1)
  orb(coat,skin,.162*s,.657,0,.031,.044,.037,1)
  tube(coat,leather,V(s*.16,.47,.124),V(s*.16,.22,-.16),.034)
  box(coat,leather,s*.155,.298,-.147,.053,.27,.043,.013).rotation.z=.09*s
  box(coat,0x57241c,s*.102,.233,.337,.029,.31,.032)
  box(coat,brass,s*.102,.21,.356,.041,.043,.021)
  let arm=group(torso,s*.237,.388,0),leg=group(torso,.123*s,-.103,0)
  tube(arm,red,V(),V(.054*s,-.322,0),.098,.077)
  tube(arm,red,V(.054*s,-.30,0),V(.041*s,-.557,-.069),.082,.071)
  orb(arm,blue,s*.041,-.577,-.089,.079,.093,.081)
  tube(leg,0x273252,V(),V(0,-.39,-.013),.107,.083)
  let shin=group(leg,0,-.376,-.013)
  tube(shin,0x233354,V(),V(0,-.368,0),.089,.074)
  cyl(shin,leather,0,-.296,0,.097,.082,.188)
  box(shin,0x602715,0,-.374,-.048,.195,.151,.30,.055)
  box(shin,tire,0,-.428,-.048,.196,.052,.306,.015)
  bake(arm);bake(shin);limbs.push({arm,leg,shin,s})
 }
 box(coat,leather,0,.223,.212,.402,.462,.247,.082)
 box(coat,0xca6a26,0,.342,.232,.413,.214,.242,.054)
 box(coat,0xb05220,0,.134,.326,.198,.133,.074,.022)
 flowerBadge(coat,0,.325,.365,.061)
 cyl(coat,blue,0,.507,0,.191,.204,.118,16)
 const scarf=group(torso,-.135,.507,.075)
 box(scarf,blue,-.103,-.106,.187,.117,.054,.506,.018).rotation.set(.42,-.5,0)
 bake(coat)
 let phase=0
 return {root,animate(dt,v,jump){
  let f=clamp(v/2.4,0,1)
  phase+=dt*(v>4?12.5:8.6)*f
  torso.position.y=.94+abs(sin(phase))*.046*f
  torso.rotation.y=sin(phase)*.087*f;torso.rotation.x=-.04*f
  for(let {arm,leg,shin,s} of limbs){
   let a=sin(phase)*s
   leg.rotation.x=jump?s*.45:a*.62*f;shin.rotation.x=jump?-.7:-max(0,s*cos(phase))*.74*f
   arm.rotation.x=jump?s*.91:-a*.63*f
  }
  scarf.rotation.y=-.24*sin(phase*.6);scarf.rotation.x=-f*.39
 }}
}