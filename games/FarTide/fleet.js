import * as T from 'three'
// Speed in knots, times in seconds, dimensions relative to the trawler.
export const fleet=[
 {name:'近海渔船',motor:'单缸柴油机',kn:22,seconds:6.2,drag:1.9,stop:3.5,helm:.75,bank:.12,length:1,beam:1,cam:1,bow:[3.52,2.86],lift:0,
  tone:[17,58,.42,2.03,.26,.42,710,1.05],partials:[.52,.94,.52,.42,.75,.21,.46,.31,.16,.18,.12,.27,.12,.08,.18]},
 {name:'救援艇',motor:'双舷外机',kn:38,seconds:4.4,drag:1.15,stop:2.8,helm:1.13,bank:.21,length:.76,beam:.8,cam:.78,bow:[1.45,2.12],lift:.12,
  tone:[40,161,.19,1.018,.83,.18,1120,.82],partials:[1,.42,.58,.19,.26,.1,.07,.08,.045]},
 {name:'水上摩托',motor:'高转喷泵',kn:52,seconds:2.6,drag:.74,stop:1.85,helm:1.6,bank:.34,length:.386,beam:.39,cam:.47,bow:[.61,1.41],lift:.13,
  tone:[62,248,.083,2.51,.26,.09,2260,.64],partials:[.95,.32,.54,.13,.18,.11,.075]},
 {name:'竞速快艇',motor:'V8 汽油机',kn:68,seconds:5.1,drag:1.6,stop:4.8,helm:.94,bank:.245,length:.96,beam:.76,cam:.87,bow:[1.24,2.28],lift:.21,
  tone:[27,128,.14,1.507,.54,.32,1510,.94],partials:[.7,.39,.34,1,.16,.32,.13,.49,.07,.08,.14,.24,.09,.11,.06,.13]},
 {name:'巡航游艇',motor:'双涡轮柴油机',kn:31,seconds:9,drag:2.3,stop:5.6,helm:.56,bank:.105,length:1.36,beam:1.24,cam:1.22,bow:[3.34,3.85],lift:.04,
  tone:[23,84,.62,1.014,.78,.17,495,1.08],partials:[1,.84,.26,.72,.21,.09,.15,.23,.1,.09]},
 {name:'电动水翼艇',motor:'电驱双桨',kn:45,seconds:3.7,drag:.36,stop:2.45,helm:1.04,bank:.265,length:.79,beam:.86,cam:.8,bow:[1.45,2.01],lift:1.04,
  tone:[104,563,.105,1.994,.21,.025,3020,.28],partials:[1,.091,.052,.02,.012]}
]
for(const c of fleet)c.limit=c.kn/1.943844

// Integrate a linear increase in resistance against speed. Full thrust reaches
// the advertised limit in c.seconds, independent of the render frame rate.
export function drive(c,v,gas,dt){
 const u=v/c.limit,k=c.drag
 if(u>=gas)return Math.max(gas,u-dt*(.64+.82*u)/c.stop)*c.limit
 const q=u+k*u*u/2+(1+k/2)*dt/c.seconds
 return Math.min(gas,(Math.sqrt(1+2*k*q)-1)/k)*c.limit
}

export function models({parent,fishing,grp,mesh,box,sphere,cyl,rod,batch,label,flatGeo}){
 const snow=0xf6f5ed,ice=0xcadce4,steel=0xa9c3c7,ink=0x101d29,glass=0x153447,azure=0x256382,grey=0x334657,red=0xe32922,orange=0xff5d14,gold=0xffbf0c,teak=0xb77440,mint=0x00ccb9
 let list=[fishing]
 function craft(){
  const g=grp(parent);g.visible=false;list.push(g);return g
 }
 // Each transverse section has a keel, hard chines, rub rail and deck.
 function shell(g,sections,colors,profile=[[0,.22],[.38,.86],[.58,.95],[.84,1],[.93,1],[1,.93]]){
  for(let layer=0;layer<profile.length-1;layer++){
   let v=[],f=[]
   for(const [z,w,base,top] of sections){
    let k=v.length/3
    for(let [h,r] of profile.slice(layer,layer+2))for(let s of [-1,1])v.push(w*r*s,base+(top-base)*h,z)
    if(k===0)f.push(0,2,3,0,3,1)
    else{
     let edges=[[1,3],[2,0]]
     if(layer===0)edges.push([0,1])
     if(layer===profile.length-2)edges.push([3,2])
     for(let [i,j] of edges)f.push(k+i,k+j-4,k+j,k+i,k+i-4,k+j-4)
     if(k===sections.length*4-4)f.push(k,k+1,k+3,k,k+3,k+2)
    }
   }
   mesh(g,flatGeo(v,f),colors[layer])
  }
 }
 function rail(g,s,points,c=steel,h=.48){
  let last
  for(let [z,w,y] of points){
   let p=[s*w,y+h,z]
   rod(g,c,[s*w,y,z],p,.025);if(last)rod(g,c,last,p,.029);last=p
  }
 }
 function planks(g,y,z,w,d){
  let n=Math.ceil(w/.16)
  box(g,ink,0,y-.045,z,w,.084,d)
  for(let i=0;i<n;i++)box(g,i%3?teak:0xcd945c,(i+.5-n/2)*w/n,y,z,w/n-.012,.028,d)
 }
 function outboard(g,x,z){
  box(g,ink,x,.27,z,.44,1.49,.55)
  box(g,grey,x,.97,z,.77,.92,.84)
  sphere(g,ink,x,1.39,z,.403,.22,.46)
  box(g,ink,x,1.1,z+.4,.765,.58,.15)
  box(g,red,x,.92,z+.48,.73,.064,.018)
  label(g,'250',.58,.18,x,1.18,z+.485)
  for(let j=0;j<3;j++)box(g,ink,x,.72-j*.06,z+.44,.48,.033,.045)
 }
 function seat(g,x,y,z,c){
  box(g,ink,x,y-.18,z,.43,.48,.51)
  box(g,c,x,y,z,.63,.21,.67)
  box(g,c,x,y+.38,z+.3,.66,.8,.185).rotation.x=.16
  sphere(g,c,x,y+.79,z+.36,.255,.18,.121)
  box(g,ink,x,y+.53,z+.438,.46,.089,.027)
 }
 // Rigid inflatable rescue boat, twin motors and steel gantry.
 {
  let g=craft()
  shell(g,[[-3.9,.12,.1,1.07],[-3.26,.82,-.36,.9],[-1.66,1.29,-.61,.63],[2.6,1.28,-.6,.61]],[ink,grey,orange,ink,grey])
  for(let s of [-1,1]){
   let pts=[[.03,1.08,-3.65],[.82,.94,-3.19],[1.26,.76,-1.98],[1.29,.73,2.9]]
   pts.forEach(([w,y,z],i)=>{
    let cur=[w*s,y,z];sphere(g,orange,...cur,.38)
    if(i){let [u,v,r]=pts[i-1];rod(g,orange,[s*u,v,r],cur,.385);rod(g,ink,[s*(u+.345),v,r],[s*(w+.345),y,z],.058)}
   })
   for(let z of [-1.52,-.2,1.16,2.48]){rod(g,ink,[s*1.29,.73,z],[s*1.29,.73,z+.12],.39)
    rod(g,ice,[s*1.29,1.13,z],[s*1.29,1.13,z+.3],.036)}
   rod(g,steel,[s*1.22,1,1.6],[s*1.14,2.79,2.09],.06)
   rod(g,steel,[s*1.16,1,2.62],[s*1.14,2.79,2.09],.05)
   seat(g,s*.42,.94,.55,ink);outboard(g,s*.52,3.03)
   box(g,azure,s*.74,2.89,2.08,.39,.19,.29)
   box(g,ink,s*.74,2.8,2.08,.43,.07,.32)
  }
  rod(g,steel,[-1.18,2.78,2.09],[1.18,2.78,2.09],.067)
  cyl(g,steel,0,3.13,2.09,.045,.78)
  cyl(g,snow,0,3.53,2.09,.113,.18)
  box(g,snow,0,1.08,-.73,1.28,.92,1.09)
  box(g,azure,0,1.81,-1.08,1.3,.69,.11).rotation.x=.31
  box(g,ink,0,1.53,-.36,1.25,.12,.46)
  box(g,orange,0,.88,1.95,1.36,.55,.74);label(g,'RESCUE',1.22,.28,0,.91,2.33)
  for(let x of [-.42,.42])box(g,ink,x,1.165,1.95,.09,.04,.72)
 }
 // Personal watercraft, saddle, handlebar and helmeted rider.
 {
  let g=craft()
  shell(g,[[-1.96,.074,.22,.67],[-1.56,.56,-.19,.71],[-.85,.76,-.43,.65],[.34,.765,-.45,.46],[1.43,.67,-.29,.37],[1.64,.53,-.09,.35]],[ink,grey,gold,ink,gold])
  sphere(g,ink,0,.66,-.92,.56,.31,.77)
  sphere(g,gold,0,.74,-1.03,.49,.24,.7)
  sphere(g,ink,0,.54,.47,.39,.265,.91);sphere(g,grey,0,.69,.81,.35,.18,.49)
  box(g,ink,0,.36,1.405,1.09,.044,.345)
  rod(g,ink,[-.55,1.12,-.54],[.55,1.12,-.54],.044)
  rod(g,grey,[0,.69,-.94],[0,1.12,-.54],.077)
  for(let s of [-1,1]){
   box(g,ink,s*.536,.477,.58,.25,.077,1.13).rotation.x=.073
   let hip=[.166*s,.87,.22],knee=[.343*s,.74,-.186],ankle=[.465*s,.57,.39]
   rod(g,ink,hip,knee,.148);sphere(g,grey,...knee,.137);rod(g,ink,knee,ankle,.107);sphere(g,ink,...ankle,.119,.091,.22)
   let elbow=[.398*s,1.209,.012],hand=[.428*s,1.125,-.53]
   rod(g,grey,[.246*s,1.43,-.061],elbow,.105);sphere(g,grey,...elbow,.107);rod(g,ink,elbow,hand,.084)
   sphere(g,ink,...hand,.091);box(g,red,s*.446,.375,1.564,.164,.052,.052)
  }
  sphere(g,ink,0,1.109,.113,.29,.43,.217).rotation.x=-.4
  let vest=grp(g,0,1.255,.04);vest.rotation.x=-.356
  sphere(vest,orange,0,0,0,.33,.364,.235)
  for(let y of [-.146,.024])sphere(vest,ink,0,y,0,.331,.045,.24)
  box(vest,snow,0,.136,.214,.34,.066,.021)
  sphere(g,gold,0,1.733,-.216,.237,.261,.277)
  sphere(g,ink,0,1.728,-.282,.244,.155,.261)
  sphere(g,grey,0,1.754,-.08,.199,.099,.154)
  box(g,snow,0,1.72,.073,.19,.041,.021)
 }
 // Deep V racing hull, lacquered deck, swept canopy and exhaust pipes.
 {
  let g=craft()
  shell(g,[[-5.45,.042,.32,1.1],[-4.34,.58,-.43,1.11],[-2.09,1.26,-.69,1.09],[-.23,1.51,-.72,1.07],[3.08,1.52,-.63,.93],[4.19,1.37,-.43,.8]],[ink,snow,red,ink,red])
  for(let s of [-1,1]){
   box(g,snow,s*.263,1.112,-2.56,.267,.032,3.22)
   box(g,snow,s*.265,1.02,2.422,.294,.036,3.32).rotation.x=.063
   for(let i=0;i<8;i++)box(g,ink,s*.84,1.034-i*.013,1.74+i*.206,.612,.04,.108)
   for(let x of [.71,1.097]){rod(g,steel,[x*s,.41,4.04],[x*s,.41,4.47],.154)
    rod(g,ink,[x*s,.41,4.46],[x*s,.41,4.49],.115)}
   box(g,ink,s*.922,.661,4.202,.704,.132,.042)
   box(g,0xff563c,s*.922,.661,4.24,.632,.066,.032)
   rod(g,red,[s*1.06,1.15,-.23],[s*1.49,1.35,-.38],.037)
   sphere(g,ink,s*1.44,1.34,-.38,.161,.081,.12)
  }
  sphere(g,ink,0,1.04,.01,1.213,.69,1.966)
  sphere(g,azure,0,1.109,-.139,1.206,.68,1.844)
  sphere(g,red,0,1.488,.43,1.065,.342,1.224)
  sphere(g,glass,0,1.426,.86,.921,.302,.961)
  for(let s of [-1,1])rod(g,red,[s*.893,1.602,.71],[s*.997,1.012,2.05],.088)
  label(g,'R  8',.99,.285,0,.5,4.211)
 }


 // Flybridge cruiser with a teak bathing platform.
 {
  let g=craft()
  shell(g,[[-7.24,.07,.25,2.15],[-6.04,1.33,-.62,2.06],[-3.82,2.21,-1,1.85],[.65,2.52,-1.11,1.66],[4.66,2.34,-.93,1.4],[5.37,2.17,-.62,1.23]],[ink,0x173d5a,snow,steel,snow])
  planks(g,.62,5.85,4,1.05)
  planks(g,1.61,3.45,3.93,2.75)
  for(let s of [-1,1]){
   rail(g,s,[[-7.04,.15,2.15],[-5.78,1.38,2.05],[-3.71,2.03,1.85],[-1.9,2.17,1.82],[.7,2.31,1.67],[3.04,2.26,1.53],[4.72,2.11,1.4]],steel,.66)
   for(let i=0;i<5;i++){
    box(g,snow,1.67*s,1.51-i*.204,4.68+i*.226,.74,.224,.32)
    box(g,teak,1.67*s,1.633-i*.204,4.68+i*.226,.659,.03,.271)
    sphere(g,glass,2.437*s,1.209,-1.23+i*.88,.088,.162,.3)
   }
   box(g,snow,s*1.74,1.92,3.567,.435,.719,2.142)
   rod(g,snow,[1.72*s,1.47,3.82],[1.58*s,3.43,2.51],.127)
   rod(g,snow,[1.28*s,3.33,1.99],[1.25*s,4.74,1.429],.104)
   sphere(g,snow,s*.861,5.12,.902,.323)
  }
  box(g,snow,0,1.323,4.94,2.54,1.346,.96)
  box(g,0x183445,0,1.38,5.433,2.34,.61,.045)
  label(g,'M A R I S',2.04,.45,0,1.36,5.46)
  box(g,teak,0,2.02,4.94,2.56,.106,.96)
  box(g,teak,0,1.967,3.36,1.47,.12,.86)
  cyl(g,steel,0,1.72,3.36,.112,.427)
  box(g,snow,0,2.04,-.495,3.91,1.13,5.4)
  box(g,glass,0,2.73,.091,3.741,1.27,4.166)
  box(g,azure,0,2.776,-2.29,3.75,1.31,.162).rotation.x=.599
  for(let x of [-1.83,-.61,.61,1.83])box(g,steel,x,2.732,2.179,.081,1.29,.09)
  for(let s of [-1,1])for(let z of [-1.95,-.42,1.11])box(g,snow,s*1.878,2.722,z,.12,1.14,.155).rotation.x=-.398
  box(g,snow,0,3.398,.24,4.06,.257,5.33)
  box(g,azure,0,3.728,-1.21,2.96,.528,.093).rotation.x=.467
  for(let s of [-1,1])seat(g,s*.62,3.785,-.312,snow)
  box(g,ink,0,4.692,.333,3.37,.178,3.13);box(g,snow,0,4.81,.333,3.44,.108,3.214)
  cyl(g,steel,0,5.285,.6,.056,.98);box(g,snow,0,5.495,.6,1.58,.188,.235)
 }
 // Electric catamaran on two exposed foil assemblies.
 {
  let g=craft()
  for(let s of [-1,1]){
   let pontoon=grp(g,s*1.263,0,0)
   shell(pontoon,[[-4.01,.029,.08,.92],[-2.28,.393,-.48,.865],[2.67,.364,-.426,.676],[3.457,.228,-.204,.588]],[ink,grey,mint,ink,snow])
   for(let z of [-1.94,2.24]){
    box(pontoon,grey,0,-.815,z,.145,1.52,.404).rotation.x=-.181
    box(pontoon,ink,0,-1.444,z+.11,1.609,.1,.442)
   }
   rod(pontoon,ink,[0,-1.22,1.97],[0,-1.22,2.991],.184)
   rod(pontoon,mint,[0,-1.22,2.95],[0,-1.22,3.02],.166)
   rod(g,mint,[s*1.27,.62,2.97],[s*.83,1.45,1.25],.113)
   box(g,ink,s*1.26,.799,2.902,.38,.075,.879).rotation.x=.29
   box(g,0x00ffef,s*1.26,.446,3.472,.326,.092,.031)
  }
  shell(g,[[-3.52,.083,.604,.861],[-1.51,1.306,.37,1.038],[1.213,1.361,.354,.92],[3.16,1.124,.34,.714]],[ink,grey,snow,mint,ice])
  sphere(g,glass,0,.944,-.227,1.172,.819,2.39)
  sphere(g,mint,0,1.19,-.047,1.032,.603,2.03)
  sphere(g,azure,0,1.266,-.006,.976,.562,1.982)
  sphere(g,ice,0,1.597,.192,.792,.26,1.178)
  for(let i=0;i<6;i++)box(g,ink,0,.91-i*.027,2.077+i*.156,1.288,.036,.076)
  label(g,'V O L T',1.062,.26,0,.531,3.188)
 }
 for(let g of list.slice(1)){
  let body=batch(g);body.castShadow=true;body.receiveShadow=true
 }
 return list
}

