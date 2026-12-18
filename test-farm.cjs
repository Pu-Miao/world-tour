const assert=require('node:assert/strict')
const {DatabaseSync}=require('node:sqlite')
const farm=require('./farm')
const db=new DatabaseSync(':memory:')
const user={id:1,name:'小满'}
const api=farm(db)
const read=()=>api.request(user,{action:'state'})
const put=f=>db.prepare('UPDATE farms SET json=? WHERE owner=1').run(JSON.stringify(f))
const act=(action,args={})=>api.request(user,{rev:read().farm.rev,action,...args}).farm

const old=read().farm
old.version=2
old.animals.hen=3
old.appearance.outfit=2
old.materials={wood:250,stone:150,copper:20,iron:50,goldOre:10,hardwood:25,fiber:2}
old.gold=5000
old.goods={radish:5,milk:1}
old.day=6
put(old)
assert.equal(read().farm.dayStartGold,5000)
assert.equal(read().farm.animals.hen,3)
assert.equal(read().farm.appearance.outfit,2)
assert.throws(()=>act('equipment',{id:'sprinkler',tile:28}))
act('equipment',{id:'sprinkler',tile:40})
assert.equal(read().covered.length,9)
assert.throws(()=>act('hoe',{tile:40}))
act('equipment',{id:'station'})
act('process',{item:'milk'})
assert.throws(()=>act('process',{item:'radish'}))
const payday=act('deliver',{item:'wood'})
assert.throws(()=>act('deliver',{item:'wood'}))
assert.equal(read().farm.gold,payday.gold)
act('chop',{node:0})
act('chop',{node:0})
act('replant',{node:0,kind:1})
assert.throws(()=>act('replant',{node:0,kind:0}))
const morning=act('sleep')
assert.equal(morning.day,7)
assert.equal(morning.forest[0].hp,3)
assert.equal(morning.goods.artisan_milk,1)
assert.equal(morning.report.trees,1)
assert.equal(morning.plots[28].wet,true)
assert.equal(morning.plots[30].wet,false)
assert.equal(morning.report.net,morning.gold-5000)
const packed=act('pack',{tile:40})
assert.equal(act('equipment',{id:'sprinkler',tile:11}).gold,packed.gold)
assert.deepEqual(read().covered.sort((a,b)=>a-b),[10,11,22,23])
assert.equal(act('sleep').delivered.length,0)
assert.equal(read().farm.goods.artisan_milk,1)
const late=read().farm
late.day=28
late.mines[0].forEach(node=>{node.kind='stone';node.hp=2})
put(late)
act('mine',{node:3,depth:0})
const mined=act('mine',{node:3,depth:0})
assert.equal(mined.mines[0][2].hp,1)
assert.equal(mined.mines[0][7].hp,1)
assert.equal(mined.mines[0][4].hp,2)
assert.equal(act('eat',{item:'radish'}).energy,120)
assert.throws(()=>act('buySeed',{crop:'corn',count:1}))
act('equipment',{id:'greenhouse'})
act('buySeed',{crop:'corn',count:1})
assert.equal(act('sleep').plots[28].crop.withered,false)
assert.deepEqual(farm(db).request(user,{action:'state'}).farm,read().farm)
assert.equal(api.request({id:2},{action:'state'}).farm.greenhouse,false)
const patch=read().farm
patch.tool=1
for(const tile of [10,11,12,22,23]){
 patch.plots[tile]={soil:true,wet:false,crop:{id:'corn',growth:1}}
}
put(patch)
const strip=act('water',{tile:11})
assert.equal(strip.plots[10].wet,true)
assert.equal(strip.plots[12].wet,false)
assert.equal(strip.plots[22].wet,false)
strip.tool=2
put(strip)
assert.equal(act('water',{tile:11}).plots[22].wet,true)
console.log('Farm progression, legacy saves, orders, irrigation, processing, regrowth and seasons passed')
