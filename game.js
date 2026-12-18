const {hasEventAI}=require('./event-writer')
const route=[
 ['起点','go'],['中国',3600,0],['韩国',1000,0],['机会','luck'],['澳大利亚',1600,1],
 ['夏威夷机场',2000,6,'airport'],['命运','fate'],['埃及',2000,1],['南非',2200,1],['监狱','jail'],
 ['电力公司',1200,7,'utility'],['阿根廷',2400,2],['所得税','income'],['命运','fate'],['法国',2600,2],
 ['免费停车场','parking'],['西班牙',2200,3],['英国',2400,3],['命运','fate'],['意大利',3000,4],
 ['财产税','property'],['伦敦机场',2000,6,'airport'],['机会','luck'],['瑞士',1600,4],['进牢','arrest'],
 ['俄罗斯',3200,4],['自来水厂',1200,7,'utility'],['美国',2200,5],['机会','luck'],['日本',1400,5]
]
const countries=require('./public/countries.json')
function tile([name,value,zone,type='land']){
 if(typeof value==='string')return {name,type:value,price:0,zone:-1,tax:['income','property'].includes(value)?700:0}
 const price=value
 const costs=[price]
 if(type==='land'){
  costs.push(Math.round(price/2))
  while(costs.length<5)costs.push(Math.round(costs.at(-1)*130/100))
 }
 const rents=[Math.round(type==='land'?price*30/100:type==='airport'?price/3:price*5/16)]
 // Each step uses the previous whole-coin rent. Ownership bonuses apply separately.
 if(type==='land'){
  rents.push(Math.round(price/2))
  while(rents.length<costs.length)rents.push(Math.round(rents.at(-1)*130/100))
 }
 return {name,type,price,zone,costs,rents,region:type==='airport'?'机场':type==='utility'?'公共事业':undefined}
}
const tiles=route.map(tile)
const stops={0:0,4:3,8:5,11:9,15:6,19:15,23:12,27:10,30:24,34:3,38:21,42:6,46:20,50:3,54:26,59:6,64:3}
let n=0
const globe=Array.from({length:68},(_,i)=>{
 if(Object.hasOwn(stops,i)){
  const stop=tiles[stops[i]]
  return stop.price?{...stop,zone:stop.zone+11}:stop
 }
 const zone=Math.floor(n/3),c=countries[n++]
 return {...tile([c.name,c.price,zone]),...c}
})
const islands=require('./public/islands.json')
const maps={
 classic:{name:'经典款大富翁',capacity:4,diceCount:1,startCash:10000,passBonus:2000,tiles},
 global:{name:'全球款大富翁',capacity:8,diceCount:2,startCash:20000,passBonus:3000,tiles:globe,roads:islands}
}
const exchanges=['上海股市','香港股市','伦敦股市','纽约股市'].map(name=>tile([name,'market']))
function insertMarkets(board,after){
 const order=[]
 board.forEach((_,i)=>{
  order.push(i)
  const market=after.indexOf(i)
  if(market>=0)order.push(board.length+market)
 })
 return order
}
// Append new tiles so existing property indexes and player positions remain valid.
const marketRoads=structuredClone(islands)
const marketEdges=[[9,30],[29,32],[54,2],[58,61]]
marketEdges.forEach(([from,to],i)=>{
 const a=marketRoads[from],b=marketRoads[to],edge=a.next.find(e=>e.to===to)
 edge.to=68+i
 marketRoads.push({x:(a.x+b.x)/2,y:(a.y+b.y)/2,next:[{to,label:edge.label}]})
})
const marketMaps={
 classic:{...maps.classic,tiles:[...tiles,...exchanges],order:insertMarkets(tiles,[4,12,20,27])},
 global:{...maps.global,tiles:[...globe,...exchanges],roads:marketRoads}
}
// Resolve country references per board. Colors have no effect on rent.
for(const {tiles:board} of Object.values(maps)){
 const index=name=>board.findIndex(t=>t.name===name)
 const us=index('美国'),jp=index('日本'),kr=index('韩国')
 for(const [a,b,bonus] of [[us,jp,30],[index('中国'),index('俄罗斯'),50]]){
  Object.assign(board[a],{partner:b,bonus})
  Object.assign(board[b],{partner:a,bonus})
 }
 for(const i of [jp,kr])board[i].discountOwner=us
}
const boardFor=g=>(g.marketMap?marketMaps:maps)[g.map||'classic'].tiles
const roadsFor=g=>g.marketMap?marketRoads:islands
function nextPosition(g,pos){
 if(g.marketMap&&g.map!=='global'){
  const order=marketMaps.classic.order
  return order[(order.indexOf(pos)+1)%order.length]
 }
 return (pos+1)%boardFor(g).length
}
function maxMarketStake(p){
 return Math.max(0,Math.min(Math.floor(p.money),Math.floor((Number.MAX_SAFE_INTEGER-p.money)/7)))
}
function investMarket(g,p,amount){
 check(Number.isSafeInteger(amount)&&amount>=500&&amount<=maxMarketStake(p),'股市最低投入500，且不得超过可用现金')
 p.money-=amount
 g.market={name:boardFor(g)[p.pos].name,slot:p.slot,stake:amount,rounds:[]}
 log(g,p.name+' 投入 '+amount+' 金币参与'+g.market.name)
 phase(g,'marketGuess')
}
function guessMarket(g,p,points){
 const m=g.market
 check(m&&m.slot===p.slot&&m.rounds.length<3,'投资已结束')
 check(Array.isArray(points)&&points.length===2&&points[0]!==points[1]&&
  points.every(point=>Number.isInteger(point)&&point>=1&&point<=6),'请选择两个不同的点数')
 const guesses=[...points].sort((a,b)=>a-b)
 const rolled=randomInt(1,7),hit=guesses.includes(rolled)
 m.rounds.push({points:guesses,rolled,hit})
 m.hits=m.rounds.filter(r=>r.hit).length
 log(g,p.name+' 股市第'+m.rounds.length+'轮：猜 '+guesses.join('、')+'，掷出 '+rolled+(hit?' · 命中':' · 未中'))
 if(m.rounds.length<3){phase(g,'marketGuess');return}
 const payout=Math.round(m.stake*[0,.5,3,8][m.hits])
 m.payout=payout
 p.money+=payout
 const stats=p.marketStats??={invested:0,returned:0,maxProfit:0,jackpots:0,losses:0}
 stats.invested+=m.stake;stats.returned+=payout
 stats.maxProfit=Math.max(stats.maxProfit,payout-m.stake)
 if(m.hits===3)stats.jackpots++
 if(m.hits===0)stats.losses++
 log(g,p.name+' '+m.name+'结算：命中 '+m.hits+' 次，返还 '+payout+'，盈亏 '+(payout-m.stake))
 if(m.hits!==1){
  const loss=m.hits===0
  const headline=loss?'股市有风险，投资需谨慎':'搏一搏，单车变摩托'
  const net=Math.abs(payout-m.stake).toLocaleString('zh-CN')
  const message=p.name+'玩家'+(loss?'血亏':'赢了')+net+'金币'
  g.marketNotice={seq:g.seq,loss,headline,message}
  log(g,headline+'！'+message)
 }
 phase(g,'end')
}
const decks={
 luck:[
  ['地产经营分红',500,'lands',150,1400,'国家地产经营带来分红',['地产','分红']],
  ['航班改签费用',-500,null,0,500,'临时调整行程需支付机场改签费',['航班','机场']],
  ['住宅建设补贴',500,'houses',200,1500,'住宅建设项目获得经营补贴',['房屋','住宅','建设']],
  ['城市临时关税',-700,null,0,700,'跨境经营需缴纳城市临时关税',['关税','经营']],
  ['交通通行奖励',600,null,0,600,'城市交通发展发放通行奖励',['交通','通行']],
  ['地产投标手续费',-200,'lands',50,600,'地产竞标与投资手续产生费用',['地产','投标']],
  ['机场运营奖励',400,'airports',200,800,'城市航空发展计划发放运营奖励',['机场','航空']],
  ['公用设施检修费',-300,'utilities',150,600,'公用基础设施临时检修产生费用',['水电','设施','检修']],
  ['机场交通补偿',300,null,0,300,'城市交通管理部门发放出行补偿',['机场','交通']],
  ['房屋升级投资收益',500,'upgrades',100,1300,'已投入的住宅升级项目产生投资收益',['房屋','升级','投资']],
  ['物业经营管理费',-350,'houses',100,950,'住宅物业经营产生管理费用',['物业','管理']],
  ['水电发展补贴',300,'utilities',200,700,'城市公用事业发展项目发放补贴',['水电','公用','设施']]
 ],
 fate:[
  ['城市地产保险赔付',400,'lands',100,1000,'城市地产经营保险发放赔偿',['地产','保险']],
  ['房产临时检查费',-300,'lands',100,1100,'城市房产登记与检查产生费用',['房产','地产','检查']],
  ['城市招商奖励',1000,null,0,1000,'城市招商项目发放经营奖励',['招商','城市']],
  ['住宅租赁补贴',400,'houses',150,1000,'住宅租赁市场发放经营补贴',['住宅','租金','租赁']],
  ['商业行政罚款',-200,null,0,200,'经营手续未及时办理产生行政罚款',['商业','经营','罚款']],
  ['房屋突发维修费',-250,'houses',200,1450,'住宅物业临时维修产生费用',['房屋','住宅','维修']],
  ['设施保险补偿',500,'utilities',100,700,'城市公用事业保险发放补偿',['设施','水电','保险']],
  ['机场设施摊缴费',-350,'airports',150,650,'机场设施维护产生摊缴费用',['机场','设施']],
  ['物业经营返款',500,null,0,500,'城市物业经营项目结算返款',['物业','经营']],
  ['城市租赁奖励',300,'upgrades',100,900,'城市租赁项目向住宅经营者发放奖励',['租赁','住宅']],
  ['市场经营亏损',-500,'lands',100,1300,'地产市场临时波动产生经营损失',['地产','市场','亏损']],
  ['基础设施发展奖励',300,null,0,300,'城市基础设施项目发放发展奖励',['基础设施','城市']]
 ]
}
const eventLabels={lands:'国家地产',houses:'已建房屋',upgrades:'房屋升级次数',airports:'机场',utilities:'公用事业'}
const unownedEvents={
 lands:[['城市创业补贴','城市招商计划向新投资者发放创业补贴',['城市','创业','招商']],['城市经营登记费','办理经营登记产生行政费用',['经营','登记']]],
 houses:[['住宅筹备补贴','城市住宅开发计划发放筹备补贴',['住宅','开发']],['公共物业维护费','城市公共物业维护产生临时费用',['物业','维护']]],
 upgrades:[['建筑改造筹备补贴','城市建筑改造计划发放筹备补贴',['建筑','改造']]],
 airports:[['航空出行补贴','公共航空交通发展项目发放出行补贴',['航空','交通']],['机场公共服务费','跨境旅行需要缴纳机场公共服务费',['机场','交通']]],
 utilities:[['公用事业发展补贴','城市公用事业建设项目发放补贴',['公用','事业','设施']],['公共设施维护费','城市公共设施维护产生费用',['设施','维护']]]
}
function eventContext(g,p){
 const tiles=boardFor(g),counts={lands:0,houses:0,upgrades:0,airports:0,utilities:0}
 g.plots.forEach((plot,i)=>{
  if(plot?.owner!==p.id)return
  const type=tiles[i].type
  if(type==='land'){
   counts.lands++
   if(plot.level>1)counts.houses++
   counts.upgrades+=Math.max(0,plot.level-2)
  }else if(type==='airport')counts.airports++
  else if(type==='utility')counts.utilities++
 })
 return {map:maps[g.map||'classic'].name,round:g.round,...counts}
}
function eventOption(type,index,context){
 const [title,base,field,unit,cap,description,keywords]=decks[type][index]
 if(field&&!context[field]){
  const [newTitle,newDescription,newKeywords]=unownedEvents[field][base>0?0:1]
  return {id:type+'-'+index,index,title:newTitle,amount:base,rule:'固定 '+Math.abs(base)+' 金币',description:newDescription,keywords:newKeywords}
 }
 const amount=Math.sign(base)*Math.min(cap,Math.abs(base)+(field?context[field]*unit:0))
 const rule=field?'基础 '+Math.abs(base)+' + '+eventLabels[field]+' '+context[field]+' × '+unit+'，上限 '+cap:'固定 '+Math.abs(base)+' 金币'
 return {id:type+'-'+index,index,title,amount,rule,description,keywords}
}
function prepareEvent(g,p,t){
 const deck=decks[t.type],pile=g[t.type+'Pile']??=[]
 if(!pile.length)pile.push(...deck.map((_,i)=>i))
 const indexes=pile.slice(),context=eventContext(g,p),options=[]
 while(indexes.length&&options.length<3){
  const index=indexes.splice(randomInt(indexes.length),1)[0]
  options.push(eventOption(t.type,index,context))
 }
 return {id:randomUUID(),type:t.type,category:t.name,slot:p.slot,seq:g.seq,context,options}
}
function resolveEvent(g,answer){
 const event=g.pendingEvent
 if(!event||g.phase!=='event')return false
 const p=g.players[g.turn]
 if(!p||p.slot!==event.slot)return false
 const card=event.options.find(option=>option.id===answer?.id)||event.options[0]
 const ai=!!answer&&card.id===answer.id
 const pile=g[event.type+'Pile']
 const index=pile.indexOf(card.index)
 check(index>=0,'事件卡已结算')
 pile.splice(index,1)
 const reason=ai?answer.reason:card.description
 p.money+=card.amount
 g.lastEvent={category:event.category,title:card.title,description:reason,amount:card.amount,rule:card.rule,source:ai?'DeepSeek':'内置牌库',slot:p.slot,seq:event.seq}
 delete g.pendingEvent
 phase(g,'end')
 log(g,p.name+' 抽到'+event.category+' · '+card.title+' '+(card.amount>0?'+':'')+card.amount+' 金币（'+card.rule+'）')
 return true
}
function draw(g,p,t){
 g.pendingEvent=prepareEvent(g,p,t)
 phase(g,'event')
 if(!hasEventAI())resolveEvent(g)
}
const defaultCash=10000,defaultBonus=2000
const {randomInt,randomUUID}=require('node:crypto')
function player(id,name,slot,bot=false){return {id,name,slot,bot,pos:0,money:defaultCash,out:false,jailed:0}}
function log(g,t){g.history.unshift(t);g.history.length=Math.min(g.history.length,45)}
function holdings(g,p){return g.plots.reduce((v,a)=>v+(a?.owner===p.id?a.invested:0),0)}
function worth(g,p){return p.money+holdings(g,p)}
function flightInfo(g){
 if(g.phase!=='flight')return null
 const p=g.players[g.turn],tiles=boardFor(g)
 check(tiles[p.pos].type==='airport'&&g.plots[p.pos]?.owner===p.id,'必须停在自己的机场')
 const to=tiles.findIndex((t,i)=>i!==p.pos&&t.type==='airport')
 check(to>=0)
 const owner=g.plots[to]?.owner
 const fee=owner===p.id?0:owner==null?500:1000
 const payee=fee===1000?g.players.find(q=>q.id===owner):null
 return {to,crossesStart:to<p.pos,fee,recipient:payee?.name,canFly:fee===0||p.money>=fee,buyPrice:owner==null?tiles[to].price*2:null}
}
function rent(g,i,level=g.plots[i].level,owner=g.plots[i].owner){
 const t=boardFor(g)[i]
 const base=t.rents[level-1]
 return t.partner!=null&&owner!=null&&g.plots[t.partner]?.owner===owner?Math.round(base*(100+t.bonus)/100):base
}
function usDiscount(g,i,id){
 const us=boardFor(g)[i].discountOwner
 return us!=null&&id!=null&&g.plots[us]?.owner===id
}
function landingRent(g,i){
 const owner=g.players.find(p=>p.id===g.plots[i].owner)
 return owner?.jailed?0:rent(g,i)
}
function rentDue(g,i,id){
 const full=landingRent(g,i)
 return usDiscount(g,i,id)?Math.round(full/2):full
}
function priceAt(g,i,id=g.players[g.turn].id){
 const tile=boardFor(g)[i],plot=g.plots[i]
 if(!plot&&usDiscount(g,i,id))return Math.round(tile.price*70/100)
 if(g.arrival?.to===i&&!plot&&tile.type==='airport')return tile.price*2
 return tile.costs[plot?.level||0]
}
function offer(g,p){
 const i=p.pos,a=g.plots[i],cost=priceAt(g,i)
 if(p.money<cost){log(g,'现金不足，无法投资');return}
 g.offer={cost,label:!a?'购买':a.level===1?'盖房':'升级',after:rent(g,i,(a?.level||0)+1,p.id)}
 phase(g,'buy')
}
function invest(g,p){
 const i=p.pos,t=boardFor(g)[i],a=g.plots[i]
 check(t.price&&(!a||(a.owner===p.id&&a.level<t.rents.length)))
 const cost=priceAt(g,i)
 check(p.money>=cost,'现金不足')
 p.money-=cost
 if(!a)g.plots[i]={owner:p.id,level:1,invested:cost,payments:[cost]}
 else {a.level++;a.invested+=cost;a.payments?.push(cost)}
 const action=!a?'完成购买':a.level===2?'盖好房屋':'升级房屋 '+(a.level-2)+'/3'
 if(!a&&t.partner!=null&&g.plots[t.partner]?.owner===p.id)log(g,p.name+' 集齐'+t.name+'和'+boardFor(g)[t.partner].name+'，两国租金 +'+t.bonus+'%')
 log(g,p.name+' 在'+t.name+action+(!a&&cost<t.price?'（美国地主七折）':'')+' −'+cost+'，租金 '+rent(g,i))
}
function check(ok,msg='当前无法执行该操作'){if(!ok)throw Error(msg)}
function phase(g,v){g.phase=v;g.until=Date.now()+({roll:40000,fork:18000,buy:18000,flight:18000,event:9000,marketOffer:25000,marketGuess:20000,end:4000}[v]||0)}
function debtStatus(g,p){
 const value=holdings(g,p)
 const debtLimit=Math.floor(value/5)
 return {worth:p.money+value,debtLimit,insolvent:!p.out&&p.money < -debtLimit}
}
function liquidate(g,p){
 const {worth:net,insolvent}=debtStatus(g,p)
 if(insolvent){
  const value=net-p.money
  p.out=true
  p.money=net
  g.plots=g.plots.map(a=>a?.owner===p.id?null:a)
  log(g,p.name+' 破产，净资产 '+net+(value?'，名下地产已清空并重新出售':''))
 }
}
function utilityBill(g,collector){
 const tiles=boardFor(g)
 const utilities=tiles.filter((t,i)=>t.type==='utility'&&g.plots[i]?.owner===collector.id)
 if(!utilities.length)return null
 const paired=utilities.length===2
 const rate=paired?3:1
 const totals=new Map()
 g.plots.forEach((plot,i)=>{
  if(!plot||plot.owner===collector.id||plot.level<2||tiles[i].type!=='land')return
  totals.set(plot.owner,(totals.get(plot.owner)||0)+rent(g,i))
 })
 const charges=[]
 for(const player of g.players){
  if(player.out||!totals.has(player.id))continue
  const base=totals.get(player.id)
  charges.push({player,base,fee:Math.round(base*rate/100)})
 }
 const label=paired?'水电费':utilities[0].name==='电力公司'?'电费':'水费'
 return {label,rate,charges,total:charges.reduce((sum,c)=>sum+c.fee,0)}
}
function collectUtilities(g,collector){
 const bill=utilityBill(g,collector)
 if(!bill||!bill.total)return
 // Snapshot all rents before any debtor's properties are returned to the board.
 collector.money+=bill.total
 for(const {player,base,fee} of bill.charges){
  player.money-=fee
  log(g,player.name+' 缴纳'+bill.label+' '+fee+'（房租 '+base+' × '+bill.rate+'%）')
  if(player.money<=0)liquidate(g,player)
 }
 log(g,collector.name+' 收到'+bill.label+' +'+bill.total+'（'+bill.rate+'%）')
}
function standings(g){
 const rows=g.players.map(p=>({
  name:p.name,slot:p.slot,out:p.out,money:p.money,worth:worth(g,p)
 })).sort((a,b)=>Number(a.out)-Number(b.out)||b.worth-a.worth)
 let rank=1
 for(const [i,row] of rows.entries()){
  if(i && (row.out!==rows[i-1].out || row.worth!==rows[i-1].worth))rank=i+1
  row.rank=rank
 }
 return rows
}
function finish(g,reason){
 g.results=standings(g)
 g.endReason=reason
 g.offer=null
 g.arrival=null
 phase(g,'over')
}
function startVote(g,id,now=Date.now()){
 check(g.host===id,'只有房主可以发起结束投票')
 check(!g.vote&&['roll','fork','buy','flight','end'].includes(g.phase),'当前无法发起投票')
 g.vote={
  id:randomUUID(),deadline:now+20000,turnLeft:Math.max(0,g.until-now),
  voters:g.players.filter(p=>!p.bot).map(p=>p.id),votes:{[id]:"yes"}
 }
}
function castVote(g,id,poll,choice,now=Date.now()){
 const vote=g.vote
 check(vote&&vote.id===poll&&now<vote.deadline,'本次投票已结束')
 check(vote.voters.includes(id)&&['yes','no'].includes(choice),'无效投票')
 check(!Object.hasOwn(vote.votes,id),'你已投过票')
 vote.votes[id]=choice
}
function tally(vote){
 const votes=Object.values(vote.votes)
 const yes=votes.filter(v=>v==='yes').length
 return {yes,no:votes.length-yes,abstain:vote.voters.length-votes.length}
}
function resolveVote(g,now=Date.now()){
 const vote=g.vote
 if(!vote||now<vote.deadline)return false
 const result=tally(vote)
 const {yes,no,abstain}=result
 delete g.vote
 g.voteResult={...result,id:vote.id}
 log(g,'结束投票 · 同意 '+yes+'，不同意 '+no+'，弃权 '+abstain+(yes>no?'，本局结束':'，继续游戏'))
 if(yes>no){
  liquidate(g,g.players[g.turn])
  finish(g,'vote')
 }
 else g.until=now+vote.turnLeft
 return true
}
function next(g){
 const p=g.players[g.turn]
 if(p.money<=0)liquidate(g,p)
 if(g.players.filter(q=>!q.out).length<=1)return finish(g,'bankruptcy')
 while(true){
  g.turn=(g.turn+1)%g.players.length
  if(!g.turn){
   if(g.roundLimit && g.round>=g.roundLimit)return finish(g,'rounds')
   g.round++
  }
  const nextPlayer=g.players[g.turn]
  if(nextPlayer.out)continue
  if(!nextPlayer.jailed)break
  nextPlayer.jailed--
  const status=nextPlayer.jailed?'服刑剩余 '+nextPlayer.jailed+' 轮':'刑满出狱，恢复收租'
  log(g,nextPlayer.name+' 跳过本轮，'+status)
 }
 g.trail=[];g.stepsLeft=0
 delete g.market
 phase(g,'roll');g.dice=[];g.offer=null;g.arrival=null
}
function move(g,p,dice){
 g.dice=dice
 g.seq++
 delete g.lastEvent
 g.stepsLeft=dice.reduce((a,b)=>a+b,0)
 g.trail=[]
 log(g,p.name+' 掷出 '+dice.join('+')+'，前进 '+g.stepsLeft+' 格')
 advance(g,p)
}
function advance(g,p,choice){
 const tiles=boardFor(g)
 while(g.stepsLeft>0){
  if(g.map==='global'&&g.network){
   const edges=roadsFor(g)[p.pos].next
   if(edges.length>1&&choice===undefined){
    phase(g,'fork')
    return
   }
   const edge=edges.find(e=>e.to===choice) || edges[0]
   if(choice!==undefined)log(g,p.name+' 选择'+edge.label)
   p.pos=edge.to
   choice=undefined
  }else p.pos=nextPosition(g,p.pos)
  g.stepsLeft--
  g.trail.push(p.pos)
  if(p.pos===0){
   const bonus=g.passBonus??maps[g.map||'classic'].passBonus
   p.money+=bonus
   log(g,p.name+' 经过起点 +'+bonus)
   collectUtilities(g,p)
   if(g.players.filter(q=>!q.out).length===1)return finish(g,'bankruptcy')
  }
 }
 let i=p.pos,t=tiles[i],a=g.plots[i]
 log(g,p.name+' 抵达'+t.name)
 phase(g,'end')
 if(t.price){
 if(a&&a.owner!==p.id){
 let q=g.players.find(q=>q.id===a.owner),v=rentDue(g,i,p.id)
 if(q.jailed){
  log(g,p.name+' 抵达'+t.name+'，'+q.name+' 服刑中，本次免租')
  return
 }
 q.money+=v;p.money-=v
 log(g,p.name+' 向 '+q.name+' 支付'+t.name+'租金 '+v+(usDiscount(g,i,p.id)?'（美国地主半价）':''))
 }else if(a&&t.type==='airport'){
  phase(g,'flight')
 }else if(!a||a.level<t.rents.length){
 offer(g,p)
 }else log(g,t.name+(t.type==='land'?'房屋已满级（3/3）':'已持有，无需缴费'))
 }else if(t.type==='market'){
  if(maxMarketStake(p)>=500)phase(g,'marketOffer')
  else log(g,p.name+' 现金不足500，无法投资股市')
 }else if(decks[t.type])draw(g,p,t)
 else if(t.type==='income'||t.type==='property'){
  const tax=t.tax
  p.money-=tax;log(g,p.name+' 缴纳'+t.name+' '+tax)
 }else if(t.type==='arrest'){
  p.pos=tiles.findIndex(t=>t.type==='jail')
  p.jailed=randomInt(1,6)
  log(g,p.name+' 进牢，随机判定停 '+p.jailed+' 轮')
 }else if(t.type==='jail')log(g,p.name+' 探访监狱，不停回合')
 else if(t.type==='parking')log(g,p.name+' 免费停车，休息一下')
}
function play(g,id,a){
 check(!g.vote,'结束投票中，回合已暂停')
 let p=g.players[g.turn];check(p.id===id)
 if(g.phase==='fork'){
  check(a.op==='branch'&&roadsFor(g)[p.pos].next.some(edge=>edge.to===a.to),'请选择当前路口的路线')
  return advance(g,p,a.to)
 }
 if(g.phase==='marketOffer'){
  if(a.op==='pass')return next(g)
  check(a.op==='marketInvest','请选择投入金额或放弃')
  return investMarket(g,p,a.amount)
 }
 if(g.phase==='marketGuess'){
  check(a.op==='marketGuess','请完成当前猜点')
  return guessMarket(g,p,a.points)
 }
 if(g.phase==='end'&&a.op==='end')return next(g)
 if(g.phase==='flight'){
  check(['fly','pass'].includes(a.op))
  if(a.op==='pass'){log(g,p.name+' 选择留在'+boardFor(g)[p.pos].name);return next(g)}
  const flight=flightInfo(g)
  check(flight.canFly,'现金不足，不能付费乘机')
  const {to,fee}=flight
  if(fee===1000)g.players.find(q=>q.id===g.plots[to].owner).money+=fee
  p.money-=fee
  g.arrival={from:p.pos,to,fee}
  p.pos=to
  const summary=p.name+' 飞抵'+boardFor(g)[to].name+(fee?'，向'+(flight.recipient||'银行')+'支付 '+fee:'，免费')
  log(g,summary+(flight.crossesStart?'，飞越起点无奖励':''))
  if(flight.buyPrice){
   if(p.money>=flight.buyPrice)return offer(g,p)
   log(g,'现金不足，无法购买机场（需 '+flight.buyPrice+'）')
  }
  return next(g)
 }
 if(g.phase==='buy'){
 check(['buy','pass'].includes(a.op))
 if(a.op==='buy')invest(g,p)
 return next(g)
 }
 check(g.phase==='roll'&&a.op==='roll','请先掷骰子，停在地产上才能投资')
 const count=maps[g.map||'classic'].diceCount
 return move(g,p,Array.from({length:count},()=>randomInt(1,7)))
}
function auto(g){
 const p=g.players[g.turn]
 if(g.phase==='event')return resolveEvent(g)
 if(g.phase==='marketOffer'){
  const stake=Math.min(maxMarketStake(p),Math.floor(p.money/10))
  if((p.bot||p.managed)&&stake>=500)return investMarket(g,p,stake)
  return next(g)
 }
 if(g.phase==='marketGuess'){
  const first=randomInt(1,7)
  const second=(first-1+randomInt(1,6))%6+1
  return guessMarket(g,p,[first,second])
 }
 if(g.phase==='fork'){
  const options=roadsFor(g)[p.pos].next
  return play(g,p.id,{op:'branch',to:options[randomInt(options.length)].to})
 }
 if(g.phase==='buy'&&!p.bot&&!p.managed)return play(g,p.id,{op:'pass'})
 if(g.phase==='flight'){
  const flight=flightInfo(g)
  return play(g,p.id,{op:(p.bot||p.managed)&&flight.fee===0&&flight.to>p.pos?'fly':'pass'})
 }
 play(g,p.id,{op:g.phase==='roll'?'roll':g.phase==='end'?'end':p.money>=g.offer.cost+500?'buy':'pass'})
}
module.exports={startVote,castVote,tally,resolveVote,landingRent,debtStatus,standings,utilityBill,usDiscount,rentDue,priceAt,holdings,flightInfo,maps,marketMaps,boardFor,play,auto,tiles,defaultCash,defaultBonus,player,worth,rent,phase,check,log,prepareEvent,resolveEvent}
