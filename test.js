const crypto=require('node:crypto'),realRandom=crypto.randomInt
let fixed=1, sentence=1
crypto.randomInt=(...args)=>{
 if(fixed&&args[0]===1){
  if(args[1]===7)return fixed
  if(args[1]===6)return sentence
 }
 return realRandom(...args)
}
const {maps,auto,play,player,worth,tiles,rent}=require('./game')
crypto.randomInt=realRandom
const assert=require('node:assert/strict')
function fresh(n=2){
return {players:Array.from({length:n},(_,i)=>player(i+1,'test'+i,i,true)),plots:Array(tiles.length).fill(null),turn:0,round:1,phase:'roll',passBonus:2000,history:[],seq:0}
}
let g=fresh()
assert.throws(()=>play(g,2,{op:'roll'}))
play(g,1,{op:'roll'})
play(g,1,{op:'buy'})
assert.equal(worth(g,g.players[0]),10000)
play(g,2,{op:'roll'})
assert.equal(g.players[1].money,8920)
assert.equal(g.players[0].money,7480)
play(g,2,{op:'end'})
assert.throws(()=>play(g,1,{op:'build',n:1}))
for(const card of ['step','fast','take','shield'])assert.throws(()=>play(g,1,{op:'card',card,n:1}))
for(const op of ['buy','cash','upgrade'])assert.throws(()=>play(g,1,{op,amount:99999}))
assert.equal(g.players[0].money,7480)
assert.throws(()=>play(g,1,{op:'card',card:'build',n:1}))
assert.equal(rent(g,1),1080)
for(let i of [2])g.plots[i]={owner:1,level:1,invested:600}
assert.equal(rent(g,1),1080)
fixed=null
for(const [map,config] of Object.entries(maps)){
 const countries=config.tiles.filter(t=>t.type==='land')
 assert.equal(new Set(countries.map(t=>t.name)).size,map==='global'?51:14)
 let done=0,rounds=[],paid=0
 for(let n=0;n<300;n++){
 const x=fresh(2+n%(config.capacity-1))
 x.map=map;x.network=map==='global';x.plots=Array(config.tiles.length).fill(null);x.passBonus=config.passBonus
 for(const p of x.players)p.money=config.startCash
 for(let count=0;count<6000&&x.phase!=='over';count++){
  const p=x.players[x.turn]
  assert.ok(!p.out)
  const before=x.seq
  auto(x)
  if(x.seq!==before&&x.history[0].includes('支付'))paid++
  assert.ok(config.tiles[p.pos]&&Number.isFinite(worth(x,p)))
 }
 assert.equal(x.phase==='over',x.players.filter(p=>!p.out).length===1)
 if(x.phase==='over'){done++;rounds.push(x.round)}
 }
 console.log(map,'finished',done,'/300, median rounds',rounds.sort((a,b)=>a-b)[Math.floor(done/2)],'rent transfers',paid)
}
fixed=1
const world={...fresh(),map:'global',plots:Array(68).fill(null),passBonus:3000}
world.players[0].pos=66
play(world,1,{op:'roll'})
assert.deepEqual(world.dice,[1,1]);assert.equal(world.players[0].pos,0);assert.equal(world.players[0].money,13000)
play(world,1,{op:'end'})
world.players[1].pos=28
play(world,2,{op:'roll'})
assert.equal(world.players[1].pos,11)
const crossing={...fresh(),map:'global',plots:Array(68).fill(null),passBonus:3000}
crossing.players[0].pos=67
play(crossing,1,{op:'roll'})
assert.equal(crossing.players[0].pos,1);assert.equal(crossing.players[0].money,13000)
fixed=6
const twelve={...fresh(),map:'global',plots:Array(68).fill(null),passBonus:3000}
play(twelve,1,{op:'roll'})
assert.deepEqual(twelve.dice,[6,6]);assert.equal(twelve.players[0].pos,12)
fixed=1
for(const [id,config] of Object.entries(maps)){
 for(const [i,t] of config.tiles.entries()){
  if(t.type!=='land')continue
  let fee=t.price*3/10
  assert.equal(t.rents.length,5)
  for(let n=0;n<5;n++){
   if(n===1)fee=t.price/2
   if(n>1)fee+=Math.floor((fee*3+5)/10)
   assert.equal(t.rents[n],fee)
   const x={...fresh(),map:id,plots:Array(config.tiles.length).fill(null)}
   x.players[0].money=100000;x.players[0].pos=(i-config.diceCount+config.tiles.length)%config.tiles.length
   x.plots[i]={owner:2,level:n+1,invested:t.price}
   play(x,1,{op:'roll'})
   assert.equal(x.players[0].money,100000+(i<config.diceCount?x.passBonus:0)-fee)
   assert.equal(x.players[1].money,10000+fee)
   config.tiles.forEach((other,j)=>{if(other.price&&j!==i)x.plots[j]={owner:2,level:1,invested:other.price}})
   const paired=t.name==='美国'||t.name==='日本'
   assert.equal(rent(x,i),paired?Math.round(fee*1.3):['中国','俄罗斯'].includes(t.name)?Math.round(fee*1.5):fee)
  }
 }
}
const costs=[3600,1800,2340,3042,3955]
const fees=[1080,1800,2340,3042,3955]
const r=fresh(),[buyer,visitor]=r.players
visitor.money=90000
function landOnChina(){
 const p=r.players[r.turn]
 p.pos=0
 play(r,p.id,{op:'roll'})
}
for(const [index,fee] of fees.entries()){
 landOnChina()
 assert.equal(r.phase,'buy')
 assert.equal(r.offer.label,['购买','盖房','升级','升级','升级'][index])
 assert.equal(r.offer.after,fee)
 const cash=buyer.money
 play(r,1,{op:'buy'})
 assert.equal(buyer.money,cash-costs[index])
 assert.equal(r.plots[1].level,index+1)
 assert.equal(worth(r,buyer),cash+costs.slice(0,index).reduce((sum,v)=>sum+v,0))
 assert.throws(()=>play(r,1,{op:'buy'}))
 assert.equal(rent(r,1),fee)
 const from=visitor.money,to=buyer.money
 landOnChina()
 assert.equal(visitor.money,from-fee)
 assert.equal(buyer.money,to+fee)
 play(r,2,{op:'end'})
 assert.throws(()=>play(r,1,{op:'build',n:1}))
}
landOnChina()
assert.equal(r.phase,'end')
assert.throws(()=>play(r,1,{op:'buy'}))
assert.equal(r.plots[1].level,5)
for(const mode of ['pass','poor','passing']){
 const x=fresh()
 x.plots[1]={owner:1,level:1,invested:600}
 if(mode==='poor')x.players[0].money=1799
 fixed=mode==='passing'?2:1
 play(x,1,{op:'roll'})
 if(mode==='poor')assert.equal(x.phase,'end')
 else play(x,1,{op:'pass'})
 assert.equal(x.plots[1].level,1)
}
console.log('Purchase, first construction, 3 upgrades, cap, no shortcuts and rent transfers passed')

fixed=1
for(const [i,t] of tiles.entries()){
 if(t.type!=='land')continue
 const prices=[t.price,t.price/2]
 while(prices.length<5)prices.push(prices.at(-1)+Math.floor((prices.at(-1)*3+5)/10))
 assert.deepEqual(t.costs,prices)
 const x=fresh(),p=x.players[0];p.money=20000
 for(const fee of prices){
  x.turn=0;p.pos=i-1
  play(x,1,{op:'roll'})
  assert.equal(x.offer.cost,fee)
  const before=p.money
  play(x,1,{op:'buy',cost:0})
  assert.equal(p.money,before-fee)
  assert.equal(worth(x,p),20000)
 }
 assert.equal(x.plots[i].invested,prices.reduce((sum,c)=>sum+c,0))
 console.log(t.name,...prices,x.plots[i].invested)
}

assert.equal(tiles.length,30)
assert.equal(tiles.filter(t=>t.type==='land').length,14)
function land(x,i){
 fixed=1
 x.players[x.turn].pos=(i+tiles.length-1)%tiles.length
 play(x,x.players[x.turn].id,{op:'roll'})
}
for(const [a,b,v] of [[5,21,667],[10,26,375]]){
 const x=fresh()
 land(x,a);play(x,1,{op:'buy'})
 assert.equal(rent(x,a),v)
 land(x,a);assert.equal(x.players[1].money,10000-v);play(x,2,{op:'end'})
 land(x,b);assert.equal(x.offer.after,v);play(x,1,{op:'buy'})
 assert.equal(rent(x,a),v);assert.equal(rent(x,b),v)
 land(x,b);assert.equal(x.players[1].money,10000-2*v);play(x,2,{op:'end'})
 land(x,b);assert.equal(x.phase,a===5?'flight':'end');assert.throws(()=>play(x,1,{op:'buy'}))
}
const prison=fresh()
land(prison,24);assert.equal(prison.players[0].pos,9);assert.ok(prison.players[0].jailed)
play(prison,1,{op:'end'});land(prison,9);assert.ok(!prison.players[1].jailed)
play(prison,2,{op:'end'});assert.equal(prison.turn,1);assert.ok(!prison.players[0].jailed)
land(prison,15);assert.equal(prison.players[1].money,10000);play(prison,2,{op:'end'})
assert.equal(prison.turn,0)
const taxes=fresh()
land(taxes,12);assert.equal(taxes.players[0].money,9300);play(taxes,1,{op:'end'})
taxes.plots[1]={owner:2,level:2,invested:840}
land(taxes,20);assert.equal(taxes.players[1].money,9300)
const start=fresh();land(start,0);assert.equal(start.players[0].money,12000)
for(const amount of [0,1234,2000,9999999]){
 const y=fresh();y.passBonus=amount;y.round=30;y.turn=1;y.players[1].pos=29
 fixed=2;play(y,2,{op:'roll'})
 assert.equal(y.players[1].money,10000+amount)
 play(y,2,{op:'pass'});assert.equal(y.round,31);assert.equal(y.phase,'roll')
 land(y,0);assert.equal(y.players[0].money,10000+amount)
 play(y,1,{op:'end'});land(y,0)
 assert.equal(y.players[1].money,10000+2*amount)
}
const final=fresh();final.round=1000;final.players[1].money=1
land(final,1);play(final,1,{op:'buy'});land(final,1);play(final,2,{op:'end'})
assert.equal(final.phase,'over');assert.ok(final.players[1].out)
console.log('Unlimited rounds, bankruptcy, crossing and landing bonuses passed')
for(const i of [3,6]){
 const x=fresh()
 for(let j=0;j<13;j++){
  land(x,i)
  assert.equal(x[tiles[i].type+'Pile'].length,11-j%12)
  play(x,x.players[x.turn].id,{op:'end'})
 }
}
console.log('30 tiles, both facility pairs, jail, parking, taxes, start and both decks passed')

assert.deepEqual(tiles.filter(t=>t.price).map(t=>[t.name,t.price]),[['中国', 3600], ['韩国', 1000], ['澳大利亚', 1600], ['夏威夷机场', 2000], ['埃及', 2000], ['南非', 2200], ['电力公司', 1200], ['阿根廷', 2400], ['法国', 2600], ['西班牙', 2200], ['英国', 2400], ['意大利', 3000], ['伦敦机场', 2000], ['瑞士', 1600], ['俄罗斯', 3200], ['自来水厂', 1200], ['美国', 2200], ['日本', 1400]])
for(const i of [12,20]){
 const x=fresh();x.players[0].money=699;land(x,i)
 assert.equal(x.players[0].money,-1)
 play(x,1,{op:'end'});assert.ok(x.players[0].out)
}

const {flightInfo}=require('./game')
function airportRoom(map,owner,cash,reverse=false){
 const m=maps[map],x={...fresh(),map,plots:Array(m.tiles.length).fill(null),passBonus:m.passBonus}
 const airports=m.tiles.flatMap((t,i)=>t.type==='airport'?[i]:[])
 const [from,to]=reverse?airports.reverse():airports
 x.players[0].money=cash;x.players[0].pos=from-m.diceCount
 x.plots[from]={owner:1,level:1,invested:2000}
 if(owner)x.plots[to]={owner,level:1,invested:2000}
 fixed=1
 play(x,1,{op:'roll'})
 return {x,from,to}
}
for(const map of ['classic','global']){
 for(const reverse of [true,false])for(const [owner,fee] of [[1,0],[2,1000],[null,500]]){
  const {x,from,to}=airportRoom(map,owner,2000,reverse)
  assert.equal(x.phase,'flight');assert.equal(flightInfo(x).to,to);assert.equal(flightInfo(x).fee,fee)
  assert.throws(()=>play(x,2,{op:'fly'}))
  play(x,1,{op:'fly',fee:0,to:0})
  assert.equal(x.players[0].pos,to);assert.equal(x.players[0].money,2000-fee)
  assert.equal(x.players[1].money,owner===2?11000:10000)
  if(!owner&&x.players[0].money>=4000){
   assert.equal(x.phase,'buy');play(x,1,{op:'pass'})
  }
  assert.equal(x.turn,1);assert.equal(x.phase,'roll')
  assert.throws(()=>play(x,1,{op:'fly'}))
  const other=airportRoom(map,owner,fee-1).x
  if(fee){
   assert.throws(()=>play(other,1,{op:'fly'}))
   assert.equal(other.players[0].money,fee-1)
   play(other,1,{op:'pass'})
  }else play(other,1,{op:'fly'})
 }
 for(const reverse of [true,false]){
  const {x,to}=airportRoom(map,null,4500,reverse)
  x.passBonus=maps[map].passBonus
  assert.equal(flightInfo(x).bonus,undefined)
  play(x,1,{op:'fly'})
  assert.equal(x.phase,'buy');assert.equal(x.offer.cost,4000)
  assert.equal(x.offer.after,667);assert.equal(x.players[0].money,4000)
  assert.throws(()=>play(x,1,{op:'fly'}))
  play(x,1,{op:'buy',cost:1})
  assert.equal(x.players[0].money,0)
  assert.equal(x.plots[to].invested,4000)
  assert.equal(x.turn,1);assert.equal(x.phase,'roll');assert.equal(x.arrival,null)
 }
 for(const option of ['pass','timeout']){
  const {x,to}=airportRoom(map,null,10000)
  x.players[0].bot=false
  play(x,1,{op:'fly'})
  if(option==='pass')play(x,1,{op:'pass'})
  else auto(x)
  assert.equal(x.plots[to],null);assert.equal(x.players[0].money,9500)
  assert.equal(x.turn,1)
 }
 const almost=airportRoom(map,null,4499,true)
 play(almost.x,1,{op:'fly'})
 assert.equal(almost.x.players[0].money,3999);assert.equal(almost.x.turn,1)
 const timeout=airportRoom(map,2,2000)
 auto(timeout.x);assert.equal(timeout.x.players[0].pos,timeout.from);assert.equal(timeout.x.players[0].money,2000)
}
const debt=fresh()
debt.plots[5]={owner:1,level:1,invested:2000}
debt.plots[25]={owner:1,level:4,invested:9584}
debt.players[0].money=-1200
land(debt,12);assert.equal(debt.players[0].money,-1900)
play(debt,1,{op:'end'});assert.equal(debt.players[0].out,false)
land(debt,15);play(debt,2,{op:'end'})
land(debt,1);assert.equal(debt.phase,'end');assert.throws(()=>play(debt,1,{op:'buy'}))
play(debt,1,{op:'end'});land(debt,15);play(debt,2,{op:'end'})
land(debt,0);assert.equal(debt.players[0].money,100);assert.equal(worth(debt,debt.players[0]),11684)
for(const startCash of [681,680,679]){
 const x=fresh()
 x.players[0].money=startCash
 x.plots[5]={owner:1,level:1,invested:2000}
 x.plots[1]={owner:2,level:1,invested:3600}
 land(x,1);assert.equal(x.players[1].money,11080);assert.equal(x.players[0].money,startCash-1080)
 play(x,1,{op:'end'})
 assert.equal(x.players[0].out,startCash<680)
 assert.equal(x.plots[5]===null,startCash<680)
 assert.equal(worth(x,x.players[0]),startCash+920)
}
const recovery=fresh()
recovery.players[1].money=-700;recovery.plots[1]={owner:2,level:1,invested:3600}
land(recovery,1);assert.equal(recovery.players[1].money,380)
console.log('Both airport directions, fares, optional flight, debt recovery, transfers, 1:5 and excess liquidation passed')

for(const level of [0,1,2,3,4]){
 const x=fresh()
 const p=x.players[0]
 p.bot=false
 if(level)x.plots[1]={owner:1,level,invested:3600}
 land(x,1)
 assert.equal(x.phase,'buy')
 auto(x)
 assert.equal(x.turn,1)
 assert.equal(p.money,10000)
 assert.equal(x.plots[1]?.level||0,level)
}
console.log('All human purchase and upgrade timeouts default to pass')

for(const [map,config] of Object.entries(maps)){
 const back=airportRoom(map,1,10000,true)
 assert.equal(flightInfo(back.x).crossesStart,true)
 play(back.x,1,{op:'fly'})
 assert.equal(back.x.players[0].money,10000)
 assert.equal(back.x.players[0].pos,back.to)
 const out=airportRoom(map,1,10000)
 const x=out.x
 assert.equal(flightInfo(x).crossesStart,false)
 play(x,1,{op:'fly'})
 assert.equal(x.players[0].money,10000)
 assert.equal(x.players[0].pos,out.to)
 // Finish a lap with actual rolls from London. Every intermediate stop is an unowned country.
 const steps=map==='classic'?[4,4,1]:[3,4,4,4]
 for(const points of steps){
  x.players[1].pos=1
  fixed=1
  play(x,2,{op:'roll'})
  play(x,2,{op:'pass'})
  fixed=points
  const before=x.players[0].money
  play(x,1,{op:'roll'})
  const pos=x.players[0].pos
  if(pos===0){assert.equal(x.players[0].money,before+config.passBonus);break}
  assert.equal(x.players[0].money,before)
  play(x,1,{op:'pass'})
 }
 assert.equal(x.players[0].pos,0)
 assert.equal(x.players[0].money,10000+config.passBonus)
 console.log(map,'London to Hawaii no bonus; Hawaii to London then walked to start +',config.passBonus)
}


for(const [id,config] of Object.entries(maps)){
 const us=config.tiles.findIndex(t=>t.name==='美国'),jp=config.tiles.findIndex(t=>t.name==='日本')
 for(const [first,second] of [[us,jp],[jp,us]]){
  const x={...fresh(),map:id,plots:Array(config.tiles.length).fill(null)}
  const [p,q]=x.players
  const step=i=>{x.players[x.turn].pos=i-config.diceCount;play(x,x.players[x.turn].id,{op:'roll'})}
  fixed=1
  x.plots[first]={owner:1,level:1,invested:config.tiles[first].price}
  const base=i=>config.tiles[i].rents[0]
  const enhanced=i=>i===us?858:546
  assert.equal(rent(x,first),base(first))
  step(second)
  assert.equal(x.offer.after,enhanced(second))
  play(x,1,{op:'buy'})
  for(const target of [first,second]){
   const cash=p.money,other=q.money
   step(target)
   assert.equal(p.money,cash+enhanced(target))
   assert.equal(q.money,other-enhanced(target))
   play(x,2,{op:'end'})
   step(first);assert.equal(x.offer.after,Math.round(config.tiles[first].rents[1]*1.3));play(x,1,{op:'pass'})
  }
  x.plots[second].owner=2
  assert.equal(rent(x,first),base(first));assert.equal(rent(x,second),base(second))
  x.plots[second]=null
  assert.equal(rent(x,first),base(first))
 }
 console.log(id,'US and Japan: +30% both orders, transfers and removal passed')
}

for(const [map,m] of Object.entries(maps)){
 const country=name=>m.tiles.findIndex(t=>t.name===name)
 const us=country('美国'),jp=country('日本'),kr=country('韩国'),cn=country('中国'),ru=country('俄罗斯')
 const room=()=>({...fresh(),map,passBonus:0,plots:Array(m.tiles.length).fill(null)})
 const own=(g,i,id,level=1)=>g.plots[i]={owner:id,level,invested:m.tiles[i].costs.slice(0,level).reduce((s,c)=>s+c,0)}
 function arrive(g,i){
  const p=g.players[g.turn]
  p.pos=(i+m.tiles.length-m.diceCount)%m.tiles.length
  fixed=1;play(g,p.id,{op:'roll'})
 }
 for(const [first,second] of [[cn,ru],[ru,cn]]){
  const x=room()
  own(x,first,1)
  arrive(x,second)
  assert.equal(x.offer.cost,m.tiles[second].price)
  assert.equal(x.offer.after,second===cn?1620:1440)
  play(x,1,{op:'buy'})
  assert.equal(rent(x,first),first===cn?1620:1440)
  for(const i of [first,second]){
   const before=x.players[0].money
   arrive(x,i)
   assert.equal(x.players[0].money-before,i===cn?1620:1440)
   play(x,2,{op:'end'})
   arrive(x,i);assert.equal(x.offer.after,Math.round(m.tiles[i].rents[1]*1.5));play(x,1,{op:'pass'})
  }
  x.plots[first]=null
  assert.equal(rent(x,second),m.tiles[second].rents[0])
 }
 for(const i of [jp,kr]){
  const cost=i===jp?980:700
  const x=room()
  own(x,us,1);x.players[0].money=cost
  const total=worth(x,x.players[0])
  arrive(x,i);assert.equal(x.offer.cost,cost)
  assert.equal(x.offer.after,i===jp?546:300)
  play(x,1,{op:'buy'})
  assert.equal(x.players[0].money,0)
  assert.equal(x.plots[i].invested,cost)
  assert.equal(worth(x,x.players[0]),total)
  x.turn=0;x.players[0].money=5000
  arrive(x,i);assert.equal(x.offer.cost,m.tiles[i].costs[1])
  play(x,1,{op:'buy'})
  assert.equal(x.plots[i].invested,cost+m.tiles[i].costs[1])
  const poor=room();own(poor,us,1);poor.players[0].money=cost-1
  arrive(poor,i);assert.equal(poor.phase,'end')
  for(let level=1;level<=5;level++){
   const y=room()
   own(y,us,1);own(y,i,2,level)
   const full=m.tiles[i].rents[level-1],amount=Math.round(full/2)
   arrive(y,i)
   assert.equal(y.players[0].money,10000-amount)
   assert.equal(y.players[1].money,10000+amount)
   y.plots[us]=null;y.phase='roll'
   arrive(y,i);assert.equal(y.players[1].money,10000+amount+full)
  }
 }
 console.log(map,'China + Russia both orders, US owner discounted rent and purchase for Japan/Korea passed')
}

for(const [map,config] of Object.entries(maps)){
 const index=name=>config.tiles.findIndex(t=>t.name===name)
 function setup(){
  const x={...fresh(4),map,plots:Array(config.tiles.length).fill(null),passBonus:config.passBonus}
  x.players.forEach(p=>{p.money=config.startCash;p.pos=config.tiles.length-config.diceCount})
  return x
 }
 function assign(x,name,owner,level=1){
  const i=index(name)
  x.plots[i]={owner,level,invested:config.tiles[i].costs.slice(0,level).reduce((a,b)=>a+b)}
 }
 fixed=1
 for(const facilities of [['电力公司'],['自来水厂'],['电力公司','自来水厂']]){
  const x=setup(),[collector,payer,landOnly,upgraded]=x.players
  facilities.forEach(name=>assign(x,name,1))
  assign(x,'日本',1,3)
  assign(x,'中国',2)
  assign(x,'俄罗斯',2)
  assign(x,'韩国',3)
  assign(x,'伦敦机场',3)
  assert.equal(require('./game').utilityBill(x,collector).total,0)
  assign(x,'中国',2,2)
  assign(x,'英国',4,3)
  assign(x,'埃及',4,2)
  const rate=facilities.length===2?3:1
  const chargeA=Math.round(2700*rate/100)
  const chargeB=Math.round((1560+1000)*rate/100)
  play(x,1,{op:'roll'})
  assert.equal(payer.money,config.startCash-chargeA)
  assert.equal(upgraded.money,config.startCash-chargeB)
  assert.equal(landOnly.money,config.startCash)
  assert.equal(collector.money,config.startCash+config.passBonus+chargeA+chargeB)
  play(x,1,{op:'end'})
  assert.equal(payer.money,config.startCash-chargeA)
 }
 const split=setup()
 assign(split,'电力公司',1);assign(split,'自来水厂',2);assign(split,'中国',3,2)
 split.passBonus=0
 play(split,1,{op:'roll'});play(split,1,{op:'end'})
 play(split,2,{op:'roll'})
 assert.equal(split.players[0].money,config.startCash+18)
 assert.equal(split.players[1].money,config.startCash+18)
 assert.equal(split.players[2].money,config.startCash-36)
 const bankrupt=setup()
 assign(bankrupt,'电力公司',1);assign(bankrupt,'中国',2,2)
 bankrupt.players[1].money=-1063
 if(config.diceCount>1)bankrupt.players[0].pos++
 play(bankrupt,1,{op:'roll'})
 assert.equal(bankrupt.players[1].out,true)
 assert.equal(bankrupt.plots[index('中国')],null)
 assert.equal(bankrupt.players[0].money,config.startCash+config.passBonus+18)
 const flying=setup()
 assign(flying,'电力公司',1);assign(flying,'中国',2,2)
 assign(flying,'夏威夷机场',1);assign(flying,'伦敦机场',1)
 flying.players[0].pos=index('伦敦机场')-config.diceCount
 play(flying,1,{op:'roll'});play(flying,1,{op:'fly'})
 assert.equal(flying.players[1].money,config.startCash)
 console.log(map,'utility fees: empty land, own houses, mixed houses, 1%, 3%, split, bankruptcy, flight passed')
}

for(const [map,config] of Object.entries(maps)){
 const x={...fresh(3),map,plots:Array(config.tiles.length).fill(null),passBonus:0}
 const at=name=>config.tiles.findIndex(t=>t.name===name)
 const power=at('电力公司'),water=at('自来水厂'),port=at('伦敦机场'),china=at('中国')
 const own=(i,owner,level=1)=>{
  const payments=config.tiles[i].costs.slice(0,level)
  x.plots[i]={owner,level,payments,invested:payments.reduce((sum,v)=>sum+v,0)}
 }
 own(power,1);own(water,2);own(port,2);own(china,2,5)
 x.players[1].money=1-worth(x,x.players[1])+x.players[1].money
 x.players[0].pos=x.plots.length-config.diceCount
 fixed=1
 play(x,1,{op:'roll'})
 assert.ok(x.players[1].out)
 for(const i of [water,port,china])assert.equal(x.plots[i],null)
 assert.equal(x.plots[power].owner,1)
 play(x,1,{op:'end'});assert.equal(x.turn,2)
 x.players[2].pos=(china+x.plots.length-config.diceCount)%x.plots.length
 play(x,3,{op:'roll'})
 assert.equal(x.offer.label,'购买')
 assert.equal(x.offer.cost,3600);assert.equal(x.offer.after,1080)
 play(x,3,{op:'buy'})
 assert.deepEqual(x.plots[china],{owner:3,level:1,invested:3600,payments:[3600]})
 console.log(map,'bankruptcy clears housing, land, airport and utility, then new owner buys vacant plot')
}

for(const [map,m] of Object.entries(maps)){
 const x={...fresh(4),map,roundLimit:2,plots:Array(m.tiles.length).fill(null)}
 x.players[0].money=3000
 x.players[1].money=8000
 x.players[2].money=9000
 x.players[3].money=7000
 x.plots[1]={owner:1,level:3,invested:6000}
 for(let i=0;i<7;i++){
  assert.equal(x.phase,'roll')
  assert.equal(x.turn,i%4)
  x.players[x.turn].pos=m.tiles.findIndex(t=>t.type==='parking')-m.diceCount
  play(x,x.turn+1,{op:'roll'})
  if(i===6)x.players[3].jailed=5
  play(x,x.turn+1,{op:'end'})
 }
 assert.equal(x.round,2)
 assert.equal(x.phase,'over')
 assert.deepEqual(x.results.map(r=>r.rank),[1,1,3,4])
 assert.deepEqual(x.results.map(r=>r.worth),[9000,9000,8000,7000])
 const finalBuy={...fresh(),map,roundLimit:1,turn:1,plots:Array(m.tiles.length).fill(null)}
 play(finalBuy,2,{op:'roll'})
 assert.equal(finalBuy.phase,'buy')
 play(finalBuy,2,{op:'buy'})
 assert.equal(finalBuy.phase,'over')
 assert.equal(finalBuy.results[1].worth,10000)
 console.log(map,'round limits, final decision, jail, net worth and ties passed')
}

for(const map of ['classic','global']){
 for(const debt of [5999,6000,6001]){
  const x={...fresh(),map,plots:Array(maps[map].tiles.length).fill(null),phase:'end'}
  x.plots[1]={owner:1,invested:30000,level:5}
  x.players[0].money=-debt
  assert.equal(require('./game').debtStatus(x,x.players[0]).debtLimit,6000)
  play(x,1,{op:'end'})
  assert.equal(x.players[0].out,debt>6000)
  if(debt>6000){
   assert.equal(x.plots[1],null)
   assert.equal(x.results[0].slot,1)
   assert.equal(x.results[1].rank,2)
  }
 }
}
console.log('1:5 boundary and elimination ranking passed')

for(const [map,m] of Object.entries(maps)){
 const index=type=>m.tiles.findIndex(t=>t.type===type)
 for(sentence=1;sentence<=5;sentence++)for(const type of ['land','airport','utility']){
  const x={...fresh(),map,plots:Array(m.tiles.length).fill(null),passBonus:0}
  const i=index(type),level=type==='land'?5:1
  x.plots[i]={owner:1,level,invested:10000}
  const [owner,guest]=x.players
  const rollTo=(p,t)=>{
   p.pos=(t+m.tiles.length-m.diceCount)%m.tiles.length
   fixed=1
   play(x,p.id,{op:'roll'})
  }
  rollTo(owner,index('arrest'))
  play(x,1,{op:'end'})
  for(let left=sentence;left>0;left--){
   assert.equal(owner.jailed,left)
   assert.equal(x.turn,1)
   rollTo(guest,i)
   assert.equal(guest.money,10000);assert.equal(owner.money,10000)
   assert.match(x.history[0],/免租/)
   assert.equal(x.plots[i].owner,1)
   play(x,2,{op:'end'})
  }
  assert.equal(owner.jailed,0)
  rollTo(guest,i)
  assert.equal(guest.money,10000-rent(x,i))
  assert.equal(owner.money,10000+rent(x,i))
 }
 sentence=1
 const allJailed={...fresh(),map,plots:Array(m.tiles.length).fill(null),phase:'end'}
 allJailed.players[0].jailed=5
 allJailed.players[1].jailed=3
 play(allJailed,1,{op:'end'})
 assert.equal(allJailed.turn,1)
 assert.equal(allJailed.players[0].jailed,2)
 assert.equal(allJailed.players[1].jailed,0)
 console.log(map,'sentences 1-5, rent suspension, release and all jailed passed')
}

const {startVote,castVote,resolveVote}=require('./game')
for(const phase of ['roll','buy','flight','end']){
 for(const choices of [[],['no'],['no','no'],['no','yes']]){
  const x=fresh(4)
  x.host=1;x.phase=phase;x.until=11000
  for(const p of x.players.slice(0,3))p.bot=false
  x.players[0].money=4000
  x.plots[1]={owner:1,level:3,invested:7740}
  assert.throws(()=>startVote(x,2,1000))
  startVote(x,1,1000)
  const id=x.vote.id
  assert.equal(x.vote.deadline,21000)
  assert.throws(()=>startVote(x,1,1100))
  assert.throws(()=>play(x,1,{op:'roll'}))
  assert.throws(()=>castVote(x,4,id,'yes',1500))
  assert.throws(()=>castVote(x,1,'old','yes',1500))
  choices.forEach((choice,i)=>castVote(x,i+2,id,choice,2000))
  assert.throws(()=>castVote(x,1,id,'no',2500))
  assert.throws(()=>castVote(x,3,id,'yes',21000))
  assert.equal(resolveVote(x,20999),false)
  assert.equal(resolveVote(x,21000),true)
  assert.equal(resolveVote(x,21001),false)
  assert.equal(x.voteResult.abstain,2-choices.length)
  if(!choices.length||choices.includes("yes")){
   assert.equal(x.endReason,'vote')
   assert.equal(x.results[0].worth,11740)
   assert.equal(x.results[0].money,4000)
  }else{
   assert.equal(x.until,31000)
   assert.equal(x.phase,phase)
   assert.equal(x.turn,0)
  }
 }
}
console.log('Vote deadline, pause, rejection, ties, abstentions and net worth passed')

const roads=maps.global.roads
const reachable=new Set()
const lengths=[]
function visit(i,path){
 if(i===0&&path.length){lengths.push(path.length);return}
 assert.ok(!path.includes(i))
 reachable.add(i)
 for(const edge of roads[i].next)visit(edge.to,[...path,i])
}
visit(0,[])
assert.equal(reachable.size,68)
console.log('Routes',lengths.length,'min/max',Math.min(...lengths),Math.max(...lengths))
for(const [i,node] of roads.entries()){
 if(node.next.length===1)continue
 for(const edge of node.next){
  const x={...fresh(),map:'global',network:true,plots:Array(68).fill(null)}
  x.players[0].pos=i
  fixed=1
  play(x,1,{op:'roll'})
  assert.equal(x.phase,'fork')
  assert.throws(()=>play(x,2,{op:'branch',to:edge.to}))
  assert.throws(()=>play(x,1,{op:'branch',to:999}))
  play(x,1,{op:'branch',to:edge.to})
  assert.equal(x.trail[0],edge.to)
  assert.equal(x.stepsLeft,0)
 }
}
const cross={...fresh(),map:'global',network:true,passBonus:3000,plots:Array(68).fill(null)}
cross.players[0].pos=67
fixed=1
play(cross,1,{op:'roll'})
assert.equal(cross.players[0].money,13000)
assert.equal(cross.stepsLeft,1)
play(cross,1,{op:'branch',to:1})
assert.equal(cross.players[0].money,13000)
assert.equal(cross.phase,'buy')
console.log('Fork validation, remaining moves and start bonus passed')
