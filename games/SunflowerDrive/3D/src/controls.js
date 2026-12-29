export const $=id=>document.getElementById(id)
export const keys=new Set()
let p=null
export function clearKeys(){
 keys.clear();p=null
 document.querySelectorAll('.pressed').forEach(b=>b.classList.remove('pressed'))
}
export function controls(action,orbit,zoom){
 let mapped={KeyW:'up',ArrowUp:'up',KeyA:'left',ArrowLeft:'left',KeyS:'down',ArrowDown:'down',KeyD:'right',ArrowRight:'right',ShiftLeft:'run',ShiftRight:'run',Space:'space',KeyQ:'ccw',KeyZ:'cw'}
 window.addEventListener('keydown',e=>{
  if(e.metaKey||e.altKey||e.ctrlKey)return
  if(e.target.tagName==='BUTTON'&&['Space','Enter'].includes(e.code))return
  if(e.code==='Escape'&&$('modal').open)return
  const cmd=mapped[e.code]||({KeyE:'switch',KeyR:'retry',KeyP:'pause',Escape:'pause',Enter:'primary',KeyM:'audio',KeyF:'screen',KeyC:'camera',KeyV:'view'})[e.code]
  if(!cmd)return;e.preventDefault()
  if(!e.repeat){action(cmd);keys.add(cmd)}
 })
 window.addEventListener('keyup',e=>keys.delete(mapped[e.code]))
 for(let [id,cmd] of Object.entries({start:'play',switch:'switch',audio:'audio',screen:'screen',menu:'pause',primary:'primary',secondary:'secondary',resetCam:'camera',jump:'space',view:'view'})){
  $(id).onclick=e=>{e.currentTarget.blur();action(cmd)}
 }
 for(let [id,cmd] of Object.entries({turnL:'left',turnR:'right',boost:'up',brake:'down'})){
  let el=$(id)
  el.onpointerdown=e=>{e.preventDefault();el.setPointerCapture(e.pointerId);keys.add(cmd);el.classList.add('pressed')}
  el.onlostpointercapture=()=>{el.classList.remove('pressed');keys.delete(cmd)}
 }
 const world=$('world')
 world.onpointerdown=e=>{if(!p){p=e;world.setPointerCapture(e.pointerId)}}
 world.onpointermove=e=>{
  if(e.pointerId!==p?.pointerId)return
  orbit(e.clientX-p.clientX,e.clientY-p.clientY);p=e
 }
 world.onlostpointercapture=e=>{if(e.pointerId===p?.pointerId)p=null}
 world.onwheel=e=>{e.preventDefault();zoom(e.deltaY)}
 world.ondblclick=()=>action('camera')
 world.oncontextmenu=e=>e.preventDefault()
 $('modal').oncancel=e=>{e.preventDefault();action('cancel')}
 window.addEventListener('blur',()=>{clearKeys();action('hidden')})
 document.addEventListener('visibilitychange',()=>{if(document.hidden)action('hidden')})
}

let ctx,vol,filt,engine,gas
export function unlock(){
 if(!ctx)try{
  ctx=new AudioContext()
  const b=ctx.createBuffer(1,2*ctx.sampleRate,ctx.sampleRate),buf=b.getChannelData(0)
  for(let i=0;i<buf.length;i++)buf[i]=Math.random()*2-1
  let noise=ctx.createBufferSource();noise.buffer=b;noise.loop=true
  filt=ctx.createBiquadFilter();filt.type='lowpass';filt.frequency.value=410
  vol=ctx.createGain();vol.gain.value=0
  noise.connect(filt).connect(vol).connect(ctx.destination);noise.start()
  gas=ctx.createGain();gas.gain.value=0;engine=ctx.createOscillator();engine.type='triangle'
  engine.connect(gas).connect(ctx.destination);engine.start()
 }catch{}
 if(ctx?.state==='suspended')ctx.resume()
}
export function ping(freq,d=.21,end=freq*1.7,loud=.057){
 if(!ctx)return
 let a=ctx.createOscillator(),g=ctx.createGain(),now=ctx.currentTime
 a.type=freq<190?'triangle':'sine';a.frequency.setValueAtTime(freq,now);a.frequency.exponentialRampToValueAtTime(end,now+d)
 g.gain.setValueAtTime(loud,now);g.gain.exponentialRampToValueAtTime(.0001,now+d);a.connect(g).connect(ctx.destination);a.start();a.stop(now+d)
}
export function motor(active,foot,v){
 if(!engine)return
 let now=ctx.currentTime
 vol.gain.setTargetAtTime(active?(foot?.049:.024+.003*v):0,now,.08)
 filt.frequency.setTargetAtTime(foot?930:240+9*v,now,.16)
 gas.gain.setTargetAtTime(active&&!foot?.021+v*.0014:0,now,.06)
 engine.frequency.setTargetAtTime(39+v*2.6+8*Math.sin(v*.8),now,.065)
}