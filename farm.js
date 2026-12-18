'use strict'

const {check}=require('./game')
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
 return {rev:0,day:1,gold:320,energy:maxEnergy,plots,seeds:{radish:8,pea:3},goods:{},feed:0,hens:0,fed:0,tool:0,harvested:0,xp:0,logs:['欢迎来到星露谷！用工具开垦农田，播下种子。']}
}
function cost(f,amount){check(f.energy>=amount,'体力不足，休息到明天再继续');f.energy-=amount}
function spend(f,amount){check(f.gold>=amount,'金币不足');f.gold-=amount}
function record(f,msg){f.logs.unshift(msg);f.logs.length=Math.min(f.logs.length,16)}
function action(f,a){
 check(Number.isInteger(a.rev)&&a.rev===f.rev,'农场已更新，请重试')
 const type=a.action
 if(tools.includes(type)){
  check(Number.isInteger(a.tile)&&a.tile>=0&&a.tile<f.plots.length,'请选择农田')
  const plot=f.plots[a.tile]
  if(type==='hoe'){
   check(!plot.debris&&!plot.crop&&!plot.soil,'这里不能耕地')
   cost(f,2);plot.soil=true;record(f,'开垦了一块土地')
  }else if(type==='clear'){
   check(plot.debris||plot.crop?.withered,'没有需要清理的杂物')
   cost(f,2);plot.debris=null;plot.crop=null;record(f,'清理了农田')
  }else if(type==='plant'){
   const crop=byId[a.crop]
   check(crop&&crop.season===season(f.day),'请选择当前季节的种子')
   check(plot.soil&&!plot.crop&&!plot.debris,'请先耕地')
   check((f.seeds[crop.id]||0)>0,'种子不足')
   cost(f,1);f.seeds[crop.id]--;plot.crop={id:crop.id,growth:0,withered:false}
   if(rain(f.day))plot.wet=true
   record(f,'种下了'+crop.name)
  }else if(type==='water'){
   check(plot.soil&&plot.crop&&!plot.crop.withered&&!plot.wet,'这里不需要浇水')
   cost(f,Math.max(1,3-f.tool));plot.wet=true;record(f,'给作物浇水')
  }else{
   const crop=plot.crop&&byId[plot.crop.id]
   check(crop&&!plot.crop.withered&&plot.crop.growth>=crop.days,'作物尚未成熟')
   cost(f,1);add(f.goods,crop.id,1);f.harvested++;f.xp+=5
   if(crop.regrow){plot.crop.growth=crop.days-crop.regrow;plot.wet=rain(f.day)}
   else{plot.crop=null;plot.wet=false}
   record(f,'收获了'+crop.name)
  }
 }else if(type==='buySeed'){
  const crop=byId[a.crop]
  check(crop&&crop.season===season(f.day),'商店只出售当季种子')
  check([1,5,10].includes(a.count),'请选择购买数量')
  spend(f,crop.seed*a.count);add(f.seeds,crop.id,a.count)
  record(f,'购买'+a.count+'份'+crop.name+'种子')
 }else if(type==='sell'){
  const item=a.item==='egg'?{name:'鸡蛋',value:45}:byId[a.item]
  const count=a.count==='all'?f.goods[a.item]:a.count
  check(item&&Number.isInteger(count)&&count>0&&count<=(f.goods[a.item]||0),'库存不足')
  f.goods[a.item]-=count;const income=item.value*count;f.gold+=income
  record(f,'出售'+item.name+' ×'+count+'，获得 '+income+' 金币')
 }else if(type==='buyFeed'){
  spend(f,20);f.feed+=5;record(f,'购入5份饲料')
 }else if(type==='buyHen'){
  check(f.hens<6,'鸡舍已满')
  spend(f,180);f.hens++;record(f,'新成员入住鸡舍')
 }else if(type==='feed'){
  const count=f.hens-f.fed
  check(count>0,'今天的鸡已经喂饱了')
  check(f.feed>=count,'饲料不足')
  cost(f,count);f.feed-=count;f.fed=f.hens;record(f,'喂养了'+count+'只鸡')
 }else if(type==='upgrade'){
  check(f.tool<2,'农具已达到最高等级')
  spend(f,[280,650][f.tool]);f.tool++;record(f,'升级洒水壶')
 }else if(type==='sleep'){
  const next=f.day+1,change=season(next)!==season(f.day)
  for(const plot of f.plots){
   if(plot.crop&&!plot.crop.withered){
    if(plot.wet)plot.crop.growth=Math.min(byId[plot.crop.id].days,plot.crop.growth+1)
    if(change&&byId[plot.crop.id].season!==season(next))plot.crop.withered=true
   }
   plot.wet=!!(plot.crop&&!plot.crop.withered&&rain(next))
  }
  if(f.fed){add(f.goods,'egg',f.fed);record(f,'鸡舍收获'+f.fed+'枚鸡蛋')}
  f.fed=0;f.day=next;f.energy=maxEnergy
  record(f,'第 '+f.day+' 天，'+(rain(next)?'雨天，作物自动浇水':'晴天，新的开始'))
 }else check(false,'无效农场操作')
 f.rev++
}
module.exports=function(db){
 db.exec('CREATE TABLE IF NOT EXISTS farms(owner INTEGER PRIMARY KEY,json TEXT NOT NULL)')
 const read=db.prepare('SELECT json FROM farms WHERE owner=?')
 const write=db.prepare('INSERT OR REPLACE INTO farms(owner,json) VALUES(?,?)')
 function request(u,a){
  const saved=read.get(u.id)
  const f=saved?JSON.parse(saved.json):fresh()
  if(a.action&&a.action!=='state')action(f,a)
  if(!saved||a.action&&a.action!=='state')write.run(u.id,JSON.stringify(f))
  return {user:u,farm:f,columns,rows,seasons,season:season(f.day),seasonDay:(f.day-1)%seasonDays+1,year:Math.floor((f.day-1)/(seasonDays*4))+1,rain:rain(f.day),crops,maxEnergy}
 }
 return {request}
}
module.exports.fresh=fresh
module.exports.action=action
module.exports.crops=crops
