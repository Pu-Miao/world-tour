const assert=require('node:assert/strict')
const {maps,player,prepareEvent,resolveEvent}=require('./game')
const {chooseEvent}=require('./event-writer')

function fixture(type='luck'){
 const p=player(1,'test',0),tiles=maps.classic.tiles
 const g={map:'classic',round:6,seq:1,turn:0,players:[p,player(2,'other',1)],plots:Array(tiles.length).fill(null),phase:'event',history:[]}
 for(const [name,level] of [['中国',3],['韩国',1],['夏威夷机场',1],['电力公司',1]]){
  const i=tiles.findIndex(t=>t.name===name)
  g.plots[i]={owner:1,level,invested:tiles[i].price}
 }
 g[type+'Pile']=type==='luck'?[0,1,2]:[0,1,5]
 g.pendingEvent=prepareEvent(g,p,{type,name:type==='luck'?'机会':'命运'})
 return g
}
const response=(id,reason)=>new Response(JSON.stringify({choices:[{message:{content:JSON.stringify({id,reason})}}]}),{status:200})
;(async()=>{
 const g=fixture(),event=g.pendingEvent
 assert.deepEqual(event.context,{map:'经典款大富翁',round:6,lands:2,houses:1,upgrades:1,airports:1,utilities:1})
 assert.equal(event.options.find(c=>c.id==='luck-0').amount,800)
 assert.equal(event.options.find(c=>c.id==='luck-2').amount,700)
 const before=g.players[0].money
 const choice=await chooseEvent(event,{key:'test-key',fetcher:async(url,request)=>{
  const context=JSON.parse(JSON.parse(request.body).messages[1].content)
  assert.equal(context.context.lands,2)
  assert.equal(context.candidates.length,3)
  assert.equal(context.context.name,undefined)
  return response('luck-2','住宅建设项目获得补贴')
 }})
 assert.equal(resolveEvent(g,choice),true)
 assert.equal(g.players[0].money,before+700)
 assert.equal(g.lastEvent.source,'DeepSeek')
 assert.equal(g.lastEvent.title,'住宅建设补贴')
 assert.equal(g.phase,'end')
 assert.equal(g.luckPile.includes(2),false)
 assert.equal(resolveEvent(g,choice),false)
 assert.equal(g.players[0].money,before+700)
 const f=fixture('fate')
 await assert.rejects(chooseEvent(f.pendingEvent,{key:'test-key',fetcher:async()=>response('invalid','随便生成')}),/无效候选/)
 const penalty=await chooseEvent(f.pendingEvent,{key:'test-key',fetcher:async()=>response('fate-5','翻开神秘的旧书得到一个秘密')})
 assert.equal(penalty.reason,'住宅物业临时维修产生费用')
 resolveEvent(f,penalty)
 assert.equal(f.players[0].money,9550)
 assert.equal(f.lastEvent.amount,-450)
 const fallback=fixture()
 const original=fallback.pendingEvent.options[0]
 resolveEvent(fallback)
 assert.equal(fallback.players[0].money,10000+original.amount)
 assert.equal(fallback.lastEvent.source,'内置牌库')
 const noAssets=fixture('fate')
 noAssets.plots.fill(null);noAssets.fatePile=[5]
 noAssets.pendingEvent=prepareEvent(noAssets,noAssets.players[0],{type:'fate',name:'命运'})
 assert.equal(noAssets.pendingEvent.options[0].title,'公共物业维护费')
 assert.equal(noAssets.pendingEvent.options[0].amount,-250)
 console.log('DeepSeek event context, candidate validation, real reward/penalty, once-only settlement, narrative fallback and deck consumption passed')
})().catch(e=>{console.error(e);process.exitCode=1})
