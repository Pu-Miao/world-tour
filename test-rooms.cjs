const {DatabaseSync}=require('node:sqlite')
const assert=require('node:assert/strict')
const T=require('./public/tabletop')
const db=new DatabaseSync(':memory:')
const tables=require('./tables')(db,new Map())
const users=Array.from({length:5},(_,i)=>({name:'试玩'+i,id:i+1}))
const call=(i,op='state',args={})=>tables.request(users[i],{op,...args})
const act=(i,op,args={})=>{
 const r=call(i)
 return call(i,op,{code:r.code,rev:r.rev,...args})
}
let now=Date.now()
Date.now=()=>now
for(const kind of ['landlord','mahjong']){
 const n=kind==='mahjong'?4:3
 const {code}=call(0,'create',{kind})
 for(let i=1;i<n;i++)call(i,'join',{code})
 assert.throws(()=>call(n,'join',{code}))
 assert.throws(()=>act(1,'start'))
 let r=act(0,'start')
 assert.throws(()=>act(0,'reset'))
 if(n===3){
  assert.equal(r.game.bottom.length,0)
  assert.equal(r.game.hands,undefined)
  assert.throws(()=>act((r.game.turn+1)%n,'bid',{points:3}))
  r=act(r.game.turn,'bid',{points:3})
  assert.equal(r.game.hand.length,20)
  assert.throws(()=>act(r.game.turn,'play',{cards:[100]}))
 }else{
  assert.equal(r.game.wall,undefined)
  assert.equal(r.game.players[1].hand,undefined)
  assert.throws(()=>act(1,'discard',{index:1}))
 }
 const recovered=require('./tables')(db,new Map())
 assert.deepEqual(recovered.request(users[1],{op:'state'}).game,call(1).game)
 let count=0
 while(r.game.phase!=='over'&&count++<500){
  const i=r.game.turn,g=call(i).game
  if(g.phase==='claim'){
   for(let j=0;j<n;j++){
    const y=call(j)
    if(y.game.phase==='claim'&&y.game.options.length)call(j,'claim',{code,rev:r.rev,claimId:y.game.claimId,index:0})
   }
   now+=1000
  }else if(g.phase==='discard'){
   if(g.options.length)act(i,'meld',{index:0})
   else act(i,'discard',{index:T.discardIndex(g.players[i].hand)})
  }else act(i,'play',{cards:T.findPlay(g.hand,g.last?.combo)})
  r=call(0)
 }
 assert.equal(r.game.phase,'over')
 assert.equal(r.game.score.delta.reduce((a,b)=>a+b,0),0)
 assert.deepEqual(r.game.totals,r.game.score.delta)
 const saved=require('./tables')(db,new Map()).request(users[0],{op:'state'})
 assert.deepEqual(saved.game.totals,r.game.totals)
 const reset=act(0,'reset')
 assert.deepEqual(reset.seats.map(s=>s.points),r.game.totals)
 act(n-1,'leave')
 act(0,'bot')
 act(0,'start')
 act(0,'leave')
 assert.equal(call(1).host,2)
 for(let j=1;j<n-1;j++)act(j,'leave')
 console.log(kind,'complete online game, hidden hands, restore, rematch, bot, host transfer passed')
}
db.exec('CREATE TABLE IF NOT EXISTS rooms(code TEXT PRIMARY KEY,json TEXT)')
for(const kind of ['landlord','mahjong']){
 const count=kind==='landlord'?3:4
 const {code}=call(0,'create',{kind})
 for(let i=1;i<count;i++)call(i,'join',{code})
 const active=act(0,'start')
 assert.throws(()=>tables.startFromLobby({players:users.slice(0,count),kind,host:1,rev:2,code:'999998'}),/试玩0/)
 const rev=active.rev
 for(let i=0;i<count;i++){
  call(i,'leave',{code,rev})
  assert.equal(call(i),undefined)
  const next=call(i,'create',{kind})
  assert.notEqual(next.code,code)
  if(i<count-1)assert.ok(tables.has(code))
 }
 assert.equal(tables.has(code),false)
 assert.equal(db.prepare('SELECT count(*) AS n FROM card_rooms WHERE code=?').get(code).n,0)
 const old=users.slice(0,count).map((_,i)=>call(i).code)
 const lobby={players:users.slice(0,count),kind,host:1,rev:2,code:'999998'}
 tables.startFromLobby(lobby)
 assert.ok(old.every(c=>!tables.has(c)))
 assert.equal(call(0).code,lobby.code)
 now+=45000
 assert.equal(tables.has(lobby.code),true)
 now+=16000
 assert.equal(call(0),undefined)
 assert.ok(!tables.has(lobby.code))
 const idle=call(0,'create',{kind})
 for(let i=1;i<count;i++)act(0,'bot')
 act(0,'start')
 act(0,'leave')
 assert.ok(!tables.has(idle.code))
 console.log(kind,'concurrent leave, immediate new room, cleanup, timeout and bots passed')
}
