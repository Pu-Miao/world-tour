const assert=require('node:assert/strict')
const crypto=require('node:crypto'),original=crypto.randomInt
let rolled=1
crypto.randomInt=(min,max)=>{assert.deepEqual([min,max],[1,7]);return rolled}
const {marketMaps,maps,player,play,auto}=require('./game')
crypto.randomInt=original

function room(map,target,cash=1000){
 const config=marketMaps[map]
 const g={map,marketMap:true,network:map==='global',players:[player(1,'甲',0),player(2,'乙',1)],plots:config.tiles.map(()=>null),turn:0,phase:'roll',round:1,seq:0,history:[]}
 const p=g.players[0]
 p.money=cash
 if(g.network){
  const parent=config.roads.findIndex(r=>r.next.some(e=>e.to===target))
  p.pos=config.roads.findIndex(r=>r.next.some(e=>e.to===parent))
  play(g,1,{op:'roll'})
  if(g.phase==='fork')play(g,1,{op:'branch',to:p.pos===parent?target:parent})
  if(g.phase==='fork')play(g,1,{op:'branch',to:target})
 }else{
  p.pos=config.order[config.order.indexOf(target)-1]
  play(g,1,{op:'roll'})
 }
 assert.equal(p.pos,target)
 return g
}

for(const [map,config] of Object.entries(marketMaps)){
 const base=maps[map]
 assert.deepEqual(config.tiles.slice(0,base.tiles.length),base.tiles)
 for(let i=base.tiles.length;i<config.tiles.length;i++){
  assert.equal(config.tiles[i].type,'market')
  assert.equal(room(map,i).phase,'marketOffer')
 }
 for(const [hits,payout] of [[0,0],[1,251],[2,1503],[3,4008]]){
  const g=room(map,base.tiles.length)
  assert.throws(()=>play(g,2,{op:'marketInvest',amount:501}))
  for(const amount of [499,1001,500.5,'501'])assert.throws(()=>play(g,1,{op:'marketInvest',amount}))
  play(g,1,{op:'marketInvest',amount:501})
  assert.equal(g.players[0].money,499)
  assert.throws(()=>play(g,1,{op:'marketGuess',point:7}))
  assert.throws(()=>play(g,1,{op:'pass'}))
  const resumed=JSON.parse(JSON.stringify(g))
  for(let i=0;i<3;i++)play(resumed,1,{op:'marketGuess',point:i<hits?1:2})
  assert.equal(resumed.players[0].money,499+payout)
  assert.equal(resumed.market.payout,payout)
  assert.equal(resumed.players[0].marketStats.returned,payout)
  const notice=resumed.marketNotice
  if(hits===1)assert.equal(notice,undefined)
  else{
   assert.equal(notice.loss,hits===0)
   assert.equal(notice.headline,hits===0?'股市有风险，投资需谨慎':'搏一搏，单车变摩托')
   assert.equal(notice.message,'甲玩家'+(hits===0?'血亏501':hits===2?'赢了1,002':'赢了3,507')+'金币')
   assert.ok(resumed.history[0].includes(notice.message))
  }
  assert.throws(()=>play(resumed,1,{op:'marketGuess',point:1}))
  play(resumed,1,{op:'end'})
  assert.equal(resumed.market,undefined)
 }
 const poor=room(map,base.tiles.length,499)
 assert.equal(poor.phase,'end')
 const timeout=room(map,base.tiles.length)
 auto(timeout)
 assert.equal(timeout.players[0].money,1000)
 assert.equal(timeout.turn,1)
 const automatic=room(map,base.tiles.length,5000)
 automatic.players[0].managed=true
 auto(automatic)
 for(let i=0;i<3;i++)auto(automatic)
 assert.equal(automatic.market.payout,4000)
}
console.log('Both stock markets: all landing tiles, cash validation, payouts, save resume, timeouts and computer moves passed')
