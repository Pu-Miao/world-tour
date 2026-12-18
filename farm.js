'use strict'

const {check}=require('./game')
const {defaultLook,validLook}=require('./public/farm/character')
const wateringArea=require('./public/farm/field')
const columns=12,rows=8,seasonDays=28,maxEnergy=120
const seasons=['春','夏','秋','冬']
const crops=[
 {id:'radish',name:'水萝卜',season:0,days:3,seed:12,value:38,color:'#e76a68'},
 {id:'pea',name:'甜豌豆',season:0,days:5,regrow:3,seed:26,value:48,color:'#9cdb70'},
 {id:'berry',name:'红浆果',season:0,days:6,regrow:3,seed:42,value:78,color:'#f05f79'},
 {id:'corn',name:'黄金玉米',season:1,days:6,regrow:3,seed:36,value:70,color:'#f9cb59'},
 {id:'tomato',name:'红番茄',season:1,days:5,regrow:2,seed:34,value:56,color:'#ef7046'},
 {id:'melon',name:'蜜瓜',season:1,days:8,seed:54,value:185,color:'#9fb951'},
 {id:'pumpkin',name:'金南瓜',season:2,days:8,seed:50,value:180,color:'#f2a239'},
 {id:'potato',name:'紫薯',season:2,days:4,seed:20,value:62,color:'#b47dc6'},
 {id:'eggplant',name:'秋茄',season:2,days:6,regrow:3,seed:36,value:72,color:'#8e83c9'},
 {id:'snowroot',name:'霜萝卜',season:3,days:4,seed:20,value:66,color:'#d8e9e2'},
 {id:'spinach',name:'冬菠菜',season:3,days:3,seed:16,value:47,color:'#72bb91'},
 {id:'snowberry',name:'雪莓',season:3,days:7,regrow:3,seed:44,value:96,color:'#91b9e9'}
]
const byId=Object.fromEntries(crops.map(c=>[c.id,c]))
const materials={
 wood:{name:'木材',value:7,color:'#c39155'},
 hardwood:{name:'硬木',value:28,color:'#855b41'},
 stone:{name:'石材',value:5,color:'#acb8b3'},
 copper:{name:'铜矿石',value:20,color:'#dc965f'},
 iron:{name:'铁矿石',value:38,color:'#b4c8d3'},
 goldOre:{name:'金矿石',value:86,color:'#f4d176'},
 fiber:{name:'纤维',value:4,color:'#9cc875'}
}
const animals={
 hen:{name:'母鸡',product:'egg',productName:'鸡蛋',value:45,price:180,feed:1,building:'coop',level:1},
 duck:{name:'母鸭',product:'duckEgg',productName:'鸭蛋',value:75,price:320,feed:1,building:'coop',level:2},
 cow:{name:'奶牛',product:'milk',productName:'牛奶',value:135,price:650,feed:2,building:'barn',level:1},
 sheep:{name:'绵羊',product:'wool',productName:'羊毛',value:180,price:900,feed:2,building:'barn',level:2}
}
const products=Object.fromEntries(Object.values(animals).map(a=>[a.product,{name:a.productName,value:a.value}]))
const produce={...byId,...products}
for(const [id,item] of Object.entries(produce)){
 const name={milk:'熟成奶酪',egg:'盐焗鸡蛋',duckEgg:'咸鸭蛋',wool:'羊毛线'}[id]||item.name+'干'
 products['artisan_'+id]={name,value:Math.round(item.value*1.6)+15}
}
const equipment={
 sprinkler:{name:'喷灌器',price:{gold:60,wood:6,stone:4,copper:2}},
 station:{name:'加工台',price:{gold:180,wood:16,stone:10,copper:2}},
 greenhouse:{name:'四季温室',price:{gold:1500,wood:80,hardwood:12,iron:16,goldOre:8}}
}
const buildings={
 house:{name:'农舍',levels:[
  {gold:400,wood:30,stone:20},
  {gold:1000,wood:65,stone:45,copper:8},
  {gold:2200,wood:100,stone:80,iron:15,hardwood:15}
 ]},
 coop:{name:'禽舍',levels:[
  {gold:350,wood:30,stone:15},
  {gold:900,wood:60,stone:30,copper:6}
 ]},
 barn:{name:'畜舍',levels:[
  {gold:500,wood:40,stone:30},
  {gold:1200,wood:65,stone:50,iron:8},
  {gold:2600,wood:120,stone:90,hardwood:20,iron:15}
 ]}
}
const toolUpgrades={
 tool:{name:'洒水壶',levels:[{gold:280},{gold:650,copper:5}]},
 axe:{name:'斧头',levels:[{gold:220,wood:12,copper:4},{gold:650,wood:25,iron:8}]},
 pick:{name:'矿镐',levels:[{gold:260,stone:16,copper:4},{gold:700,stone:30,iron:8}]}
}
const trees=[
 {name:'松树',hp:2,wood:5,level:0,days:3},
 {name:'橡树',hp:3,wood:7,level:0,days:3},
 {name:'硬木树',hp:4,wood:6,hardwood:3,level:1,days:4}
]
const depthNames=['浅层岩洞','铜石矿层','深岩矿层']
function forestNodes(){return Array.from({length:12},(_,i)=>{const kind=i<5?0:i<10?1:2;return {kind,hp:trees[kind].hp,ready:0}})}
function mineNodes(depth,day){
 const types=[['stone','stone','stone','copper'],['stone','copper','copper','iron'],['stone','iron','iron','goldOre']]
 // Shuffle a fixed mix so every floor has enough ore to progress.
 const mix=Array.from({length:12},(_,i)=>types[depth][(i+day)%4])
 for(let i=mix.length-1;i>0;i--){
  const j=Math.floor(Math.random()*(i+1))
  ;[mix[i],mix[j]]=[mix[j],mix[i]]
 }
 return mix.map(kind=>{
  return {kind,hp:depth+2+(kind==='goldOre'?1:0)}
 })
}
const unlockedDepth=f=>f.mined>=12&&f.pick>=1?2:f.mined>=4?1:0
const energyCap=f=>maxEnergy+(f.house-1)*20
// Progress follows existing lifetime counters, including saves from earlier versions.
function skills(f){
 return {
  farming:Math.min(5,Math.floor(f.harvested/10)),
  logging:Math.min(5,Math.floor(f.woodcut/10)),
  mining:Math.min(5,Math.floor(f.mined/10))
 }
}
const capacity=(f,building)=>building==='coop'?[0,6,10,14][f.coop]:[0,4,8,12][f.barn]
const occupied=(f,building)=>Object.keys(animals).filter(id=>animals[id].building===building).reduce((n,id)=>n+f.animals[id],0)
const tools=['hoe','plant','water','harvest','clear']
const season=day=>Math.floor((day-1)/seasonDays)%4
const rain=day=>day%7===4||day%11===6
const add=(bag,id,n)=>{bag[id]=(bag[id]||0)+n}
function fresh(){
 const plots=Array.from({length:columns*rows},()=>({soil:false,wet:false,crop:null,debris:null}))
 for(const i of [0,4,17,22,32,38,53,65,76,88])plots[i].debris=i%2?'weed':'stone'
 for(const i of [28,29,30,40,41,42])plots[i].soil=true
 plots[28].crop={id:'radish',growth:1,withered:false}
 plots[29].crop={id:'pea',growth:2,withered:false}
 plots[30].crop={id:'radish',growth:0,withered:false}
 const f={rev:0,day:1,gold:320,energy:maxEnergy,plots,seeds:{radish:8,pea:3},goods:{},feed:0,hens:0,fed:0,tool:0,harvested:0,xp:0,logs:['欢迎来到星露谷！用工具开垦农田，播下种子。']}
 normalize(f)
 return f
}
function normalize(f){
 const needsLook=f.appearance==null
 if(needsLook)f.appearance={...defaultLook}
 if(f.version===3)return needsLook
 f.version=3
 f.stations=0
 f.processing=[]
 f.greenhouse=false
 f.delivered=[]
 f.ordersDone=0
 f.dayStartGold=f.gold
 f.today={harvest:0,trees:0,rocks:0}
 f.materials??={}
 f.house??=1;f.coop??=1;f.barn??=0;f.axe??=0;f.pick??=0
 f.forest??=forestNodes();f.mines??=depthNames.map((_,i)=>mineNodes(i,f.day))
 f.woodcut??=0;f.mined??=0
 f.animals??={hen:f.hens||0,duck:0,cow:0,sheep:0}
 f.animalFed??={hen:f.fed||0,duck:0,cow:0,sheep:0}
 return true
}
function cost(f,amount){check(f.energy>=amount,'体力不足，休息到明天再继续');f.energy-=amount}
function spend(f,amount){check(f.gold>=amount,'金币不足');f.gold-=amount}
function pay(f,price){
 check(f.gold>=price.gold,'金币不足')
 for(const [id,n] of Object.entries(price))if(id!=='gold')check((f.materials[id]||0)>=n,materials[id].name+'不足')
 f.gold-=price.gold
 for(const [id,n] of Object.entries(price))if(id!=='gold')f.materials[id]-=n
}
function record(f,msg){f.logs.unshift(msg);f.logs.length=Math.min(f.logs.length,16)}
function weeklyOrders(f){
 const week=Math.floor((f.day-1)/7)
 const crop=crops.filter(c=>c.season===season(f.day))[week%3]
 const requests=[
  ['集市菜摊',crop.id,2],
  ['木匠铺','wood',15],
  ['山谷驿站',week%2?'copper':'stone',week%2?4:12]
 ]
 return requests.map(([buyer,id,count])=>{
  const item=materials[id]||produce[id]
  return {buyer,id,count,name:item.name,reward:Math.ceil(item.value*count*1.5)+40,done:f.delivered.includes(id)}
 })
}
function irrigation(f){
 const covered=new Set()
 f.plots.forEach((plot,i)=>{
  if(!plot.sprinkler)return
  for(const tile of wateringArea(i,2,columns,rows))covered.add(tile)
 })
 return covered
}
function buildEquipment(f,a){
 check(Object.hasOwn(equipment,a.id),'设备不存在')
 if(a.id==='sprinkler'){
  check(Number.isInteger(a.tile)&&f.plots[a.tile],'请选择田地')
  const plot=f.plots[a.tile]
  check(!plot.sprinkler&&!plot.debris&&!plot.crop,'请在无作物、无杂物的地块安装')
  if(f.spareSprinklers)f.spareSprinklers--
  else pay(f,equipment.sprinkler.price)
  plot.sprinkler=true
 }else if(a.id==='station'){
  check(f.stations<4,'加工台已满')
  pay(f,equipment.station.price)
  f.stations++
 }else{
  check(!f.greenhouse,'温室已建成')
  pay(f,equipment.greenhouse.price)
  f.greenhouse=true
 }
 record(f,'建成'+equipment[a.id].name)
}
function gather(f,a){
 check(Number.isInteger(a.node)&&a.node>=0&&a.node<12,'请选择采集资源')
 if(a.action==='chop'){
  const node=f.forest[a.node],kind=trees[node.kind]
  check(node.hp>0,'树木正在恢复')
  check(f.axe>=kind.level,'需要升级斧头才能砍伐硬木树')
  cost(f,Math.max(2,4-f.axe));node.hp=Math.max(0,node.hp-1-f.axe)
  if(node.hp){record(f,kind.name+' · 剩余 '+node.hp+' 耐久');return}
  const wood=kind.wood+skills(f).logging
  add(f.materials,'wood',wood)
  if(kind.hardwood)add(f.materials,'hardwood',kind.hardwood)
  node.ready=f.day+kind.days;f.woodcut++;f.today.trees++
  if(f.woodcut%5===0)add(f.materials,'fiber',3)
  record(f,'砍伐'+kind.name+'，获得木材 ×'+wood+(kind.hardwood?'、硬木 ×'+kind.hardwood:''))
 }else{
  check(Number.isInteger(a.depth)&&a.depth>=0&&a.depth<=unlockedDepth(f),'矿层尚未解锁')
  const node=f.mines[a.depth][a.node]
  check(node.hp>0,'该矿石已采完')
  cost(f,Math.max(2,4-f.pick));node.hp=Math.max(0,node.hp-1-f.pick)
  if(node.hp){record(f,materials[node.kind].name+' · 剩余 '+node.hp+' 耐久');return}
  const amount=node.kind==='stone'?4+skills(f).mining:a.depth+2
  add(f.materials,node.kind,amount);f.mined++;f.today.rocks++
  // A broken seam weakens adjacent deposits of the same ore.
  let cracked=0
  f.mines[a.depth].forEach((other,i)=>{
   const distance=Math.abs(i%4-a.node%4)+Math.abs(Math.floor(i/4)-Math.floor(a.node/4))
   if(distance===1&&other.kind===node.kind&&other.hp>1){other.hp--;cracked++}
  })
  if(node.kind!=='stone')add(f.materials,'stone',1)
  record(f,'采得'+materials[node.kind].name+' ×'+amount+(cracked?'，震裂相邻矿点 ×'+cracked:''))
 }
}
function action(f,a){
 normalize(f)
 check(Number.isInteger(a.rev)&&a.rev===f.rev,'农场已更新，请重试')
 const type=a.action
 if(tools.includes(type)){
  check(Number.isInteger(a.tile)&&a.tile>=0&&a.tile<f.plots.length,'请选择农田')
  const plot=f.plots[a.tile]
  check(!plot.sprinkler,'喷灌器占用此格')
  if(type==='hoe'){
   check(!plot.debris&&!plot.crop&&!plot.soil,'这里不能耕地')
   cost(f,2);plot.soil=true;record(f,'开垦了一块土地')
  }else if(type==='clear'){
   check(plot.debris||plot.crop?.withered,'没有需要清理的杂物')
   cost(f,2)
   if(plot.debris)add(f.materials,plot.debris==='stone'?'stone':'fiber',2)
   plot.debris=null;plot.crop=null;record(f,'清理了农田')
  }else if(type==='plant'){
   const crop=byId[a.crop]
   check(Object.hasOwn(byId,a.crop)&&(f.greenhouse||crop.season===season(f.day)),'请选择当前季节的种子')
   check(plot.soil&&!plot.crop&&!plot.debris,'请先耕地')
   check((f.seeds[crop.id]||0)>0,'种子不足')
   cost(f,1);f.seeds[crop.id]--;plot.crop={id:crop.id,growth:0,withered:false}
   if(rain(f.day)||!!f.irrigated?.includes(a.tile))plot.wet=true
   record(f,'种下了'+crop.name)
  }else if(type==='water'){
   const targets=wateringArea(a.tile,f.tool,columns,rows).map(i=>f.plots[i]).filter(p=>
    p.soil&&p.crop&&!p.crop.withered&&!p.wet&&p.crop.growth<byId[p.crop.id].days)
   check(targets.length,'这里不需要浇水')
   cost(f,Math.max(1,3-f.tool))
   for(const target of targets)target.wet=true
   record(f,'浇灌了 '+targets.length+' 株作物')
  }else{
   const crop=plot.crop&&byId[plot.crop.id]
   check(crop&&!plot.crop.withered&&plot.crop.growth>=crop.days,'作物尚未成熟')
   const quantity=1+Number(f.harvested%10<skills(f).farming)
   cost(f,1);add(f.goods,crop.id,quantity);f.harvested++;f.xp+=5;f.today.harvest+=quantity
   if(crop.regrow){plot.crop.growth=crop.days-crop.regrow;plot.wet=rain(f.day)||!!f.irrigated?.includes(a.tile)}
   else{plot.crop=null;plot.wet=false}
   record(f,'收获了'+crop.name+' ×'+quantity)
  }
 }else if(type==='equipment'){
  buildEquipment(f,a)
 }else if(type==='pack'){
  check(Number.isInteger(a.tile)&&f.plots[a.tile]?.sprinkler,'请选择喷灌器')
  delete f.plots[a.tile].sprinkler
  f.spareSprinklers=(f.spareSprinklers||0)+1
  record(f,'已收回喷灌器，可免费重新安装')
 }else if(type==='eat'){
  check(Object.hasOwn(byId,a.item)&&f.goods[a.item]>0,'仓库里没有这种作物')
  check(f.energy<energyCap(f),'体力已满')
  const restored=Math.min(energyCap(f)-f.energy,10+byId[a.item].days*2)
  f.goods[a.item]--
  f.energy+=restored
  record(f,'吃掉'+byId[a.item].name+'，恢复 '+restored+' 点体力')
 }else if(type==='process'){
  check(f.processing.length<f.stations,'需要空闲的加工台')
  check(Object.hasOwn(produce,a.item)&&f.goods[a.item]>0,'原料不足')
  f.goods[a.item]--
  f.processing.push('artisan_'+a.item)
  record(f,'开始加工'+produce[a.item].name+'，明早入库')
 }else if(type==='deliver'){
  const order=weeklyOrders(f).find(o=>o.id===a.item)
  check(order&&!order.done,'订单已完成或过期')
  const bag=materials[order.id]?f.materials:f.goods
  check(bag[order.id]>=order.count,'交付物资不足')
  bag[order.id]-=order.count
  f.gold+=order.reward
  f.ordersDone++
  f.delivered.push(order.id)
  record(f,order.buyer+'收货，获得 '+order.reward+' 金币')
 }else if(type==='replant'){
  const node=f.forest[a.node]
  check(Number.isInteger(a.node)&&node&&!node.hp&&!node.replanted,'请选择尚未补种的树桩')
  check(Number.isInteger(a.kind)&&trees[a.kind]&&f.axe>=trees[a.kind].level,'树种未解锁')
  check(f.materials.fiber>=1,'补种需要一份纤维')
  cost(f,2)
  f.materials.fiber--
  node.kind=a.kind
  node.replanted=true
  node.ready=f.day+1
  record(f,'补种'+trees[a.kind].name+'，明日长成')
 }else if(type==='appearance'){
  check(validLook(a.look),'请选择有效的农夫外观')
  f.appearance=Object.fromEntries(Object.keys(defaultLook).map(id=>[id,a.look[id]]))
  record(f,'保存了农夫外观')
 }else if(type==='buySeed'){
  const crop=byId[a.crop]
  check(Object.hasOwn(byId,a.crop)&&(f.greenhouse||crop.season===season(f.day)),'商店只出售当季种子')
  check([1,5,10].includes(a.count),'请选择购买数量')
  spend(f,crop.seed*a.count);add(f.seeds,crop.id,a.count)
  record(f,'购买'+a.count+'份'+crop.name+'种子')
 }else if(type==='sell'){
  const resource=Object.hasOwn(materials,a.item)
  const item=resource?materials[a.item]:products[a.item]||byId[a.item]
  const bag=resource?f.materials:f.goods
  const count=a.count==='all'?bag[a.item]:a.count
  check(item&&Number.isInteger(count)&&count>0&&count<=(bag[a.item]||0),'库存不足')
  bag[a.item]-=count;const income=item.value*count;f.gold+=income
  record(f,'出售'+item.name+' ×'+count+'，获得 '+income+' 金币')
 }else if(type==='buyFeed'){
  spend(f,20);f.feed+=5;record(f,'购入5份饲料')
 }else if(type==='buyHen'||type==='buyAnimal'){
  const id=type==='buyHen'?'hen':a.animal
  check(Object.hasOwn(animals,id),'请选择动物')
  const animal=animals[id]
  check(f[animal.building]>=animal.level,'需要先建造或升级'+buildings[animal.building].name)
  check(occupied(f,animal.building)<capacity(f,animal.building),buildings[animal.building].name+'已满')
  spend(f,animal.price);f.animals[id]++;record(f,'购入'+animal.name)
 }else if(type==='feed'){
  const ids=a.animal?[a.animal]:Object.keys(animals)
  check(ids.every(id=>Object.hasOwn(animals,id)),'请选择动物')
  const count=ids.reduce((n,id)=>n+f.animals[id]-f.animalFed[id],0)
  const feed=ids.reduce((n,id)=>n+(f.animals[id]-f.animalFed[id])*animals[id].feed,0)
  check(count>0,'今天的动物已经喂饱了')
  check(f.feed>=feed,'饲料不足')
  cost(f,count);f.feed-=feed
  for(const id of ids)f.animalFed[id]=f.animals[id]
  record(f,'喂养了'+count+'只动物')
 }else if(type==='upgrade'){
  const id=a.tool||'tool'
  check(Object.hasOwn(toolUpgrades,id),'请选择农具')
  const def=toolUpgrades[id],price=def.levels[f[id]]
  check(price,'农具已达到最高等级')
  pay(f,price);f[id]++;record(f,'升级'+def.name+'至 Lv.'+(f[id]+1))
 }else if(type==='build'){
  const id=a.building
  check(Object.hasOwn(buildings,id),'请选择建筑')
  const def=buildings[id],price=def.levels[id==='barn'?f[id]:f[id]-1]
  check(price,'建筑已达到最高等级')
  pay(f,price);f[id]++
  if(id==='house')f.energy=Math.min(energyCap(f),f.energy+20)
  record(f,def.name+'扩建完成 · Lv.'+f[id])
 }else if(type==='chop'||type==='mine'){
  gather(f,a)
 }else if(type==='sleep'){
  const next=f.day+1,change=season(next)!==season(f.day)
  const covered=irrigation(f)
  f.irrigated=[...covered]
  let ripe=0,withered=0
  for(const [i,plot] of f.plots.entries()){
   if(plot.crop&&!plot.crop.withered){
    if(plot.wet)plot.crop.growth=Math.min(byId[plot.crop.id].days,plot.crop.growth+1)
    if(change&&!f.greenhouse&&byId[plot.crop.id].season!==season(next)){
     plot.crop.withered=true
     withered++
    }else if(plot.crop.growth>=byId[plot.crop.id].days)ripe++
   }
   plot.wet=!!(plot.crop&&!plot.crop.withered&&(rain(next)||covered.has(i)))
  }
  const output=[]
  for(const item of f.processing){add(f.goods,item,1);output.push(products[item].name)}
  f.processing=[]
  for(const [id,animal] of Object.entries(animals)){
   const count=f.animalFed[id]
   if(count){add(f.goods,animal.product,count);output.push(animal.productName+' ×'+count);record(f,'养殖收获'+animal.productName+' ×'+count)}
   f.animalFed[id]=0
  }
  for(const node of f.forest)if(!node.hp&&node.ready<=next){node.hp=trees[node.kind].hp;node.ready=0;delete node.replanted}
  f.mines=depthNames.map((_,i)=>mineNodes(i,next))
  f.report={...f.today,net:f.gold-f.dayStartGold,output,ripe,withered}
  f.dayStartGold=f.gold
  f.today={harvest:0,trees:0,rocks:0}
  if(f.day%7===0)f.delivered=[]
  f.day=next;f.energy=energyCap(f)
  record(f,'第 '+f.day+' 天，'+(rain(next)?'雨天，作物自动浇水':'晴天，新的开始'))
 }else check(false,'无效农场操作')
 f.hens=f.animals.hen;f.fed=f.animalFed.hen
 f.rev++
}
module.exports=function(db){
 db.exec('CREATE TABLE IF NOT EXISTS farms(owner INTEGER PRIMARY KEY,json TEXT NOT NULL)')
 const read=db.prepare('SELECT json FROM farms WHERE owner=?')
 const write=db.prepare('INSERT OR REPLACE INTO farms(owner,json) VALUES(?,?)')
 function request(u,a){
  const saved=read.get(u.id)
  const f=saved?JSON.parse(saved.json):fresh()
  const migrated=normalize(f)
  if(a.action&&a.action!=='state')action(f,a)
  if(!saved||migrated||a.action&&a.action!=='state')write.run(u.id,JSON.stringify(f))
  return {user:u,farm:f,columns,rows,seasons,season:season(f.day),seasonDay:(f.day-1)%seasonDays+1,year:Math.floor((f.day-1)/(seasonDays*4))+1,rain:rain(f.day),crops,maxEnergy:energyCap(f),materials,animals,products,buildings,toolUpgrades,trees,depthNames,unlockedDepth:unlockedDepth(f),capacity:{coop:capacity(f,'coop'),barn:capacity(f,'barn')},occupied:{coop:occupied(f,'coop'),barn:occupied(f,'barn')},
   equipment,skills:skills(f),orders:weeklyOrders(f),covered:[...irrigation(f)],tomorrowRain:rain(f.day+1)}
 }
 return {request}
}
module.exports.fresh=fresh
module.exports.action=action
module.exports.crops=crops
module.exports.normalize=normalize
