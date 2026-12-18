'use strict'
// All sounds are local. Short, overlapping voices keep the water and wildlife
// varied without downloading samples or keeping any source running forever.
const fishingAudio=(()=>{
 const random=(min,max)=>min+Math.random()*(max-min)
 const preference='fishing.muted'
 let ctx,master,noise,ambient,effects,site,period,sceneKey='',muted=false,volume=100
 const timers=new Set()
 try{
  muted=localStorage.getItem(preference)==='1'
  const saved=Number(localStorage.getItem('fishing.volume'))
  if(saved>0&&saved<=100)volume=saved
 }catch{}

 function bus(){
  const node=ctx.createGain()
  node.connect(master)
  return node
 }
 function fadeOut(node){
  if(!node)return
  const t=ctx.currentTime
  node.gain.cancelScheduledValues(t)
  node.gain.setTargetAtTime(0,t,.018)
  setTimeout(()=>node.disconnect(),150)
 }
 function unlock(){
  if(muted||document.hidden||!window.AudioContext)return
  if(!ctx){
   try{ctx=new AudioContext()}catch{return}
   master=ctx.createGain()
   master.gain.value=volume/100
   master.connect(ctx.destination)
   noise=ctx.createBuffer(1,ctx.sampleRate*3,ctx.sampleRate)
   const data=noise.getChannelData(0)
   for(let i=0;i<data.length;i++)data[i]=random(-1,1)
   ctx.onstatechange=sync
  }
  if(ctx.state!=='running')ctx.resume().catch(()=>{})
  sync()
 }
 // Each pitch or filter sweep follows a sequence of evenly spaced frequencies.
 function voice(out,time,length,attack,level,frequencies,pan=0,q=0){
  const src=q?ctx.createBufferSource():ctx.createOscillator()
  let node=src
  if(q){
   src.buffer=noise;src.loop=true
   node=ctx.createBiquadFilter()
   node.type='bandpass';node.Q.value=q
   src.connect(node)
  }
  node.frequency.setValueAtTime(frequencies[0],time)
  for(let i=1;i<frequencies.length;i++){
   node.frequency.exponentialRampToValueAtTime(frequencies[i],time+length*i/(frequencies.length-1))
  }
  const env=ctx.createGain()
  env.gain.setValueAtTime(0,time)
  env.gain.linearRampToValueAtTime(level,time+attack)
  if(length>1){
   env.gain.linearRampToValueAtTime(0,time+length)
  }else env.gain.exponentialRampToValueAtTime(level*.001,time+length)
  node.connect(env)
  if(pan&&ctx.createStereoPanner){
   const stereo=ctx.createStereoPanner()
   stereo.pan.value=pan
   env.connect(stereo).connect(out)
  }else env.connect(out)
  if(q)src.start(time,random(0,noise.duration))
  else src.start(time)
  src.stop(time+length)
 }
 function water(){
  const t=ctx.currentTime,pan=random(-.55,.55),stream=site.area===1,sea=site.area===2
  const depth=1+site.tier*.16
  // Long, low swells underneath a brighter layer of foam or running water.
  if(sea){
   voice(ambient,t,6,2,.22*depth,[120,260,95],pan,.65)
   voice(ambient,t+.45,4.6,1.6,.091*depth,[460,1400,400],-pan,.85)
   return random(3.7,5.2)
  }
  voice(ambient,t,5,random(1,2),.112*depth,[280,410,230],pan,.65)
  voice(ambient,t,stream?4.6:2.8,random(.7,1.4),stream?.081*depth:.027,[850,random(1300,2050),900],-pan,.95)
  for(let i=0;i<(stream?22:4);i++){
   const f=random(280,920)
   voice(ambient,t+random(.1,1.8),random(.09,.21),.012,random(.006,.022),[f,f*random(1.3,2)],random(-.7,.7))
  }
  return stream?random(1,1.55):random(1.7,2.5)
 }
 function birds(){
  const t=ctx.currentTime,pan=random(-.8,.8),f=random(1500,2350)
  const notes=[[1,1.37,1.22,.86],[.95,.87,1.28,1.48],[1.29,1.53,1.08,.97]]
  const count=Math.floor(random(1,4))
  for(let i=0;i<count;i++){
   voice(ambient,t+i*.23,random(.16,.23),.067,random(.021,.033),notes[i].map(n=>n*f),pan)
  }
  return random(3,7)*[1,1.7,2.5][period]
 }
 function insects(){
  const t=ctx.currentTime,pan=random(-.85,.85),f=random(3600,4650)
  const beats=Math.floor(random(2,5))
  for(let i=0;i<beats;i++){
   for(let j=0;j<4;j++){
    voice(ambient,t+i*.39+j*.038,.035,.009,.009,[f,f*1.025,f*.99],pan)
   }
  }
  return beats*.39+random(.5,period===3?1.6:3)
 }
 function repeat(play,seconds){
  const id=setTimeout(()=>{
   timers.delete(id)
   if(!ambient)return
   const delay=play()
   repeat(play,delay)
  },seconds*1000)
  timers.add(id)
 }
 function sync(){
  const active=ctx?.state==='running'&&!muted&&!document.hidden
  if(active)effects??=bus()
  else if(effects){fadeOut(effects);effects=null}
  const key=active&&site?site.id+'-'+period:''
  if(sceneKey===key)return
  sceneKey=key
  timers.forEach(id=>clearTimeout(id));timers.clear()
  fadeOut(ambient);ambient=null
  if(!key)return
  ambient=bus()
  repeat(water,0)
  if(period<3)repeat(birds,random(.6,2.4))
  if(period>=2)repeat(insects,random(.2,.9))
 }
 function scene(nextSite,nextPeriod){
  site=nextSite;period=nextPeriod
  sync()
 }
 function splash(t,size){
  voice(effects,t,.42,.014,.26*size,[450,1750,720],.12,.9)
  voice(effects,t,.19,.006,.15*size,[155,360,420],.12)
  for(let i=0;i<8;i++){
   const f=random(420,1250)
   voice(effects,t+random(.035,.27),.11,.006,.033*size,[f,f*1.8],random(-.26,.36))
  }
 }
 function bell(t,f,level){
  voice(effects,t,.57,.005,level,[f])
  voice(effects,t,.24,.003,level*.32,[f*2.03])
 }
 function play(event){
  if(!effects)return
  const t=ctx.currentTime
  switch(event){
   case 'cast':
    voice(effects,t,.42,.11,.34,[330,2350,970,370],-.24,.85)
    voice(effects,t+.06,.35,.07,.055,[290,510,160],-.1)
    splash(t+.5,.86)
    break
   case 'bite':
    if(ambient){
     ambient.gain.setTargetAtTime(.23,t,.035)
     ambient.gain.setTargetAtTime(1,t+.72,.35)
    }
    splash(t,.58)
    bell(t+.035,988,.12);bell(t+.18,1480,.105)
    break
   case 'reel':
   case 'landed':
    for(let i=0;i<8;i++)voice(effects,t+i*.031,.058,.003,.19,[2200-i*115,740],0,2)
    if(event==='landed'){
     splash(t+.08,.7)
     ;[523,659,784,1047].forEach((f,i)=>bell(t+.16+i*.091,f,.065))
    }
    break
   case 'miss':voice(effects,t,.25,.01,.085,[360,150]);break
   case 'escape':voice(effects,t,.46,.01,.085,[475,185,100]);splash(t+.12,.4);break
   case 'release':splash(t,1);break
   case 'on':bell(t,659,.065);break
  }
 }
 function cancel(){
  fadeOut(effects);effects=null
  sync()
 }
 function setVolume(value){
  if(!Number.isFinite(value)||value<0||value>100)return
  // Keep the last audible level so the mute button can always restore it.
  muted=value===0
  if(!muted)volume=value
  try{
   localStorage.setItem(preference,muted?'1':'0')
   localStorage.setItem('fishing.volume',volume)
  }catch{}
  if(master)master.gain.setTargetAtTime(value/100,ctx.currentTime,.015)
  if(muted)sync()
  else unlock()
 }
 function toggle(){
  setVolume(muted?volume:0)
  if(!muted)play('on')
 }
 document.addEventListener('visibilitychange',sync)
 return {unlock,scene,play,cancel,toggle,setVolume,get volume(){return muted?0:volume}}
})()
