'use strict'
const {randomInt}=require('node:crypto')
const {check,log}=require('./game')
const routes={
 dam:{
  name:'大坝',risk:[0,10,15,25,35],hazard:'泄洪',intro:'水位正在上升。沿旧栈桥找回散落的工程资料，赶在警报结束前登上渡船。',
  sites:['河岸营地','旧栈桥','水文站','水轮机房','坝顶档案室','渡口'],
  story:['水面漂着几只密封箱，远处传来汽笛。','木板下面卡着一只旧邮袋。','雨量记录纸卷在玻璃筒里。','水汽漫过金属踏板，墙上挂满工具。','落满灰尘的图柜旁亮着一盏应急灯。','最后一班渡船正在等候。'],
  links:[[1,2],[0,3,5],[0,3,4],[1,2,4],[2,3,5],[1,4]],
  loot:['老式水表','铜制阀芯','水文日记','精密轴承','水库设计原稿','蓝宝石计时器']
 },
 city:{
  name:'巴克什',risk:[0,5,25,15,30],hazard:'沙暴',intro:'风沙即将掩埋这座古城。穿过市集和藏书楼，带回失落的文物，在驿站搭车离开。',
  sites:['南门','香料集市','钟楼','地下画廊','藏书楼','北门驿站'],
  story:['拱门下的路标指向集市和钟楼。','彩布棚被风吹得猎猎作响。','停摆的钟盘映着夕阳。','石阶尽头堆放着上锁的画箱。','一排胡桃木书架后藏着暗格。','驼铃声中，一辆巴士停在城门外。'],
  links:[[1,2],[0,2,3],[0,1,5],[1,4],[3,5],[2,4]],
  loot:['花纹陶片','琥珀香盒','古铜怀表','彩绘手稿','鎏金书匣','星盘残卷']
 },
 space:{
  name:'航天基地',risk:[0,15,10,30,40],hazard:'断电',intro:'备用电源即将耗尽。回收实验舱数据，在基地关闭前返回接驳站。',
  sites:['访客中心','气象塔','装配车间','观测台','样本库','接驳站'],
  story:['通道尽头，两盏蓝灯交替闪烁。','高空探测仪还在打印曲线。','机械臂旁散落着实验部件。','望远镜下方有一箱观测记录。','冷藏柜正切换到备用电源。','接驳车的舱门已经打开。'],
  links:[[1,2],[0,3],[0,4,5],[1,4,5],[2,3],[2,3]],
  loot:['纪念徽章','气象探头','光学镜片','星图底片','陨石样本','深空数据芯片']
 }
}
function start(g){
 const route=routes[g.route]
 g.phase='explore'
 g.turn=0
 g.round=1
 g.until=Date.now()+30000
 g.stock=route.sites.map((_,i)=>i===5?0:Math.max(3,g.players.length*2))
 for(const p of g.players){
  p.place=0
  p.bag=[]
  p.energy=12
  p.escaped=false
  p.finished=false
 }
 log(g,route.intro)
}
function value(p){return p.bag.reduce((sum,item)=>sum+item.value,0)}
function act(g,id,a){
 const p=g.players[g.turn],route=routes[g.route]
 check(g.phase==='explore'&&p.id===id&&!p.finished,'请等到你的回合')
 const place=p.place
 if(a.op==='walk'){
  check(route.links[place].includes(a.to),'请选择相邻地点')
  p.place=a.to
  log(g,p.name+' 到达'+route.sites[p.place])
 }else if(a.op==='search'){
  check(g.stock[place]>0,'此处已搜完')
  g.stock[place]--
  const risk=route.risk[place]
  if(randomInt(100)<risk){
   log(g,p.name+' 遭遇'+route.hazard+'，本次未找到物资')
  }else{
   const tier=Math.min(5,Math.max(0,place+randomInt(-1,2)))
   const item={name:route.loot[tier],value:[120,280,460,760,1150,1800][tier]}
   p.bag.push(item)
   p.bag.sort((a,b)=>b.value-a.value)
   const removed=p.bag.length>5?p.bag.pop():null
   log(g,p.name+' 找到'+item.name+'（'+item.value+'）'+(removed?'，舍弃'+removed.name:''))
  }
 }else{
  check(a.op==='escape'&&place===5,'请先到达撤离点')
  p.finished=p.escaped=true
  log(g,p.name+' 成功撤离，带出 '+value(p))
 }
 if(!p.escaped&&--p.energy===0){
  p.finished=true
  p.bag=[]
  log(g,p.name+' 行动力耗尽，未能带出物资')
 }
 if(g.players.every(q=>q.finished)){
  g.phase='over'
  g.results=g.players.map(q=>({name:q.name,slot:q.slot,escaped:q.escaped,score:value(q)}))
    .sort((a,b)=>b.score-a.score||Number(b.escaped)-Number(a.escaped))
  return
 }
 do{
  g.turn=(g.turn+1)%g.players.length
  if(!g.turn)g.round++
 }while(g.players[g.turn].finished)
 g.until=Date.now()+30000
}
function auto(g){
 const p=g.players[g.turn],route=routes[g.route]
 if(p.place===5)return act(g,p.id,{op:'escape'})
 const queue=[[p.place]]
 const seen=new Set([p.place])
 while(queue.length){
  const path=queue.shift(),last=path.at(-1)
  if(last===5){
   if(p.energy>path.length&&p.bag.length<5&&g.stock[p.place]&&p.place!==0)return act(g,p.id,{op:'search'})
   return act(g,p.id,{op:'walk',to:path[1]})
  }
  for(const to of route.links[last])if(!seen.has(to)){
   seen.add(to)
   queue.push([...path,to])
  }
 }
}
module.exports={routes,start,act,auto}
