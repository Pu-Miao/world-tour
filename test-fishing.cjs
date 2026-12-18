'use strict'
const assert=require('node:assert/strict')
const {DatabaseSync}=require('node:sqlite')
const create=require('./fishing')
const R=require('./public/fishing/rules')
const db=new DatabaseSync(':memory:')
db.exec('CREATE TABLE rooms(code TEXT PRIMARY KEY,json TEXT)')
const users=Array.from({length:8},(_,i)=>({id:i+1,name:'钓友'+(i+1),slot:i}))
const rooms=new Map()
const code='123456'
let server=create(db,rooms),now=1800000
Date.now=()=>now
function lobby(n){
 const g={code,kind:'fishing',phase:'lobby',players:structuredClone(users.slice(0,n)),host:1,history:[],rev:0}
 rooms.set(code,g)
 db.prepare('INSERT OR REPLACE INTO rooms VALUES(?,?)').run(code,JSON.stringify(g))
}
function current(id){
 const g=rooms.get(code)
 return g?.players.some(p=>p.id===id)?g:undefined
}
function view(id){
 return server.action(users[id-1],current(id),{cmd:'view'})
}
function request(id,cmd,extra={}){
 const {p,room}=view(id)
 return {cmd,v:p.v,rev:room?.rev,code:room?.code,castId:room?.cast?.id,...extra}
}
function send(id,a){return server.action(users[id-1],current(id),a)}
function act(id,cmd,extra){return send(id,request(id,cmd,extra))}
function seed(id,values){
 db.prepare('UPDATE anglers SET json=? WHERE id=?').run(JSON.stringify({...view(id).p,...values}),id)
}
function restart(){
 rooms.clear()
 for(const r of db.prepare('SELECT * FROM rooms').all())rooms.set(r.code,JSON.parse(r.json))
 server=create(db,rooms)
}
assert.equal(R.fish.length,36)
for(const row of R.odds)assert.equal(row.reduce((x,y)=>x+y),100)
for(const tiers of R.weights)for(const row of tiers)assert.equal(row.reduce((x,y)=>x+y),100)
for(const [type,recipes] of Object.entries(R.recipes)){
 for(const [,rows] of recipes)for(const [id,l,h] of rows){
  assert(l>=R.fish[id].min&&h<=R.fish[id].max)
 }
}
assert.deepEqual(R.shape({cm:69.9}),[3,2])
assert.deepEqual(R.shape({cm:70}),[4,2])
assert.deepEqual(R.shape({cm:300}),[6,4])
assert.equal(R.price(20,42),208)
assert.equal(view(1).p.gold,100)
const first=view(1).p.items[0]
act(1,'split',{id:first.id,page:1,n:4})
assert.equal(view(1).p.items[0].n,6)
assert.throws(()=>act(1,'move',{id:first.id,page:1,loc:{x:0,y:0}}))
assert.throws(()=>act(1,'move',{id:first.id,page:0,loc:{x:4,y:0}}))
act(1,'store',{page:0})
assert.equal(view(1).p.items.length,1)
assert.equal(view(1).p.items[0].n,10)
assert.throws(()=>act(1,'buy',{n:-1,bait:1,page:0}))
assert.throws(()=>act(1,'buy',{n:10,bait:5,page:0}))
assert.equal(view(1).p.gold,100)
lobby(8)
act(1,'site',{site:7})
assert.throws(()=>act(2,'site',{site:3}))
assert.throws(()=>act(2,'ready'))
for(let i=1;i<=8;i++){seed(i,{gold:3000});act(i,'ready')}
act(1,'site',{site:4})
assert(view(1).room.players.every(i=>!i.ready))
assert.throws(()=>act(1,'start'))
for(let i=1;i<=8;i++)act(i,'ready')
assert.throws(()=>act(2,'buy',{n:1,bait:1,page:0}))
seed(8,{gold:0})
assert.throws(()=>act(1,'start'))
assert.equal(view(1).p.gold,3000)
seed(8,{gold:3000})
const start=request(1,'start')
send(1,start)
assert.throws(()=>send(1,start))
assert.throws(()=>act(1,'cast',{bait:1}))
const casts=users.map(u=>request(u.id,'cast',{bait:0}))
for(const u of users){
 const res=send(u.id,casts[u.slot])
 assert.equal(res.p.gold,2700)
 assert.equal(res.room.cast.fish,undefined)
 assert.equal(res.room.players.find(m=>m.id!==u.id).cast,undefined)
 assert.throws(()=>send(u.id,casts[u.slot]))
}
restart()
assert.throws(()=>act(1,'move',{page:0,id:first.id}))
assert.throws(()=>act(1,'exit'))
const hooks=users.map(u=>request(u.id,'hook'))
for(const u of [...users].sort((a,b)=>view(a.id).room.cast.bite-view(b.id).room.cast.bite)){
 now=view(u.id).room.cast.bite+250
 const c=send(u.id,hooks[u.slot]).room.cast
 assert(c.landed&&c.fish.cm<70)
 assert.throws(()=>send(u.id,hooks[u.slot]))
}
act(1,'keep')
const one=act(1,'exit')
assert.equal(one.report.brought,1)
assert.equal(view(2).room.host,2)
for(let i=2;i<=8;i++){
 act(i,'dismiss')
 assert.equal(act(i,'exit').report.released,1)
}
assert(!rooms.has(code))
const id=view(1).p.items.find(i=>!i.bait).id
const sale=request(1,'sell',{id})
send(1,sale);assert.throws(()=>send(1,sale))
assert.equal(view(1).p.gold,2700+one.report.value)
console.log('8 fishers, atomic entry, concurrent casts, hidden catches, inventory, restart, extraction and sale passed')
seed(1,{gold:450000,items:[],rod:0,bag:0})
for(const type of ['rod','bag']){
 for(let k=0;k<5;k++){
  const [cost,rows,any]=R.recipes[type][k]
  const items=[]
  for(const [f,cm,,n=1] of rows){
   for(let j=0;j<n;j++)items.push({f,cm,id:'fixture'+items.length,value:R.price(f,cm),page:1})
   if(any)break
  }
  const gold=view(1).p.gold
  seed(1,{items})
  assert.throws(()=>act(1,'sell',{id:'all'}))
  const ids=items.map(i=>i.id)
  assert.throws(()=>act(1,'upgrade',{type,ids:[]}))
  const p=act(1,'upgrade',{type,ids}).p
  assert.equal(p.gold,gold-cost);assert.equal(p[type],k+1);assert.equal(p.items.length,0)
 }
}
for(let n=2;n<=6;n++)assert.equal(act(1,'expand').p.pages,n)
assert.throws(()=>act(1,'expand'))
assert.equal(view(1).p.gold,450000-173300-210000)
act(1,'buy',{n:100,bait:5,page:0})
assert.equal(view(1).p.items.length,2)
lobby(1);act(1,'site',{site:7});act(1,'ready');act(1,'start')
assert.throws(()=>act(1,'store',{page:0}))
for(let i=0;i<40;i++){
 let c=act(1,'cast',{bait:5}).room.cast
 assert(c.count>0&&c.count<=5)
 for(let j=0;j<c.count;j++){
  const t=c.start
  for(now=t;R.pointer(c,now)<c.left+c.width/2;now+=2)assert(now-t<c.duration)
  c=act(1,'hook').room.cast
 }
 assert(c.landed)
 act(1,'dismiss')
}
act(1,'equip',{k:0})
act(1,'cast',{bait:0})
assert(!act(1,'hook').room.cast)
now=act(1,'cast',{bait:0}).room.cast.deadline+1000
assert(!view(1).room.cast)
assert.equal(act(1,'exit').report.cost,40*55)
console.log('10 upgrades, all storage pages, 40 lure fights, bait costs and timeouts passed')
