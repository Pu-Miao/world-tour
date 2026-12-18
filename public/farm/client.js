'use strict'
const $=selector=>document.querySelector(selector)
const canvas=$('#world'),ctx=canvas.getContext('2d')
ctx.imageSmoothingEnabled=false
const scene=new Image()
scene.onload=()=>draw()
scene.src='/farm/map.png'
const tileSize=16,fieldX=160,fieldY=112
const tools=[
 {id:'hoe',label:'锄头',hint:'耕地',cost:2},
 {id:'plant',label:'种子',hint:'播种',cost:1},
 {id:'water',label:'洒水壶',hint:'浇水',cost:3},
 {id:'harvest',label:'收获篮',hint:'收获',cost:1},
 {id:'clear',label:'清理',hint:'除草',cost:2}
]
let state,tool='hoe',tab='farm',seed='radish',selected=28,working=false,toastTimer
let position={x:fieldX+4*tileSize+8,y:fieldY+3*tileSize},walking=0
const number=n=>n.toLocaleString('zh-CN')
const crop=id=>state.crops.find(item=>item.id===id)
const rect=(c,x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(Math.round(x),Math.round(y),w,h)}
const hash=(x,y)=>((Math.imul(x+17,13337)^Math.imul(y+37,113693))>>>0)%97
function toast(text){
 clearTimeout(toastTimer);$('#toast').textContent=text
 toastTimer=setTimeout(()=>$('#toast').textContent='',3200)
}
async function request(action='state',args={}){
 if(working)return
 working=true
 try{
  const response=await fetch('/api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op:'farm',action,rev:state?.farm.rev,...args})})
  const data=await response.json()
  if(data.error){
   if(data.error.includes('请先登录')){location.replace('/');return}
   toast(data.error)
   if(data.error.includes('农场已更新')){working=false;return await request()}
   return
  }
  state=data
  if(action!=='state')toast(state.farm.logs[0])
  render()
 }catch{toast('连接异常，请稍后重试')}
 finally{working=false}
}
function grass(c,x,y,palette){
 const n=hash(x,y)
 rect(c,x,y,16,16,palette[0])
 if(n<36){rect(c,x+2,y+3,2,3,palette[1]);rect(c,x+5,y+5,2,2,palette[1])}
 if(n>70){rect(c,x+10,y+8,2,2,palette[2]);rect(c,x+11,y+10,1,2,palette[2])}
 if(n===9||n===44){rect(c,x+6,y+9,2,4,palette[1]);rect(c,x+4,y+7,6,2,'#f6e4b2');rect(c,x+6,y+5,2,6,'#f5d9a7');rect(c,x+6,y+7,2,2,'#f6b067')}
}
function pathTile(c,x,y){
 rect(c,x,y,16,16,'#cfa56e');rect(c,x,y+1,16,14,'#dabb83')
 if(hash(x,y)>49)rect(c,x+4,y+10,4,1,'#b58e63')
}
function tree(c,x,y,season){
 const palette=season===3?['#7b9685','#bce0cd','#dcebdd']:season===2?['#91623c','#cd8e48','#ead08a']:['#2b7357','#4c9b63','#83b76e']
 rect(c,x+10,y+20,11,13,'#345644');rect(c,x+13,y+17,5,14,'#865c43');rect(c,x+14,y+20,2,10,'#b28663')
 rect(c,x+3,y+10,26,13,palette[0]);rect(c,x+7,y+5,18,22,palette[0]);rect(c,x+10,y+1,12,7,palette[1])
 rect(c,x+5,y+9,22,11,palette[1]);rect(c,x+9,y+4,14,12,palette[1]);rect(c,x+6,y+11,8,6,palette[2]);rect(c,x+16,y+8,7,4,palette[2]);rect(c,x+12,y+2,6,3,palette[2])
}
function fence(c,x,y){
 rect(c,x,y+2,16,3,'#805a46');rect(c,x,y+3,16,1,'#e3bd78');rect(c,x,y+10,16,3,'#805a46');rect(c,x,y+10,16,1,'#e3bd78')
 rect(c,x+3,y,3,16,'#76533c');rect(c,x+3,y,2,13,'#c6915b');rect(c,x+2,y,5,2,'#dfb581')
}
function cabin(c,x,y,coop=false){
 const w=coop?56:94,h=coop?42:56
 rect(c,x+5,y+11,w,h,'#315b49');rect(c,x+6,y+18,w-9,h-8,'#92644b')
 rect(c,x+8,y+18,w-13,h-11,'#e8c88c')
 rect(c,x+8,y+20,w-13,3,'#ba8d62')
 for(let k=0;k<w-15;k+=8)rect(c,x+11+k,y+23,1,h-17,'#d3aa7b')
 const roof=coop?'#b47954':'#a94c4c',hi=coop?'#d69b62':'#d76d52',dark=coop?'#825443':'#783f43'
 rect(c,x+2,y+5,w-1,14,dark);rect(c,x+6,y+1,w-9,15,roof);rect(c,x+12,y-5,w-21,15,hi);rect(c,x+20,y-10,w-37,9,roof)
 const roofRows=[[-3,21,w-38],[3,13,w-22],[9,7,w-10],[15,3,w-2]]
 for(const [dy,offset,length] of roofRows){rect(c,x+offset,y+dy,length,2,hi);for(let xx=0;xx<length-2;xx+=12)rect(c,x+offset+xx,y+dy+2,1,4,dark)}
 rect(c,x+33,y+h-20,14,22,'#4d3e37');rect(c,x+35,y+h-18,10,20,'#8c6348');rect(c,x+42,y+h-9,2,2,'#f5cb77')
 if(!coop){for(const xx of [x+14,x+w-30]){rect(c,xx,y+26,16,16,'#76543f');rect(c,xx+2,y+28,12,12,'#84b5be');rect(c,xx+3,y+29,5,5,'#c6e1d7');rect(c,xx+7,y+27,2,14,'#d8b387');rect(c,xx+1,y+33,14,2,'#d8b387')}}
 rect(c,x+28,y+h+1,24,3,'#ad956b')
 if(!coop){rect(c,x+w-20,y-15,10,18,'#76534d');rect(c,x+w-22,y-17,14,4,'#c07f68')}
}
function pond(c,x,y){
 rect(c,x+5,y,78,51,'#8eaa85');rect(c,x,y+8,87,34,'#8eaa85')
 rect(c,x+7,y+4,74,44,'#4e99a6');rect(c,x+3,y+12,81,29,'#4e99a6')
 rect(c,x+10,y+8,67,34,'#6bb7be');rect(c,x+16,y+13,54,24,'#88c8c6')
 for(const [dx,dy] of [[14,14],[33,33],[49,17],[63,29]]){rect(c,x+dx,y+dy,9,1,'#c2dfc6');rect(c,x+dx+2,y+dy+2,6,1,'#aedbcf')}
 rect(c,x+4,y+4,3,8,'#4b805f');rect(c,x+7,y+2,3,9,'#7ba76d');rect(c,x+75,y+40,3,8,'#4b805f')
}
function weed(c,x,y){
 rect(c,x+7,y+5,2,9,'#397b50');rect(c,x+3,y+6,2,6,'#508f54')
 rect(c,x+5,y+8,4,2,'#80b85e');rect(c,x+9,y+4,3,7,'#a8c666');rect(c,x+11,y+9,2,5,'#4a8651')
}
function stone(c,x,y){
 rect(c,x+3,y+11,11,3,'#526759');rect(c,x+4,y+7,10,6,'#777d79')
 rect(c,x+6,y+4,6,4,'#a6aba3');rect(c,x+4,y+7,8,3,'#a0a79a')
 rect(c,x+7,y+5,4,2,'#d0d0b9')
}
function plantArt(c,x,y,plant,definition){
 if(!plant)return
 if(plant.withered){rect(c,x+7,y+6,2,8,'#79684c');rect(c,x+3,y+7,5,3,'#af9666');rect(c,x+9,y+9,3,3,'#8c744f');return}
 const stage=plant.growth>=definition.days?3:plant.growth>=Math.ceil(definition.days/2)?2:plant.growth>0?1:0
 rect(c,x+5,y+12,7,2,'#735840')
 if(stage===0){rect(c,x+7,y+8,2,5,'#77a55d');rect(c,x+5,y+7,3,2,'#b9db75');return}
 rect(c,x+7,y+3,2,10,'#43764c')
 rect(c,x+3,y+7,5,3,'#6aa655');rect(c,x+9,y+5,4,3,'#8ebe64');rect(c,x+5,y+3,3,3,'#a2cd71')
 if(stage>=2){rect(c,x+2,y+9,6,3,'#4c8c52');rect(c,x+9,y+9,5,3,'#77ac5d')}
 if(stage===3){
  rect(c,x+3,y+10,6,4,definition.color);rect(c,x+9,y+7,4,4,definition.color)
  rect(c,x+4,y+10,2,1,'#fff0bb');rect(c,x+9,y+7,2,1,'#fff0bb')
 }
}
function drawPlot(c,plot,x,y,index){
 rect(c,x,y,16,1,'#284e3540')
 rect(c,x,y,1,16,'#284e3540')
 if(plot.soil){
  rect(c,x,y,16,16,plot.wet?'#77523e':'#b37a4e')
  rect(c,x+1,y+1,14,14,plot.wet?'#906249':'#c38b58')
  for(const yy of [3,7,11,14])rect(c,x+2,y+yy,12,1,plot.wet?'#77503e':'#a96e49')
  if(plot.wet){rect(c,x+1,y+3,3,1,'#9fc2b0');rect(c,x+12,y+12,2,1,'#b1cbb7')}
 }
 if(plot.debris==='weed')weed(c,x,y)
 if(plot.debris==='stone')stone(c,x,y)
 if(plot.crop)plantArt(c,x,y,plot.crop,crop(plot.crop.id))
 if(plot.crop&&!plot.crop.withered&&plot.crop.growth>=crop(plot.crop.id).days){
  rect(c,x+12,y+1,3,3,'#fbd776');rect(c,x+11,y+2,5,1,'#fff0b2')
 }
 if(index===selected){
  const color='#ffe28d'
  rect(c,x,y,5,1,color);rect(c,x,y,1,5,color);rect(c,x+11,y,5,1,color);rect(c,x+15,y,1,5,color)
  rect(c,x,y+11,1,5,color);rect(c,x,y+15,5,1,color);rect(c,x+15,y+11,1,5,color);rect(c,x+11,y+15,5,1,color)
 }
}
function farmer(c,x,y){
 // An original 16-bit style farmer sprite.
 rect(c,x+4,y+15,10,2,'#49624b')
 rect(c,x+4,y+11,4,5,'#425e7b');rect(c,x+10,y+11,4,5,'#425e7b')
 rect(c,x+4,y+15,4,2,'#453e39');rect(c,x+10,y+15,4,2,'#453e39')
 rect(c,x+3,y+7,12,6,'#799ab1');rect(c,x+5,y+8,8,6,'#3d7189');rect(c,x+2,y+9,3,4,'#dfac7f');rect(c,x+13,y+9,3,4,'#dfac7f')
 rect(c,x+6,y+4,8,5,'#eec198');rect(c,x+12,y+5,1,1,'#4d4542')
 rect(c,x+3,y+2,13,3,'#a8793f');rect(c,x+6,y,8,3,'#e1bb66');rect(c,x+1,y+4,16,2,'#efce7f')
}
function hen(c,x,y){
 rect(c,x+1,y+7,11,7,'#efd5aa');rect(c,x+9,y+3,6,8,'#fff0d3')
 rect(c,x+11,y+1,3,3,'#e86657');rect(c,x+15,y+7,2,2,'#e8ac43');rect(c,x+13,y+5,1,1,'#423d38')
 rect(c,x+5,y+13,1,2,'#a87942');rect(c,x+8,y+13,1,2,'#a87942')
}
function draw(){
 if(!state)return
 const f=state.farm,s=state.season
 const palettes=[['#82a96b','#548e58','#a8c47c'],['#69a65f','#438b53','#9dc773'],['#b5a371','#8d995a','#d2b772'],['#c3d5d5','#a1bab5','#e3e7dc']]
 if(scene.complete&&scene.naturalWidth){
  ctx.save()
  ctx.filter=['none','saturate(1.18)','sepia(.5) saturate(1.15) hue-rotate(-20deg)','grayscale(.65) saturate(.5) brightness(1.17)'][s]
  ctx.drawImage(scene,0,0,canvas.width,canvas.height)
  ctx.restore()
 }else{
 for(let y=0;y<336;y+=16)for(let x=0;x<480;x+=16)grass(ctx,x,y,palettes[s])
 for(let y=0;y<336;y+=16){pathTile(ctx,128,y);pathTile(ctx,144,y)}
 for(let x=0;x<480;x+=16){pathTile(ctx,x,256);pathTile(ctx,x,272)}
 for(let x=160;x<=352;x+=16){pathTile(ctx,x,96);pathTile(ctx,x,240)}
 pond(ctx,23,198)
 for(const [x,y] of [[4,2],[32,0],[91,7],[147,0],[176,5],[207,0],[238,8],[270,0],[301,4],[330,0],[365,2],[400,0],[444,14],[7,66],[14,102],[6,144],[30,294],[73,291],[110,300],[182,299],[235,291],[275,300],[413,295],[446,285],[447,58],[451,92]])tree(ctx,x,y,s)
 cabin(ctx,42,36);cabin(ctx,385,130,true)
 rect(ctx,381,187,77,53,'#a99465')
 for(let x=376;x<464;x+=16){fence(ctx,x,181);fence(ctx,x,237)}
 for(let y=197;y<230;y+=16){fence(ctx,376,y);fence(ctx,448,y)}
 // A deep-blue irrigation well and market stand beside the field.
 rect(ctx,362,40,26,24,'#547b75');rect(ctx,365,37,20,24,'#8a9891');rect(ctx,369,42,12,15,'#397583');rect(ctx,371,44,8,9,'#84c6c2')
 rect(ctx,357,35,5,31,'#7d583f');rect(ctx,388,35,5,31,'#7d583f');rect(ctx,355,31,40,7,'#b9774e');rect(ctx,355,30,40,3,'#dca477')
 rect(ctx,285,46,49,26,'#a5734f');rect(ctx,289,50,41,19,'#caa174')
 rect(ctx,279,39,61,12,'#efcb89');for(let x=279;x<340;x+=12)rect(ctx,x,39,6,12,'#b85f53')
 rect(ctx,291,53,7,7,'#b2ce73');rect(ctx,302,53,7,7,'#e28e68');rect(ctx,314,53,7,7,'#e6c966')
 for(let x=fieldX;x<fieldX+state.columns*16;x+=16)fence(ctx,x,82)
 for(let y=fieldY;y<fieldY+state.rows*16;y+=16){fence(ctx,fieldX-16,y);fence(ctx,fieldX+state.columns*16,y)}
 }
 for(let i=0;i<f.hens;i++)hen(ctx,388+(i%3)*18,192+Math.floor(i/3)*20)
 f.plots.forEach((plot,i)=>drawPlot(ctx,plot,fieldX+(i%state.columns)*16,fieldY+Math.floor(i/state.columns)*16,i))
 farmer(ctx,position.x-9,position.y-14)
 if(state.rain){for(let i=0;i<45;i++){const x=(i*37+7)%480,y=(i*61+13)%336;rect(ctx,x,y,1,4,'#d1e8df88')}}
}
function walkTo(i){
 cancelAnimationFrame(walking)
 const target={x:fieldX+(i%state.columns)*16+8,y:fieldY+Math.floor(i/state.columns)*16+16}
 const start={...position},time=performance.now(),duration=Math.min(350,Math.hypot(target.x-start.x,target.y-start.y)*5+80)
 function frame(now){
  const a=Math.min(1,(now-time)/duration)
  position={x:start.x+(target.x-start.x)*a,y:start.y+(target.y-start.y)*a}
  draw();if(a<1)walking=requestAnimationFrame(frame)
 }
 walking=requestAnimationFrame(frame)
}
function toolIcon(c,id){
 const p=(x,y,w,h,color)=>rect(c,x,y,w,h,color)
 if(id==='hoe'||id==='clear'){
  for(let i=3;i<13;i++)p(i,14-i,2,2,'#d0a069')
  p(10,2,5,2,'#d5dece');p(11,1,3,1,'#8aa7a2');p(13,3,2,3,'#aac2bd')
  if(id==='clear'){p(10,1,4,4,'#b9d0d0');p(9,2,2,4,'#9bbbbb')}
 }else if(id==='plant'){
  p(4,3,8,10,'#bd9058');p(5,2,6,3,'#e4b979');p(6,1,4,2,'#eed496');p(4,7,8,3,'#ebce94');p(7,7,2,3,'#73a763')
 }else if(id==='water'){
  p(3,6,8,7,'#78b4c6');p(4,7,5,4,'#9cd0d5');p(10,5,4,3,'#86b7c5');p(12,3,3,3,'#b5dbe0');p(0,5,3,6,'#8ebfca');p(1,6,1,4,'#173b47')
 }else{
  p(3,6,10,7,'#a87345');p(4,7,8,5,'#d4a86c');p(5,2,6,2,'#d9ab69');p(4,3,2,3,'#a8794f');p(10,3,2,3,'#a8794f');p(6,7,1,5,'#895b3e');p(9,7,1,5,'#895b3e')
 }
}
function cropIcon(id){
 const definition=crop(id)
 if(id==='egg')return '<span class="seedIcon">◉</span>'
 return '<span class="seedIcon"><canvas width="16" height="16" data-crop="'+definition.id+'"></canvas></span>'
}
function refreshIcons(){
 for(const node of document.querySelectorAll('[data-crop]')){
  if(node.tagName!=='CANVAS')continue
  const definition=crop(node.dataset.crop),c=node.getContext('2d')
  c.clearRect(0,0,16,16);plantArt(c,0,0,{growth:definition.days},definition)
 }
}
function selectTool(id){
 tool=id
 if(id==='plant')tab='farm'
 renderTools();renderPanel();updateTile()
}
function renderTools(){
 $('#tools').innerHTML=tools.map((item,i)=>'<button class="tool" data-tool="'+item.id+'" aria-pressed="'+(tool===item.id)+'"><canvas width="16" height="16"></canvas><b>'+item.label+'</b><small>'+item.hint+' · '+(i+1)+'</small></button>').join('')
 for(const button of $('#tools').children)toolIcon(button.firstElementChild.getContext('2d'),button.dataset.tool)
 const available=state.crops.filter(c=>c.season===state.season)
 const selector=$('#seedSelect')
 selector.innerHTML=available.map(item=>'<option value="'+item.id+'">'+item.name+' ×'+(state.farm.seeds[item.id]||0)+'</option>').join('')
 selector.value=available.some(item=>item.id===seed)?seed:available[0].id
 selector.hidden=tool!=='plant'
}
function updateTile(){
 const plot=state.farm.plots[selected]
 const current=plot.crop&&crop(plot.crop.id)
 const description=plot.debris?(plot.debris==='weed'?'杂草':'石块'):current?plot.crop.withered?'已枯萎 · 使用清理工具':current.name+' · '+(plot.crop.growth>=current.days?'成熟可收获':plot.crop.growth+'/'+current.days+' 天')+(plot.wet?' · 已浇水':''):plot.soil?'已耕土地':'未开垦草地'
 $('#tileInfo').textContent='田地 '+(Math.floor(selected/state.columns)+1)+'-'+(selected%state.columns+1)+' · '+description
}
function renderPanel(){
 const f=state.farm,available=state.crops.filter(c=>c.season===state.season)
 if(!available.some(c=>c.id===seed))seed=available[0].id
 for(const button of $('#tabs').children)button.setAttribute('aria-pressed',String(button.dataset.tab===tab))
 if(tab==='farm'){
  const planted=f.plots.filter(p=>p.crop&&!p.crop.withered)
  const grown=planted.filter(p=>p.crop.growth>=crop(p.crop.id).days).length
  const dry=planted.filter(p=>!p.wet&&p.crop.growth<crop(p.crop.id).days).length
  $('#panel').innerHTML='<h2 class="panelTitle">今日农事</h2><p class="muted">农田共有 '+f.plots.length+' 格，可长期扩展经营。</p><div class="dailyList">'+
   '<div class="dailyLine"><span>正在生长</span><b>'+planted.length+' 株</b></div><div class="dailyLine '+(!dry?'done':'')+'"><span>需要浇水</span><b>'+dry+' 株</b></div><div class="dailyLine '+(grown?'done':'')+'"><span>可以收获</span><b>'+grown+' 株</b></div></div>'+
   '<h3>当季种子</h3><div class="seedList">'+available.map(c=>'<button class="seed" data-seed="'+c.id+'" aria-pressed="'+(seed===c.id)+'">'+cropIcon(c.id)+'<div><b>'+c.name+'</b><small>'+c.days+' 天成熟'+(c.regrow?' · '+c.regrow+' 天再生':'')+'</small></div><strong>× '+(f.seeds[c.id]||0)+'</strong></button>').join('')+'</div>'+
   '<div class="panelSection"><h3>经营记录</h3><ul class="logList">'+f.logs.slice(0,6).map(line=>'<li>'+line+'</li>').join('')+'</ul></div>'
 }else if(tab==='shop'){
  $('#panel').innerHTML='<h2 class="panelTitle">种子商店</h2><p class="muted">当季剩余 '+(28-state.seasonDay+1)+' 天。合理安排生长周期。</p><div class="shopRows">'+available.map(c=>'<div class="item">'+cropIcon(c.id)+'<div><b>'+c.name+'</b><small>'+c.days+' 天成熟 · 售 '+c.value+' 金币</small></div><strong>'+c.seed+' / 份</strong><div class="buttonGroup"><button class="buy" data-buy="'+c.id+'" data-count="1">购买 1</button><button class="buy" data-buy="'+c.id+'" data-count="5">购买 5</button></div></div>').join('')+'</div>'+
   '<div class="panelSection"><h3>农具工坊</h3><p class="muted">升级洒水壶可降低每次浇水消耗。当前等级 '+(f.tool+1)+'</p><button class="buy" data-action="upgrade" '+(f.tool>=2?'disabled':'')+'>'+(f.tool>=2?'已满级':'升级 · '+[280,650][f.tool]+' 金币')+'</button></div>'
 }else if(tab==='bag'){
  const items=Object.entries(f.goods).filter(([,n])=>n>0)
  $('#panel').innerHTML='<h2 class="panelTitle">仓库与出售</h2><p class="muted">收获的作物和鸡蛋会储存在这里。</p><div class="shopRows">'+(items.length?items.map(([id,n])=>{
   const c=id==='egg'?{name:'鸡蛋',value:45}:crop(id)
   return '<div class="item">'+cropIcon(id)+'<div><b>'+c.name+'</b><small>库存 '+n+' · '+c.value+' 金币/份</small></div><button class="sell" data-sell="'+id+'" data-count="1">出售 1</button><button class="sell" data-sell="'+id+'" data-count="all">全部</button></div>'
  }).join(''):'<p class="muted">还没有可出售的物品。成熟后使用收获篮收获。</p>')+'</div><div class="panelSection"><p class="muted">累计收获 '+f.harvested+' 份 · 农耕经验 '+f.xp+'</p></div>'
 }else{
  $('#panel').innerHTML='<h2 class="panelTitle">青瓦鸡舍</h2><p class="muted">每天喂饲料，休息后获得鸡蛋。</p><div class="dailyList"><div class="dailyLine"><span>母鸡</span><b>'+f.hens+' / 6</b></div><div class="dailyLine"><span>库存饲料</span><b>'+f.feed+' 份</b></div><div class="dailyLine"><span>今日已喂养</span><b>'+f.fed+' / '+f.hens+'</b></div></div><div class="shopRows"><button class="buy" data-action="buyHen" '+(f.hens>=6?'disabled':'')+'>购入母鸡 · 180 金币</button><button class="buy" data-action="buyFeed">购买 5 份饲料 · 20 金币</button><button class="primary" data-action="feed" '+(f.hens<=f.fed?'disabled':'')+'>喂养母鸡</button></div>'
 }
 refreshIcons()
}
function render(){
 const f=state.farm
 $('.farmShell').hidden=false;$('#loading').hidden=true
 $('#account').textContent=state.user.name
 $('#date').textContent='第 '+state.year+' 年 '+state.seasons[state.season]+'季 '+String(state.seasonDay).padStart(2,'0')+' 日'
 $('#weather').textContent=state.rain?'雨水 · 自动浇水':'晴朗'
 $('#gold').textContent=number(f.gold)+' 金币'
 $('#energyText').textContent=f.energy+'/'+state.maxEnergy
 $('#energyFill').style.width=f.energy/state.maxEnergy*100+'%'
 $('#level').textContent='Lv. '+(1+Math.floor(f.xp/50))
 renderTools();renderPanel();updateTile();draw()
}
function operate(){
 if(!state||working)return
 request(tool,{tile:selected,...(tool==='plant'?{crop:seed}:{})})
}
function locate(event){
 const box=canvas.getBoundingClientRect(),x=(event.clientX-box.left)*canvas.width/box.width,y=(event.clientY-box.top)*canvas.height/box.height
 const col=Math.floor((x-fieldX)/tileSize),row=Math.floor((y-fieldY)/tileSize)
 if(row<0||col<0||row>=state.rows||col>=state.columns){
  if(x>=278&&x<=343&&y>=26&&y<=85){tab='shop';renderPanel()}
  else if(x>=370&&y>=114&&y<=240){tab='coop';renderPanel()}
  else if(x>=365&&x<=423&&y<90)selectTool('water')
  else if(x>=30&&x<=145&&y<105){tab='farm';renderPanel();toast('回到农舍，点击休息进入下一天')}
  return
 }
 selected=row*state.columns+col;updateTile();walkTo(selected);operate()
}
canvas.addEventListener('click',event=>{if(state)locate(event)})
document.addEventListener('keydown',event=>{
 if(!state||event.target.matches('button,input,select,a,textarea'))return
 if(/^[1-5]$/.test(event.key)){event.preventDefault();selectTool(tools[Number(event.key)-1].id);return}
 let x=selected%state.columns,y=Math.floor(selected/state.columns)
 const movement={ArrowUp:[0,-1],w:[0,-1],W:[0,-1],ArrowDown:[0,1],s:[0,1],S:[0,1],ArrowLeft:[-1,0],a:[-1,0],A:[-1,0],ArrowRight:[1,0],d:[1,0],D:[1,0]}[event.key]
 if(movement){
  event.preventDefault()
  x=Math.max(0,Math.min(state.columns-1,x+movement[0]));y=Math.max(0,Math.min(state.rows-1,y+movement[1]))
  selected=y*state.columns+x;updateTile();walkTo(selected)
 }else if(event.code==='Space'){event.preventDefault();operate()}
})
$('#tools').addEventListener('click',event=>{
 const button=event.target.closest('[data-tool]');if(button)selectTool(button.dataset.tool)
})
$('#tabs').addEventListener('click',event=>{
 const button=event.target.closest('[data-tab]');if(button){tab=button.dataset.tab;renderPanel()}
})
$('#panel').addEventListener('click',event=>{
 const button=event.target.closest('button')
 if(!button)return
 const data=button.dataset
 if(data.seed){seed=data.seed;selectTool('plant')}
 else if(data.buy)request('buySeed',{crop:data.buy,count:Number(data.count)})
 else if(data.sell)request('sell',{item:data.sell,count:data.count==='all'?'all':Number(data.count)})
 else if(data.action)request(data.action)
})
$('#sleep').onclick=()=>request('sleep')
$('#quickSleep').onclick=()=>request('sleep')
$('#seedSelect').onchange=event=>{seed=event.target.value;renderPanel()}
$('#zoom').onclick=()=>{
 const active=$('#mapViewport').classList.toggle('zoomed')
 $('#zoom').textContent=active?'缩小地图':'放大地图'
 centerMap()
}
function centerMap(){
 const map=$('#mapViewport')
 map.scrollLeft=Math.max(0,(map.scrollWidth-map.clientWidth)/2)
 map.scrollTop=Math.max(0,(map.scrollHeight-map.clientHeight)/2)
}
window.addEventListener('resize',centerMap)
request().then(centerMap)
