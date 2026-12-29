// The engine and wake run continuously in the audio thread. Each motor
// has its own firing spectrum, rev range, second shaft and exhaust filter.
export class Motor{
 constructor(){
  const a=this.ctx=new AudioContext()
  const master=this.master=a.createGain()
  master.gain.value=0
  master.connect(a.destination)
  const noise=a.createBuffer(1,a.sampleRate*3,a.sampleRate),data=noise.getChannelData(0)
  for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1
  const hiss=this.hiss=a.createBufferSource();hiss.buffer=noise;hiss.loop=true;hiss.start()
  this.waves=a.createBiquadFilter();this.waves.type='bandpass';this.waves.Q.value=.52
  this.spray=a.createGain();this.spray.gain.value=.05
  hiss.connect(this.waves).connect(this.spray).connect(master)
 }
 volume(on){
  if(on)this.ctx.resume().catch(()=>{})
  this.master.gain.setTargetAtTime(on?.49:0,this.ctx.currentTime,.033)
 }
 swap(c){
  const a=this.ctx,t=a.currentTime
  if(this.voice){
   const old=this.voice
   old.bus.gain.setTargetAtTime(0,t,.022)
   for(const v of old.osc)v.stop(t+.17)
   old.osc[0].onended=()=>{this.hiss.disconnect(old.air);old.bus.disconnect()}
  }
  const [low,high,lag,ratio,second,depth,cutoff,level]=c.tone
  const bus=a.createGain(),body=a.createGain(),exhaust=a.createBiquadFilter()
  bus.gain.value=0;bus.gain.setTargetAtTime(level*.66,t,.045);bus.connect(this.master)
  body.gain.value=.38;exhaust.type='lowpass';exhaust.Q.value=.38;exhaust.frequency.value=cutoff
  body.connect(exhaust).connect(bus)
  const wave=a.createPeriodicWave(new Float32Array(c.partials.length+1),Float32Array.from([0,...c.partials]))
  const osc=[]
  function shaft(scale,volume,custom){
   let o=a.createOscillator(),g=a.createGain()
   if(custom)o.setPeriodicWave(wave);else o.type='sine'
   g.gain.value=volume;o.frequency.value=low*scale;o.connect(g).connect(body);o.start()
   osc.push(o)
  }
  shaft(1,1,true);shaft(ratio,second,second>.45)
  // Cylinders subtly modulate the exhaust volume at idle.
  let pulse=a.createOscillator(),pulseGain=a.createGain()
  pulseGain.gain.value=depth*.29;pulse.frequency.value=low*.41
  pulse.connect(pulseGain).connect(body.gain);pulse.start();osc.push(pulse)
  const air=a.createBiquadFilter(),breath=a.createGain()
  air.type='bandpass';air.frequency.value=cutoff;air.Q.value=1.39;breath.gain.value=.06
  this.hiss.connect(air).connect(breath).connect(bus)
  this.voice={bus,body,air,breath,osc,exhaust,low,high,ratio,lag,cutoff}
 }
 update(gas,v,knots,seconds,splash){
  const {body,air,breath,osc,exhaust,low,high,ratio,lag,cutoff}=this.voice
  let time=this.ctx.currentTime
  let load=Math.max(0,gas-v),rev=Math.min(1,.61*v+.39*gas+.29*load)
  let hz=low+(high-low)*rev+Math.sin(seconds*11)*.56+Math.sin(seconds*17)*.33
  osc[0].frequency.setTargetAtTime(hz,time,lag)
  osc[1].frequency.setTargetAtTime(hz*ratio+.71,time,lag*1.26)
  osc[2].frequency.setTargetAtTime(hz*.41,time,lag)
  body.gain.setTargetAtTime(.265+.23*gas+.12*load,time,.07)
  exhaust.frequency.setTargetAtTime(cutoff*(.34+1.2*rev),time,.1)
  air.frequency.setTargetAtTime(cutoff*(.46+.7*rev),time,.1)
  breath.gain.setTargetAtTime(.034+.088*rev+.104*load,time,.09)
  this.waves.frequency.setTargetAtTime(390+knots*26+90*Math.sin(seconds*1.9),time,.13)
  this.spray.gain.setTargetAtTime(.035+knots*.0021+.043*splash,time,.18)
 }
 ping(){
  const a=this.ctx,o=a.createOscillator(),g=a.createGain()
  o.frequency.value=870;o.connect(g).connect(this.master);g.gain.value=.15
  g.gain.exponentialRampToValueAtTime(.001,a.currentTime+.47);o.start();o.stop(a.currentTime+.5)
 }
}
