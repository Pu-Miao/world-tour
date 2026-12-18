'use strict'
const $=selector=>document.querySelector(selector)
const canvas=$('#world'),ctx=canvas.getContext('2d')
ctx.imageSmoothingEnabled=false
const scene=new Image()
scene.onload=()=>draw()
scene.src='/farm/map.png'
const forestScene=new Image(),mineScene=new Image()
forestScene.onload=mineScene.onload=()=>draw()
const tileSize=16,fieldX=160,fieldY=112
const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)')
const {options:lookOptions,defaultLook,draw:drawCharacter,vectors}=FarmCharacter
const tools=[
 {id:'hoe',label:'锄头',hint:'耕地',cost:2},
 {id:'plant',label:'种子',hint:'播种',cost:1},
 {id:'water',label:'洒水壶',hint:'浇水',cost:3},
 {id:'harvest',label:'收获篮',hint:'收获',cost:1},
 {id:'clear',label:'清理',hint:'除草',cost:2},
 {id:'axe',label:'斧头',hint:'砍伐',cost:4},
 {id:'pick',label:'矿镐',hint:'采矿',cost:4}
]
let state,tool='hoe',tab='farm',seed='radish',selected=28,nodeSelected=0,area='farm',depth=0,working=false,toastTimer
let position={x:fieldX+4*tileSize+8,y:fieldY+3*tileSize+8},facing='south',step=0,swing=null,effect=null
let placing=false,hoverTile=null
let motion=0,cancelWalk,actionBusy=false
const number=n=>n.toLocaleString('zh-CN')
const crop=id=>state.crops.find(item=>item.id===id)
const rect=(c,x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(Math.round(x),Math.round(y),w,h)}
const hash=(x,y)=>((Math.imul(x+17,13337)^Math.imul(y+37,113693))>>>0)%97
function toast(text){
 clearTimeout(toastTimer);$('#toast').textContent=text
 toastTimer=setTimeout(()=>$('#toast').textContent='',3200)
}
async function request(action='state',args={},fromTool=false){
 if(working||(actionBusy&&!fromTool))return false
 working=true
 try{
  const response=await fetch('/api',{method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(8000),body:JSON.stringify({op:'farm',action,rev:state?.farm.rev,...args})})
  const data=await response.json()
  if(data.error){
   if(data.error.includes('请先登录')){location.replace('/');return false}
   toast(data.error)
   if(data.error.includes('农场已更新')){working=false;await request('state',{},true);toast(data.error)}
   return false
  }
  state=data
  AccountPanel.setUser(data.user)
  if(action==='sleep'){
   placing=false
   const report=state.farm.report
   toast('今晨成熟 '+report.ripe+' 株 · 新入库 '+report.output.length+' 批 · 昨日收支 '+report.net+' 金币')
  }else if(action!=='state')toast(state.farm.logs[0])
  render()
  return true
 }catch{toast('连接异常，请稍后重试');return false}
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
 if(state.covered.includes(index))rect(c,x+1,y+1,14,14,'#40bcdc38')
 if(plot.sprinkler){
  rect(c,x+3,y+10,10,4,'#393747')
  rect(c,x+5,y+5,6,8,'#477389')
  rect(c,x+6,y+5,2,7,'#90e2fa')
  rect(c,x+1,y+3,14,4,'#763f34')
  rect(c,x+2,y+3,12,2,'#ffbf68')
  rect(c,x+6,y+1,4,3,'#e8faff')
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
function drawPlayer(){
 drawCharacter(ctx,position.x,position.y,{look:state.farm.appearance||defaultLook,facing,step,swing})
 if(!effect)return
 const {x,y,progress:p,tool:kind}=effect
 const tint={water:'#99e3ee',plant:'#d6e29a',harvest:'#ffe1a0',axe:'#e2af72',pick:'#d2dfeb',clear:'#acc975',hoe:'#e5b078'}[kind]
 ctx.save()
 ctx.globalAlpha=1-p
 for(let i=0;i<8;i++){
  const angle=i*Math.PI/4,reach=3+(7+(i%3)*2)*p
  rect(ctx,x+Math.cos(angle)*reach,y+Math.sin(angle)*reach-9*Math.sin(Math.PI*p),2,i%2===0?3:2,tint)
 }
 ctx.restore()
}
function hen(c,x,y){
 rect(c,x+1,y+7,11,7,'#efd5aa');rect(c,x+9,y+3,6,8,'#fff0d3')
 rect(c,x+11,y+1,3,3,'#e86657');rect(c,x+15,y+7,2,2,'#e8ac43');rect(c,x+13,y+5,1,1,'#423d38')
 rect(c,x+5,y+13,1,2,'#a87942');rect(c,x+8,y+13,1,2,'#a87942')
}
function livestock(c,x,y,id){
 if(id==='hen'||id==='duck'){
  hen(c,x,y)
  if(id==='duck'){rect(c,x+9,y+3,6,8,'#9cbda7');rect(c,x+11,y+1,3,3,'#9cbda7')}
  return
 }
 const wool=id==='sheep'
 rect(c,x+1,y+4,22,12,wool?'#f0e3d1':'#b68662')
 rect(c,x+4,y+2,17,12,wool?'#fff0df':'#e4c8aa')
 rect(c,x+19,y+4,9,10,wool?'#6c645a':'#c5a17d')
 rect(c,x+25,y+7,4,5,'#dfad9c');rect(c,x+22,y+6,2,2,'#402f28')
 rect(c,x+4,y+15,3,6,'#5b4b42');rect(c,x+17,y+15,3,6,'#5b4b42')
 if(!wool){rect(c,x+6,y+4,6,6,'#5b4b42');rect(c,x+15,y+9,5,5,'#5b4b42')}
}
// Keep each hit box separate but vary the silhouettes and paths between nodes.
const nodePosition=i=>({
 x:108+(i%4)*88+[0,9,-8,4,-7,12,-5,0,10,-6,10,-10][i],
 y:82+Math.floor(i/4)*73+[0,-5,7,2,6,4,-1,-3,4,9,2,-3][i]
})
function nodeOutline(c,x,y,w,h){
 const color='#ffe28d'
 rect(c,x,y,6,2,color);rect(c,x,y,2,6,color);rect(c,x+w-6,y,6,2,color);rect(c,x+w-2,y,2,6,color)
 rect(c,x,y+h-6,2,6,color);rect(c,x,y+h-2,6,2,color);rect(c,x+w-2,y+h-6,2,6,color);rect(c,x+w-6,y+h-2,6,2,color)
}
function drawOre(c,x,y,kind){
 const tint=state.materials[kind].color
 const vein=kind!=='stone'
 rect(c,x-17,y+9,34,5,'#342235aa')
 for(const [dx,dy,size] of [[-14,0,10],[0,-4,14],[-9,-10,17]]){
  const left=x+dx,top=y+dy
  rect(c,left+2,top-2,size-4,size+4,'#3a3040')
  rect(c,left,top,size,size,'#3a3040')
  rect(c,left+2,top,size-4,size,'#65606b')
  rect(c,left+2,top+2,size-2,size-5,'#817f87')
  rect(c,left+2,top,size-6,4,'#c4b9a6')
  rect(c,left+4,top-1,size-8,2,'#f0d7ae')
  if(vein){
   rect(c,left+4,top+3,4,6,'#573e45')
   rect(c,left+5,top+2,4,5,tint)
   rect(c,left+6,top+1,2,2,'#fff5d5')
  }
 }
 if(vein){
  rect(c,x+9,y-11,1,7,'#fff3be')
  rect(c,x+7,y-8,5,1,'#ffeda3')
 }
}
function drawWoodlandTree(c,x,y,kind){
 const pine=kind===0
 const palette=kind===2?['#662e2e','#ac512e','#dc7c32','#f8bf53','#ffee94']:
  pine?['#183f3b','#1d6252','#31855b','#7eb753','#bdd97a']:
  ['#344b2b','#547729','#7cab37','#bbd950','#f3ec91']
 rect(c,x-17,y+10,34,5,'#26351f70')
 rect(c,x-5,y-7,10,22,'#492d2b')
 rect(c,x-3,y-5,6,19,'#915234')
 rect(c,x-3,y+5,2,8,'#d88c48')
 for(const sign of [-1,1])rect(c,x+sign*6-2,y+12,5,3,'#633622')
 for(let row=0;row<35;row++){
  const radius=pine?Math.floor(3+row*.46+row%9*.5):Math.round(19*Math.sqrt(1-((row-17)/18)**2))
  for(let dx=-radius;dx<=radius;dx++){
   const cluster=hash(Math.floor((dx+40)/4),Math.floor((row+dx*.4)/4))
   const edge=Math.abs(dx)>=radius-1
   const shade=Math.floor(2.6-row/20-dx/21+cluster/54+hash(dx,row)/140)
   rect(c,x+dx,y-29+row,1,1,palette[edge?0:Math.max(0,Math.min(4,shade))])
  }
 }
}
function drawResourceArea(){
 const f=state.farm,forest=area==='forest',background=forest?forestScene:mineScene
 if(background.complete&&background.naturalWidth)ctx.drawImage(background,0,0,480,336)
 else for(let y=0;y<336;y+=16)for(let x=0;x<480;x+=16){
  if(forest)grass(ctx,x,y,['#779e64','#548550','#a5ba71'])
  else{rect(ctx,x,y,16,16,hash(x,y)>50?'#555c60':'#5d6260');if(hash(x,y)<18)rect(ctx,x+4,y+7,4,2,'#777971')}
 }
 const nodes=forest?f.forest:f.mines[depth]
 nodes.forEach((node,i)=>{
  const {x,y}=nodePosition(i)
  if(node.hp){
   if(forest){
    drawWoodlandTree(ctx,x,y,node.kind)
   }else drawOre(ctx,x,y,node.kind)
   const max=forest?state.trees[node.kind].hp:depth+2+(node.kind==='goldOre'?1:0)
   rect(ctx,x-15,y+19,30,3,'#22343a');rect(ctx,x-14,y+20,Math.round(28*node.hp/max),1,'#e9c76b')
  }else if(forest){
   rect(ctx,x-8,y+1,16,11,'#79543c');rect(ctx,x-6,y,12,3,'#dbad74');rect(ctx,x-2,y,4,2,'#f4cc8a')
   if(node.ready-state.farm.day<=1)weed(ctx,x-7,y-13)
  }else{
   rect(ctx,x-11,y+6,22,5,'#343c40');rect(ctx,x-7,y+2,12,4,'#6c716c')
  }
  if(i===nodeSelected)nodeOutline(ctx,x-25,y-31,50,57)
 })
 drawPlayer()
}
function draw(){
 if(!state)return
 if(area!=='farm'){drawResourceArea();return}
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
 if(f.house>1){
  const width=13+(f.house-1)*8
  rect(ctx,128,57,width,25,'#b98154');rect(ctx,126,53,width+4,7,'#a54b42')
  rect(ctx,128,51,width,3,'#df7855');rect(ctx,132,63,8,11,'#87b7ba')
  if(f.house>=3)rect(ctx,144,63,8,11,'#87b7ba')
 }
 const birds=[...Array(f.animals.hen).fill('hen'),...Array(f.animals.duck).fill('duck')]
 birds.forEach((id,i)=>livestock(ctx,380+(i%5)*15,188+Math.floor(i/5)*13,id))
 if(f.barn){
  cabin(ctx,372,260,true)
  const herd=[...Array(f.animals.cow).fill('cow'),...Array(f.animals.sheep).fill('sheep')]
  herd.forEach((id,i)=>livestock(ctx,307+(i%5)*25,290+Math.floor(i/5)*17,id))
 }
 f.plots.forEach((plot,i)=>drawPlot(ctx,plot,fieldX+(i%state.columns)*16,fieldY+Math.floor(i/state.columns)*16,i))
 if(placing||tool==='water'){
  const center=hoverTile??selected
  const range=wateringArea(center,placing?2:f.tool,state.columns,state.rows)
  for(const tile of range){
   const left=fieldX+tile%state.columns*tileSize
   const top=fieldY+Math.floor(tile/state.columns)*tileSize
   rect(ctx,left,top,tileSize,tileSize,placing?'#ffdf6f66':'#4bb8ff66')
   nodeOutline(ctx,left,top,15,15)
  }
 }
 drawPlayer()
 if(f.greenhouse){
  rect(ctx,fieldX-4,fieldY-5,200,3,'#fff2a4')
  for(const edge of [fieldX-4,fieldX+194])rect(ctx,edge,fieldY-3,2,132,'#cef4ec')
 }
 if(state.rain){for(let i=0;i<45;i++){const x=(i*37+7)%480,y=(i*61+13)%336;rect(ctx,x,y,1,4,'#d1e8df88')}}
}
function pointAt(index){
 if(area!=='farm')return nodePosition(index)
 return {x:fieldX+(index%state.columns+.5)*tileSize,y:fieldY+(Math.floor(index/state.columns)+.5)*tileSize}
}
function direction(dx,dy){
 if(Math.abs(dx)>Math.abs(dy))return dx<0?'west':'east'
 return dy<0?'north':'south'
}
function keepVisible(point){
 const map=$('#mapViewport'),box=canvas.getBoundingClientRect(),viewport=map.getBoundingClientRect()
 const x=box.left-viewport.left+point.x*box.width/canvas.width
 const y=box.top-viewport.top+point.y*box.height/canvas.height
 if(x<32||x>map.clientWidth-32)map.scrollLeft+=x-map.clientWidth/2
 if(y<28||y>map.clientHeight-28)map.scrollTop+=y-map.clientHeight/2
}
function walkTo(target){
 cancelWalk?.()
 const start={...position},dx=target.x-start.x,dy=target.y-start.y
 const distance=Math.hypot(dx,dy)
 if(distance>0.5)facing=direction(dx,dy)
 if(distance<=0.5||reduceMotion.matches){position=target;step=0;draw();return Promise.resolve(true)}
 const begin=performance.now(),duration=Math.min(560,Math.max(100,distance*4))
 return new Promise(resolve=>{
  cancelWalk=()=>{
   cancelAnimationFrame(motion);cancelWalk=null;step=0;resolve(false)
  }
  function frame(now){
   const elapsed=now-begin,p=Math.min(1,elapsed/duration)
   position={x:start.x+dx*p,y:start.y+dy*p}
   step=p<1?[1,0,-1,0][Math.floor(elapsed/73)%4]:0
   draw()
   if(p<1)motion=requestAnimationFrame(frame)
   else{cancelWalk=null;resolve(true)}
  }
  motion=requestAnimationFrame(frame)
 })
}
function animate(duration,frame){
 if(reduceMotion.matches){frame(1);return Promise.resolve()}
 const begin=performance.now()
 return new Promise(resolve=>{
  function paint(now){
   const progress=Math.min(1,(now-begin)/duration)
   frame(progress)
   if(progress<1)requestAnimationFrame(paint)
   else resolve()
  }
  requestAnimationFrame(paint)
 })
}
function toolIcon(c,id){
 const p=(x,y,w,h,color)=>rect(c,x,y,w,h,color)
 if(['hoe','clear','axe','pick'].includes(id)){
  for(let i=3;i<13;i++)p(i,14-i,2,2,'#d0a069')
  p(10,2,5,2,'#d5dece');p(11,1,3,1,'#8aa7a2');p(13,3,2,3,'#aac2bd')
  if(id==='clear'||id==='axe'){p(10,1,4,4,'#b9d0d0');p(9,2,2,4,'#9bbbbb')}
  if(id==='pick'){p(6,1,8,2,'#c4a18a');p(5,3,2,3,'#869da2');p(13,3,2,3,'#869da2')}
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
 if(!definition)return '<span class="seedIcon"><canvas width="16" height="16" data-item-icon="'+id+'"></canvas></span>'
 return '<span class="seedIcon"><canvas width="16" height="16" data-crop="'+definition.id+'"></canvas></span>'
}
function refreshIcons(){
 for(const node of document.querySelectorAll('[data-crop]')){
  if(node.tagName!=='CANVAS')continue
  const definition=crop(node.dataset.crop),c=node.getContext('2d')
  c.clearRect(0,0,16,16);plantArt(c,0,0,{growth:definition.days},definition)
 }
 for(const node of document.querySelectorAll('[data-item-icon]')){
  const c=node.getContext('2d'),id=node.dataset.itemIcon
  c.clearRect(0,0,16,16)
  if(state.materials[id]){
   const tint=state.materials[id].color
   rect(c,2,7,12,7,tint);rect(c,4,4,8,3,tint);rect(c,5,4,5,1,'#e7dec3')
  }else{
   rect(c,4,5,8,9,id==='milk'?'#fff0cc':id==='wool'?'#ead3b7':'#f3dfb0')
   rect(c,6,2,4,4,'#d4d8c4');rect(c,5,6,2,3,'#fff9e1')
  }
 }
}
function changeArea(next){
 if(!state||actionBusy||working)return
 hoverTile=null
 placing=false
 area=next
 if(area==='forest'&&!forestScene.src)forestScene.src='/farm/forest.png'
 if(area==='mine'&&!mineScene.src)mineScene.src='/farm/mine.png'
 tool=area==='farm'?'hoe':area==='forest'?'axe':'pick'
 if(area==='farm'){tab='farm';selected=28;position={x:fieldX+72,y:fieldY+56}}
 else{tab='resource';nodeSelected=0;position={x:88,y:100}}
 cancelWalk?.()
 facing='south'
 render()
 centerMap()
}
function selectTool(id){
 if(actionBusy||working)return
 if(id==='axe'&&area!=='forest'){changeArea('forest');return}
 if(id==='pick'&&area!=='mine'){changeArea('mine');return}
 placing=false
 tool=id
 if(id==='plant')tab='farm'
 renderTools();renderPanel();updateTile();draw()
}
function renderTools(){
 const list=area==='farm'?tools.slice(0,5):tools.slice(5)
 const f=state.farm
 const costs={water:Math.max(1,3-f.tool),axe:Math.max(2,4-f.axe),pick:Math.max(2,4-f.pick)}
 $('#tools').classList.toggle('resourceTools',area!=='farm')
 $('#tools').innerHTML=list.map((item,i)=>{
  const cost=costs[item.id]??item.cost,description=item.hint+' · '+cost+' 点体力'
  return '<button class="tool" data-tool="'+item.id+'" aria-pressed="'+(tool===item.id)+'" title="'+description+'"><canvas width="16" height="16" aria-hidden="true"></canvas><b>'+item.label+'</b><small>'+description+' · '+(i+1)+' 键</small></button>'
 }).join('')
 for(const button of $('#tools').children)toolIcon(button.firstElementChild.getContext('2d'),button.dataset.tool)
 const available=state.crops.filter(c=>state.farm.greenhouse||c.season===state.season)
 const selector=$('#seedSelect')
 selector.innerHTML=available.map(item=>'<option value="'+item.id+'">'+item.name+' ×'+(state.farm.seeds[item.id]||0)+'</option>').join('')
 selector.value=available.some(item=>item.id===seed)?seed:available[0].id
 selector.hidden=placing||area!=='farm'||tool!=='plant'
}
function updateTile(){
 const f=state.farm
 const actions=$('#fieldActions')
 actions.replaceChildren()
 if(area==='farm'){
  if(placing){
   actions.innerHTML='<span>点击空地安装喷灌器</span><button data-stop>取消安装</button>'
  }else if(f.plots[selected].sprinkler){
   actions.innerHTML='<span>每天清晨浇灌周围八格</span><button data-pack>收回喷灌器</button>'
  }else{
   const target=f.plots[selected]
   const mature=target.crop&&target.crop.growth>=crop(target.crop.id).days
   const best=target.debris||target.crop?.withered?'clear':!target.soil?'hoe':!target.crop?'plant':mature?'harvest':!target.wet?'water':null
   const fieldLabel=tool==='water'?'洒水壶 · '+['单格','横向三格','九宫格'][f.tool]:(f.greenhouse?'四季温室':'露天农田')+' · 喷灌覆盖 '+(state.covered.length-f.plots.filter(p=>p.sprinkler).length)+' 格'
   actions.innerHTML='<span>'+fieldLabel+'</span>'+
    (best?'<button data-use="'+best+'">'+tools.find(t=>t.id===best).hint+'此格</button>':'<span>已浇水</span>')
  }
 }else if(area==='forest'&&!f.forest[nodeSelected].hp&&!f.forest[nodeSelected].replanted){
  actions.innerHTML='<span>补种 · 纤维 1</span>'+state.trees.map((tree,i)=>
   '<button data-sapling="'+i+'" '+(tree.level>f.axe?'disabled':'')+'>'+tree.name+'</button>').join('')
 }else{
  const mining=area==='mine'
  const resource=mining?f.mines[depth][nodeSelected]:f.forest[nodeSelected]
  const cost=Math.max(2,4-(mining?f.pick:f.axe))
  actions.innerHTML='<span>'+(mining?'击碎后震裂相邻同类矿石':'每伐五棵得三份纤维')+'</span>'+
   '<button data-strike '+(!resource.hp?'disabled':'')+'>'+(mining?'开采':'砍伐')+' · '+cost+' 体力</button>'
 }
 if(area!=='farm'){
  const node=area==='forest'?state.farm.forest[nodeSelected]:state.farm.mines[depth][nodeSelected]
  const name=area==='forest'?state.trees[node.kind].name:state.materials[node.kind].name
  $('#tileInfo').textContent=name+' · '+(node.hp?'剩余耐久 '+node.hp:area==='forest'?'恢复倒计时 '+Math.max(0,node.ready-state.farm.day)+' 天':'已采完，明日刷新')
  return
 }
 const plot=state.farm.plots[selected]
 const current=plot.crop&&crop(plot.crop.id)
 const description=plot.sprinkler?'喷灌器':plot.debris?(plot.debris==='weed'?'杂草':'石块'):current?plot.crop.withered?'已枯萎 · 使用清理工具':current.name+' · '+(plot.crop.growth>=current.days?'成熟可收获':plot.crop.growth+'/'+current.days+' 天')+(plot.wet?' · 已浇水':''):plot.soil?'已耕土地':'未开垦草地'
 $('#tileInfo').textContent='田地 '+(Math.floor(selected/state.columns)+1)+'-'+(selected%state.columns+1)+' · '+description
}
function priceChips(price){
 const f=state.farm
 return '<div class="costList">'+Object.entries(price).map(([id,n])=>{
  const held=id==='gold'?f.gold:(f.materials[id]||0),name=id==='gold'?'金币':state.materials[id].name
  return '<span class="costChip '+(held<n?'short':'')+'">'+name+' '+number(held)+' / '+n+'</span>'
 }).join('')+'</div>'
}
function affordable(price){
 return Object.entries(price).every(([id,n])=>(id==='gold'?state.farm.gold:(state.farm.materials[id]||0))>=n)
}
function resourceList(){
 return '<div class="dailyList">'+Object.entries(state.materials).map(([id,item])=>'<div class="dailyLine"><span>'+item.name+'</span><b>'+number(state.farm.materials[id]||0)+'</b></div>').join('')+'</div>'
}
function renderPanel(){
 const f=state.farm,available=state.crops.filter(c=>state.farm.greenhouse||c.season===state.season)
 if(!available.some(c=>c.id===seed))seed=available[0].id
 for(const button of $('#tabs').children)button.setAttribute('aria-pressed',String(button.dataset.tab===tab))
 if(tab==='orders'){
  $('#panel').innerHTML='<h2 class="panelTitle">山谷订单</h2><p class="muted">本周还剩 '+(7-(f.day-1)%7)+' 天 · 累计交付 '+f.ordersDone+' 单</p>'+
   state.orders.map(order=>{
    const held=f.goods[order.id]||f.materials[order.id]||0
    return '<article class="buildCard"><h3>'+order.buyer+' · '+order.name+'</h3>'+
     '<p>交付 '+order.count+' 份，获得 '+order.reward+' 金币</p>'+
     '<progress value="'+(order.done?order.count:held)+'" max="'+order.count+'"></progress>'+
     '<button class="buy" data-deliver="'+order.id+'" '+(order.done||held<order.count?'disabled':'')+'>'+
     (order.done?'已交付':'交付 · 库存 '+held+' / '+order.count)+'</button></article>'
   }).join('')
 }else if(tab==='workshop'){
  const notes={
   sprinkler:'占地一格，次日清晨自动浇灌周围八格。可收回重放。',
   station:'每天加工一份作物或动物产物，次日入库。最多四台。',
   greenhouse:'全田全年种植，换季保留作物，商店开放四季种子。'
  }
  const availableItems=Object.entries(f.goods).filter(([id,n])=>n>0&&state.products['artisan_'+id])
  const jobs=f.processing.map(id=>state.products[id].name).join('、')
  $('#panel').innerHTML='<h2 class="panelTitle">设备加工</h2>'+
   (f.stations?'<div class="buildCard"><h3>加工台 '+f.processing.length+' / '+f.stations+'</h3>'+
    '<p class="muted">'+(jobs?'明早入库 · '+jobs:'选择一份原料')+'</p>'+
    (availableItems.length?availableItems.map(([id,n])=>{
     const result=state.products['artisan_'+id]
     return '<button class="buy" data-process="'+id+'" '+(f.processing.length>=f.stations?'disabled':'')+'>'+
      (crop(id)||state.products[id]).name+' ×'+n+' → '+result.name+' · 售 '+result.value+'</button>'
    }).join(''):'<small>先收获作物或喂养动物</small>')+'</div>':'')+
   Object.entries(state.equipment).map(([id,item])=>{
    const placed=id==='greenhouse'&&f.greenhouse||id==='station'&&f.stations>=4
    const spare=id==='sprinkler'&&f.spareSprinklers
    return '<article class="buildCard"><h3>'+item.name+'</h3><p class="muted">'+notes[id]+'</p>'+
     (placed?'<strong>已建成</strong>':(spare?'<p>可用 '+spare+' 台</p>':priceChips(item.price))+
     '<button class="buy" data-machine="'+id+'" '+(!spare&&!affordable(item.price)?'disabled':'')+'>'+
     (id==='sprinkler'?'选择安装位置':'建造'+item.name)+'</button>')+'</article>'
   }).join('')
 }else if(tab==='farm'){
  const planted=f.plots.filter(p=>p.crop&&!p.crop.withered)
  const grown=planted.filter(p=>p.crop.growth>=crop(p.crop.id).days).length
  const dry=planted.filter(p=>!p.wet&&p.crop.growth<crop(p.crop.id).days).length
  $('#panel').innerHTML='<h2 class="panelTitle">今日农事</h2><p class="muted">'+(f.greenhouse?'温室已启用 · 全年可种':'距换季还有 '+(29-state.seasonDay)+' 天')+'。</p><div class="dailyList">'+
   '<div class="dailyLine"><span>正在生长</span><b>'+(planted.length-grown)+' 株</b></div><div class="dailyLine '+(!dry?'done':'')+'"><span>需要浇水</span><b>'+dry+' 株</b></div><div class="dailyLine '+(grown?'done':'')+'"><span>可以收获</span><b>'+grown+' 株</b></div></div>'+
   '<h3>'+(f.greenhouse?'四季种子':'当季种子')+'</h3><div class="seedList">'+available.map(c=>'<button class="seed" data-seed="'+c.id+'" aria-pressed="'+(seed===c.id)+'">'+cropIcon(c.id)+'<div><b>'+c.name+'</b><small>'+c.days+' 天成熟'+(c.regrow?' · '+c.regrow+' 天再生':'')+'</small></div><strong>× '+(f.seeds[c.id]||0)+'</strong></button>').join('')+'</div>'+
   '<div class="panelSection"><h3>经营记录</h3><ul class="logList">'+f.logs.slice(0,6).map(line=>'<li>'+line+'</li>').join('')+'</ul></div>'
 }else if(tab==='shop'){
  $('#panel').innerHTML='<h2 class="panelTitle">种子商店</h2><p class="muted">'+(f.greenhouse?'四季种子均可购买':'换季前还可生长 '+(28-state.seasonDay)+' 天')+'。</p><div class="shopRows">'+available.map(c=>'<div class="item">'+cropIcon(c.id)+'<div><b>'+c.name+'</b><small>'+c.days+' 天成熟 · 售 '+c.value+' 金币</small></div><strong>'+c.seed+' / 份</strong><div class="buttonGroup"><button class="buy" data-buy="'+c.id+'" data-count="1">购买 1</button><button class="buy" data-buy="'+c.id+'" data-count="5">购买 5</button></div></div>').join('')+'</div>'+
   '<div class="panelSection"><h3>农具与建筑</h3><p class="muted">木材和矿石可用于建造、扩建及农具升级。</p><button class="buy" data-tab-link="build">前往建造工坊</button></div>'
 }else if(tab==='bag'){
  const items=Object.entries(f.goods).filter(([,n])=>n>0)
  $('#panel').innerHTML='<h2 class="panelTitle">仓库与出售</h2><p class="muted">作物、动物产物及采集材料都可以存放。</p><div class="shopRows">'+(items.length?items.map(([id,n])=>{
   const c=state.products[id]||crop(id)
   return '<div class="item">'+cropIcon(id)+'<div><b>'+c.name+'</b><small>库存 '+n+' · '+c.value+' 金币/份</small></div><button class="sell" data-sell="'+id+'" data-count="1">出售 1</button><button class="sell" data-sell="'+id+'" data-count="all">全部</button>'+(crop(id)?'<button class="buy" data-eat="'+id+'">食用 · 体力 +'+(10+2*c.days)+'</button>':'')+'</div>'
  }).join(''):'<p class="muted">还没有农产品。</p>')+'</div><div class="panelSection"><h3>建设材料</h3><div class="shopRows">'+Object.entries(state.materials).map(([id,m])=>'<div class="item">'+cropIcon(id)+'<div><b>'+m.name+'</b><small>库存 '+(f.materials[id]||0)+' · '+m.value+' 金币/份</small></div><button class="sell" data-sell="'+id+'" data-count="1" '+(!f.materials[id]?'disabled':'')+'>出售 1</button></div>').join('')+'</div></div><p class="muted">累计收获 '+f.harvested+' 份 · 农耕经验 '+f.xp+'</p>'
 }else if(tab==='coop'){
  $('#panel').innerHTML='<h2 class="panelTitle">青瓦养殖场</h2><p class="muted">动物喂饲后在次日产出，扩建禽舍与畜舍可解锁更多动物。</p><div class="dailyList"><div class="dailyLine"><span>禽舍容量</span><b>'+state.occupied.coop+' / '+state.capacity.coop+'</b></div><div class="dailyLine"><span>畜舍容量</span><b>'+state.occupied.barn+' / '+state.capacity.barn+'</b></div><div class="dailyLine"><span>库存饲料</span><b>'+f.feed+' 份</b></div></div>'+
  '<button class="buy" data-action="buyFeed">购买 5 份饲料 · 20 金币</button><button class="secondary" data-tab-link="build">扩建畜舍</button>'+
  Object.entries(state.animals).map(([id,a])=>{
   const unlocked=f[a.building]>=a.level,remaining=state.capacity[a.building]-state.occupied[a.building]
   return '<div class="animalCard"><h3>'+a.name+' · '+f.animals[id]+' 只</h3><p class="muted">日产 '+a.productName+' · 售 '+a.value+' 金币 · 每只需 '+a.feed+' 饲料</p><p class="muted">已喂养 '+f.animalFed[id]+'/'+f.animals[id]+'</p><button class="buy" data-action="buyAnimal" data-animal="'+id+'" '+(!unlocked||remaining<=0?'disabled':'')+'>'+(unlocked?(remaining>0?'购买 · '+a.price+' 金币':'畜舍满员'):'需'+state.buildings[a.building].name+' Lv.'+a.level)+'</button> <button class="buy" data-action="feed" data-animal="'+id+'" '+(f.animalFed[id]>=f.animals[id]?'disabled':'')+'>喂养</button></div>'
  }).join('')+'<div class="panelSection"><button class="primary" data-action="feed">全部喂养</button></div>'
 }else if(tab==='build'){
  const descriptions={house:'每次扩建额外增加 20 点体力上限。',coop:'增加家禽容量，并解锁母鸭。',barn:'建造后可养奶牛，高级畜舍解锁绵羊。'}
  $('#panel').innerHTML='<h2 class="panelTitle">建造工坊</h2><p class="muted">使用金币、木材和矿石持续升级你的农庄。</p>'+
  Object.entries(state.buildings).map(([id,b])=>{
   const price=b.levels[id==='barn'?f[id]:f[id]-1]
   return '<div class="buildCard"><h3>'+b.name+' · '+(f[id]?'Lv. '+f[id]:'未建造')+'</h3><p class="muted">'+descriptions[id]+'</p>'+(price?priceChips(price)+'<button class="buy" data-action="build" data-building="'+id+'" '+(!affordable(price)?'disabled':'')+'>'+(f[id]?'扩建 Lv. '+(f[id]+1):'建造')+'</button>':'<p class="muted">已达最高等级</p>')+'</div>'
  }).join('')+'<h3 class="panelSection">农具升级</h3>'+
  Object.entries(state.toolUpgrades).map(([id,b])=>{
   const price=b.levels[f[id]]
   return '<div class="buildCard"><h3>'+b.name+' · Lv. '+(f[id]+1)+'</h3><p class="muted">'+(id==='tool'?['升级后一次浇横向三格，消耗两点体力','升级后一次浇九宫格，消耗一点体力','覆盖九宫格'][f.tool]:id==='axe'?'提高砍伐效率，解锁硬木树':'提高采矿效率，解锁深层矿洞')+'</p>'+(price?priceChips(price)+'<button class="buy" data-action="upgrade" data-upgrade-tool="'+id+'" '+(!affordable(price)?'disabled':'')+'>升级</button>':'<p class="muted">已达最高等级</p>')+'</div>'
  }).join('')
 }else{
  const mining=area==='mine'
  $('#panel').innerHTML='<h2 class="panelTitle">'+(mining?'地下矿洞':area==='forest'?'晨雾林地':'采集资源')+'</h2><p class="muted">砍伐和采矿需要体力。砍倒后可用一份纤维补种，次日长成。矿层每天重新分布。</p>'+
  '<div class="dailyList"><div class="dailyLine"><span>已砍伐树木</span><b>'+f.woodcut+'</b></div><div class="dailyLine"><span>已采矿点</span><b>'+f.mined+'</b></div></div><div class="buttonGroup"><button class="secondary" data-area-link="forest">前往林地</button><button class="secondary" data-area-link="mine">前往矿洞</button></div>'+
  (mining?'<h3 class="panelSection">选择矿层</h3><div class="depthTabs">'+state.depthNames.map((name,i)=>'<button data-depth="'+i+'" aria-pressed="'+(depth===i)+'" '+(i>state.unlockedDepth?'disabled':'')+'>'+name+(i>state.unlockedDepth?' · '+(i===1?'采完 4 个矿点解锁':'采完 12 个矿点并升级矿镐'):'')+'</button>').join('')+'</div>':'')+
  '<h3 class="panelSection">材料库存</h3>'+resourceList()
 }
 if(tab==='farm'||tab==='resource'){
  const {farming,logging,mining}=state.skills
  $('#panel').insertAdjacentHTML('beforeend','<div class="buildCard"><h3>熟练度</h3>'+
   '<p class="muted">每完成 10 次提升一级，最高五级。</p>'+
   '<p>耕种 '+f.harvested+' 株 · 每十株前 '+farming+' 株双收</p>'+
   '<p>伐木 '+f.woodcut+' 棵 · 每棵多得 '+logging+' 木材</p>'+
   '<p>采矿 '+f.mined+' 处 · 每处石矿多得 '+mining+' 石材</p></div>')
 }
 if(f.report&&tab==='farm'){
  const r=f.report
  $('#panel').insertAdjacentHTML('afterbegin','<div class="morning"><b>昨日收支 '+(r.net>0?'+':'')+r.net+' 金币</b>'+
   '<p>收获 '+r.harvest+' · 伐木 '+r.trees+' · 采矿 '+r.rocks+'</p>'+
   (r.output.length?'<p>入库 · '+r.output.join('、')+'</p>':'')+
   '<small>今晨成熟 '+r.ripe+' 株'+(r.withered?' · 枯萎 '+r.withered+' 株':'')+'</small></div>')
 }
 refreshIcons()
}
function render(){
 const f=state.farm
 $('.farmShell').hidden=false;$('#loading').hidden=true
 $('#account').textContent=state.user.name
 $('#wardrobe').disabled=false
 $('#date').textContent='第 '+state.year+' 年 '+state.seasons[state.season]+'季 '+String(state.seasonDay).padStart(2,'0')+' 日'
 $('#weather').textContent=state.rain?'雨水 · 自动浇水':'晴朗'
 $('#gold').textContent=number(f.gold)+' 金币'
 $('#energyText').textContent=f.energy+'/'+state.maxEnergy
 $('#energyFill').style.width=f.energy/state.maxEnergy*100+'%'
 $('#forecast').textContent='明日'+(state.tomorrowRain?'有雨，自动浇水':'晴朗')+' · '+(state.seasonDay===28&&!f.greenhouse?'换季后作物枯萎':'休息恢复全部体力')
 $('#level').textContent='Lv. '+(1+Math.floor(f.xp/50))
 $('#mapTitle').textContent=area==='farm'?'晨雾农庄':area==='forest'?'晨雾林地':state.depthNames[depth]
 $('#mapHint').textContent=area==='farm'?'选择农具，再点击田地操作':area==='forest'?'点击树木进行砍伐，树木会逐日恢复':'点击矿石进行开采，矿点次日刷新'
 for(const button of $('#areas').children)button.setAttribute('aria-pressed',String(button.dataset.area===area))
 const panel=$('#panel'),top=panel.scrollTop
 renderTools();renderPanel();updateTile();draw()
 panel.scrollTop=top
}
async function operate(){
 if(!state||working||actionBusy)return
 hoverTile=null
 if(area==='farm'&&placing){
  updateTile()
  draw()
  if(await request('equipment',{id:'sprinkler',tile:selected})){
   placing=false
   render()
  }
  return
 }
 if(area==='farm'&&state.farm.plots[selected].sprinkler){updateTile();draw();return}
 actionBusy=true
 const action=area==='farm'?tool:area==='forest'?'chop':'mine'
 const target=pointAt(area==='farm'?selected:nodeSelected)
 const kind=tool,reach=area==='farm'?12:19
 const toward=direction(target.x-position.x,target.y-position.y)
 const [dx,dy]=vectors[toward]
 const destination={x:target.x-dx*reach,y:target.y-dy*reach+(dx?7:0)}
 const args=area==='farm'?{tile:selected,...(kind==='plant'?{crop:seed}:{})}:{node:nodeSelected,depth}
 try{
  await walkTo(destination)
  facing=toward
  await animate(185,progress=>{swing={tool:kind,progress:progress*.55};draw()})
  const accepted=await request(action,args,true)
  if(accepted)effect={...target,tool:kind,progress:0}
  await animate(245,progress=>{
   swing.progress=.55+progress*.45
   if(effect)effect.progress=progress
   draw()
  })
 }finally{swing=null;effect=null;actionBusy=false;draw()}
}
function locate(event){
 if(actionBusy||working)return
 const box=canvas.getBoundingClientRect(),x=(event.clientX-box.left)*canvas.width/box.width,y=(event.clientY-box.top)*canvas.height/box.height
 if(area!=='farm'){
  const index=Array.from({length:12},(_,i)=>i).find(i=>{const p=nodePosition(i);return Math.abs(x-p.x)<=32&&Math.abs(y-p.y)<=32})
  if(index!==undefined){
   nodeSelected=index
   updateTile()
   draw()
   if((area==='forest'?state.farm.forest:state.farm.mines[depth])[index].hp)operate()
  }
  return
 }
 const col=Math.floor((x-fieldX)/tileSize),row=Math.floor((y-fieldY)/tileSize)
 if(row<0||col<0||row>=state.rows||col>=state.columns){
  if(x>=278&&x<=343&&y>=26&&y<=85){tab='shop';renderPanel()}
  else if(x>=370&&y>=114&&y<=240){tab='coop';renderPanel()}
  else if(x>=365&&x<=423&&y<90)selectTool('water')
  else if(x>=30&&x<=145&&y<105){tab='build';renderPanel();toast('农舍可在建造工坊扩建')}
  return
 }
 selected=row*state.columns+col;updateTile();operate()
}
canvas.addEventListener('pointermove',event=>{
 if(area!=='farm'||actionBusy||event.pointerType!=='mouse'||(!placing&&tool!=='water'))return
 const box=canvas.getBoundingClientRect()
 const col=Math.floor(((event.clientX-box.left)*canvas.width/box.width-fieldX)/tileSize)
 const row=Math.floor(((event.clientY-box.top)*canvas.height/box.height-fieldY)/tileSize)
 const next=col>=0&&col<state.columns&&row>=0&&row<state.rows?row*state.columns+col:null
 if(next!==hoverTile){hoverTile=next;draw()}
})
canvas.addEventListener('pointerleave',()=>{if(hoverTile!==null){hoverTile=null;draw()}})
canvas.addEventListener('click',event=>{if(state)locate(event)})
document.addEventListener('keydown',event=>{
 if(!state||$('#night').open||$('#wardrobeDialog').open||event.target.closest('input,select,textarea'))return
 if(event.code==='Space'&&event.target.closest('button,a'))return
 if(/^[1-7]$/.test(event.key)){
  event.preventDefault()
  const index=Number(event.key)-1
  canvas.focus({preventScroll:true})
  if(area!=='farm'&&index<2)selectTool(tools[5+index].id)
  else if(area==='farm'||index>=5)selectTool(tools[index].id)
  return
 }
 let x=selected%state.columns,y=Math.floor(selected/state.columns)
 const movement={ArrowUp:[0,-1],w:[0,-1],W:[0,-1],ArrowDown:[0,1],s:[0,1],S:[0,1],ArrowLeft:[-1,0],a:[-1,0],A:[-1,0],ArrowRight:[1,0],d:[1,0],D:[1,0]}[event.key]
 if(movement){
  event.preventDefault()
  if(actionBusy||working)return
  canvas.focus({preventScroll:true})
  hoverTile=null
  if(area!=='farm'){
   const col=Math.max(0,Math.min(3,nodeSelected%4+movement[0]))
   const row=Math.max(0,Math.min(2,Math.floor(nodeSelected/4)+movement[1]))
   nodeSelected=row*4+col
   const point=pointAt(nodeSelected)
   updateTile();walkTo({x:point.x-20,y:point.y+17});keepVisible(point);return
  }
  x=Math.max(0,Math.min(state.columns-1,x+movement[0]));y=Math.max(0,Math.min(state.rows-1,y+movement[1]))
  selected=y*state.columns+x
  const point=pointAt(selected)
  updateTile();walkTo({x:point.x,y:point.y+9});keepVisible(point)
 }else if(event.code==='Space'){event.preventDefault();operate()}
})
$('#tools').addEventListener('click',event=>{
 const button=event.target.closest('[data-tool]');if(button)selectTool(button.dataset.tool)
})
$('#tabs').addEventListener('click',event=>{
 const button=event.target.closest('[data-tab]');if(button){tab=button.dataset.tab;renderPanel();$('#panel').scrollTop=0}
})
$('#areas').addEventListener('click',event=>{
 const button=event.target.closest('[data-area]');if(button)changeArea(button.dataset.area)
})
$('#panel').addEventListener('click',event=>{
 const button=event.target.closest('button')
 if(!button)return
 const data=button.dataset
 if(working||actionBusy)return
 if(data.machine==='sprinkler'){
  if(area!=='farm')changeArea('farm')
  placing=true
  renderTools();updateTile();draw()
  $('#mapViewport').scrollIntoView({block:'nearest'})
 }
 else if(data.machine)request('equipment',{id:data.machine})
 else if(data.eat)request('eat',{item:data.eat})
 else if(data.deliver)request('deliver',{item:data.deliver})
 else if(data.process)request('process',{item:data.process})
 else if(data.seed){if(area!=='farm')changeArea('farm');seed=data.seed;selectTool('plant')}
 else if(data.buy)request('buySeed',{crop:data.buy,count:Number(data.count)})
 else if(data.sell)request('sell',{item:data.sell,count:data.count==='all'?'all':Number(data.count)})
 else if(data.areaLink)changeArea(data.areaLink)
 else if(data.tabLink){tab=data.tabLink;renderPanel()}
 else if(data.depth!==undefined&&!actionBusy){depth=Number(data.depth);nodeSelected=0;render();centerMap()}
 else if(data.action)request(data.action,{animal:data.animal,building:data.building,tool:data.upgradeTool})
})
$('#fieldActions').onclick=event=>{
 const button=event.target.closest('button')
 if(!button||working||actionBusy)return
 const d=button.dataset
 if(d.sapling!==undefined)request('replant',{node:nodeSelected,kind:Number(d.sapling)})
 if(d.pack!==undefined)request('pack',{tile:selected})
 if(d.stop!==undefined){placing=false;render()}
 if(d.use){selectTool(d.use);operate()}
 if(d.strike!==undefined)operate()
}
function sleepPrompt(){
 if(!state||working||actionBusy)return
 const f=state.farm
 const dry=f.plots.filter(p=>p.crop&&!p.crop.withered&&!p.wet&&p.crop.growth<crop(p.crop.id).days).length
 const hungry=Object.keys(f.animals).reduce((sum,id)=>sum+f.animals[id]-f.animalFed[id],0)
 const warnings=[]
 if(dry)warnings.push(dry+' 株作物缺水，今晚暂停生长')
 if(hungry)warnings.push(hungry+' 只动物还没喂，明早没有产出')
 if(state.seasonDay===28&&!f.greenhouse)warnings.push('明日换季，露天作物将枯萎')
 if(f.day%7===0)warnings.push('明日更新本周订单')
 const ripe=f.plots.filter(p=>p.crop&&!p.crop.withered&&p.crop.growth>=crop(p.crop.id).days).length
 if(!warnings.length)return request('sleep')
 warnings.unshift('今日净收入 '+(f.gold-f.dayStartGold)+' 金币 · 可收获 '+ripe+' 株')
 $('#nightDetails').innerHTML=warnings.map(message=>'<p>'+message+'</p>').join('')
 $('#night').showModal()
}
$('#stay').onclick=()=>$('#night').close()
$('#restNow').onclick=()=>{$('#night').close();request('sleep')}
$('#sleep').onclick=sleepPrompt
$('#quickSleep').onclick=sleepPrompt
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
const wardrobe=$('#wardrobeDialog')
const portrait=$('#lookCanvas'),portraitContext=portrait.getContext('2d')
const previewButton=$('#previewWalk')
let draftLook,previewFrame=0,previewing=false
function paintLook(time=0){
 portraitContext.clearRect(0,0,portrait.width,portrait.height)
 for(const [index,direction] of ['south','east','north'].entries()){
  const x=20+index*40
  rect(portraitContext,x-17,7,34,42,'#dcc49a')
  rect(portraitContext,x-16,8,32,40,'#f1dfb6')
  rect(portraitContext,x-15,38,30,9,'#e3cca0')
  const frame=previewing?[1,0,-1,0][Math.floor(time/120)%4]:0
  drawCharacter(portraitContext,x,43,{look:draftLook,facing:direction,step:frame})
 }
}
function tickLook(time){
 if(!previewing)return
 paintLook(time)
 previewFrame=requestAnimationFrame(tickLook)
}
function showLookOptions(){
 $('#lookOptions').innerHTML=Object.entries(lookOptions).map(([id,option])=>
  '<fieldset><legend>'+option.label+'</legend><div class="lookChoices">'+
  option.values.map(([name,tint],index)=>'<button type="button" class="lookChoice" data-part="'+id+'" data-value="'+index+'" aria-pressed="'+(draftLook[id]===index)+'">'+
   (tint?'<i style="--swatch:'+tint+'"></i>':'')+name+'</button>').join('')+
  '</div></fieldset>'
 ).join('')
}
$('#wardrobe').onclick=()=>{
 if(!state||working||actionBusy)return
 draftLook={...defaultLook,...state.farm.appearance}
 showLookOptions();paintLook();wardrobe.showModal()
}
$('#closeWardrobe').onclick=()=>wardrobe.close()
wardrobe.addEventListener('close',()=>{
 previewing=false
 cancelAnimationFrame(previewFrame)
 previewButton.setAttribute('aria-pressed','false')
 previewButton.textContent='预览走路'
})
previewButton.onclick=()=>{
 previewing=!previewing
 previewButton.setAttribute('aria-pressed',String(previewing))
 previewButton.textContent=previewing?'暂停走路':'预览走路'
 if(previewing)previewFrame=requestAnimationFrame(tickLook)
 else{cancelAnimationFrame(previewFrame);paintLook()}
}
$('#lookOptions').onclick=event=>{
 const button=event.target.closest('[data-part]')
 if(!button)return
 draftLook[button.dataset.part]=Number(button.dataset.value)
 for(const option of button.parentNode.children)option.setAttribute('aria-pressed',String(option===button))
 paintLook(performance.now())
}
$('#lookForm').onsubmit=async event=>{
 event.preventDefault()
 const submit=event.submitter||event.currentTarget.querySelector('[type=submit]')
 submit.disabled=true
 try{if(await request('appearance',{look:draftLook}))wardrobe.close()}
 finally{submit.disabled=false}
}
window.addEventListener('resize',centerMap)
request().then(centerMap)
