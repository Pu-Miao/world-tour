const {eventTitle}=require('./event-writer')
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
const boardFor=g=>maps[g.map||'classic'].tiles
const decks={
 luck:[['贸易分红',900],['航班延误',-500],['投资获利',1200],['补缴关税',-700],['旅行奖励',600],['行李超重',-200],['抽奖中奖',800],['修理汽车',-400],['机票退款',300],['展会签约',1000],['酒店超支',-350],['交通补贴',300]],
 fate:[['生日礼金',400],['医院账单',-300],['遗产到账',1000],['奖学金',600],['公益捐款',-200],['房屋维修',-450],['保险赔偿',700],['搬家费用',-350],['稿费到账',500],['街区义卖',300],['丢失钱包',-500],['交通补贴',300]]
}
function draw(g,p,t){
 const deck=decks[t.type],pile=g[t.type+'Pile']??=[]
 if(!pile.length)pile.push(...deck.map((_,i)=>i))
 const [title,v]=deck[pile.splice(randomInt(pile.length),1)[0]]
 const copy=eventTitle(t.name,title,v)
 p.money+=v;log(g,t.name+' · '+copy+' '+(v>0?'+':'')+v)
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
function phase(g,v){g.phase=v;g.until=Date.now()+({roll:40000,fork:18000,buy:18000,flight:18000,end:4000}[v]||0)}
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
 phase(g,'roll');g.dice=[];g.offer=null;g.arrival=null
}
function move(g,p,dice){
 g.dice=dice
 g.seq++
 g.stepsLeft=dice.reduce((a,b)=>a+b,0)
 g.trail=[]
 log(g,p.name+' 掷出 '+dice.join('+')+'，前进 '+g.stepsLeft+' 格')
 advance(g,p)
}
function advance(g,p,choice){
 const tiles=boardFor(g)
 while(g.stepsLeft>0){
  if(g.map==='global'&&g.network){
   const edges=islands[p.pos].next
   if(edges.length>1&&choice===undefined){
    phase(g,'fork')
    return
   }
   const edge=edges.find(e=>e.to===choice) || edges[0]
   if(choice!==undefined)log(g,p.name+' 选择'+edge.label)
   p.pos=edge.to
   choice=undefined
  }else p.pos=(p.pos+1)%tiles.length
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
  check(a.op==='branch'&&islands[p.pos].next.some(edge=>edge.to===a.to),'请选择当前路口的路线')
  return advance(g,p,a.to)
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
 if(g.phase==='fork'){
  const options=islands[p.pos].next
  return play(g,p.id,{op:'branch',to:options[randomInt(options.length)].to})
 }
 if(g.phase==='buy'&&!p.bot&&!p.managed)return play(g,p.id,{op:'pass'})
 if(g.phase==='flight'){
  const flight=flightInfo(g)
  return play(g,p.id,{op:(p.bot||p.managed)&&flight.fee===0&&flight.to>p.pos?'fly':'pass'})
 }
 play(g,p.id,{op:g.phase==='roll'?'roll':g.phase==='end'?'end':p.money>=g.offer.cost+500?'buy':'pass'})
}
module.exports={startVote,castVote,tally,resolveVote,landingRent,debtStatus,standings,utilityBill,usDiscount,rentDue,priceAt,holdings,flightInfo,maps,boardFor,play,auto,tiles,defaultCash,defaultBonus,player,worth,rent,phase,check,log}
