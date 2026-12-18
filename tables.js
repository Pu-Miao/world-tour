'use strict'
const T = require('./public/tabletop')
const G = require('./public/gomoku')
const {randomInt} = require('node:crypto')
const capacity = {mahjong:4, landlord:3, gomoku:2}
const newGame={mahjong:T.newMahjong,landlord:T.newLandlord,gomoku:G.newGame}
const needsRematchConsent=room=>room.kind==='mahjong'||room.kind==='landlord'
function requireRule(ok, message='当前操作无效'){
 if(!ok) throw Error(message)
}
function controlled(s){return s.bot||s.managed}
function updateClaimTimer(room){
 const waiting=room.seats.some((s,i)=>!controlled(s)&&!Object.hasOwn(room.answers,i)&&T.claimOptions(room.game,i).length)
 room.until=waiting?room.manualUntil:Math.min(room.manualUntil,Date.now()+450)
}
function setManaged(room,index,enabled){
 const g=room.game
 requireRule(g&&g.phase!=='over'&&typeof enabled==='boolean','请在对局中切换托管')
 const seat=room.seats[index]
 if(Boolean(seat.managed)===enabled)return
 seat.managed=enabled
 room.manualUntil??=room.until
 if(g.phase==='claim'){
  if(!Object.hasOwn(room.answers,index))updateClaimTimer(room)
 }else if(g.turn===index){
  room.until=enabled?Math.min(Date.now()+850,room.manualUntil):room.manualUntil
 }
}
function schedule(room){
 const g=room.game
 if(!g || g.phase==='over')return
 const now=Date.now()
 if(g.phase==='claim'){
  g.claimId=room.rev+1
  room.answers={}
  room.manualUntil=now+12000
  updateClaimTimer(room)
 }else{
  room.manualUntil=now+40000
  room.until=controlled(room.seats[g.turn])?now+850:room.manualUntil
 }
}
function beginRound(room){
 room.startRev=room.rev+1
 room.seats.forEach((seat,index)=>{
  delete seat.managed
  if(seat.retired){
   seat.name='电脑补位'+(index+1)
   seat.points=0
   delete seat.retired
  }
 })
 delete room.rematchVotes
 room.game=newGame[room.kind]()
 schedule(room)
}
function settleScore(room){
 const g=room.game
 if(g?.phase==='over'&&g.score&&!g.settled){
  room.seats.forEach((seat,i)=>{seat.points=(seat.points||0)+g.score.delta[i]})
  g.settled=true
 }
}
function restartIfReady(room){
 if(!needsRematchConsent(room)||room.game?.phase!=='over')return
 const humans=room.seats.filter(seat=>!seat.bot)
 if(humans.length&&humans.every(seat=>room.rematchVotes?.includes(seat.id))){
  settleScore(room)
  beginRound(room)
 }
}
function resolveClaims(room){
 room.seats.forEach((s,i)=>{
  if(controlled(s)&&!Object.hasOwn(room.answers,i)){
   const best=T.claimOptions(room.game,i)[0]
   if(best)room.answers[i]=best
  }
 })
 T.claim(room.game,null,Object.values(room.answers))
 delete room.answers
 schedule(room)
}
function act(room,seat,a){
 const g=room.game
 requireRule(g && g.phase!=='over')
 if(room.kind==='gomoku'){
  if(a.op==='resign')requireRule(G.resign(g,seat))
  else{
   requireRule(seat===g.turn,'请等待你的回合')
   requireRule(a.op==='place'&&G.place(g,a.index),'请选择空白交叉点')
  }
  schedule(room)
  return
 }
 if(g.phase==='claim'){
  const choices=T.claimOptions(g,seat)
  requireRule(a.op==='claim' && choices.length && !Object.hasOwn(room.answers,seat),'本次应牌已结束')
  requireRule(Number.isInteger(a.index)&&a.index>=-1&&a.index<choices.length)
  room.answers[seat]=choices[a.index]||null
  const done=room.seats.every((s,i)=>controlled(s)||Object.hasOwn(room.answers,i)||!T.claimOptions(g,i).length)
  if(done)resolveClaims(room)
  return
 }
 requireRule(seat===g.turn,'请等待你的回合')
 if(g.phase==='discard'){
  if(a.op==='discard'){
   requireRule(Number.isInteger(a.index)&&a.index>=0&&a.index<g.players[seat].hand.length)
   T.dropTile(g,a.index)
  }else{
   const option=T.handOptions(g)[a.index]
   requireRule(a.op==='meld'&&Number.isInteger(a.index)&&option)
   T.useHandOption(g,option)
  }
 }else if(g.phase==='bid'){
  requireRule(a.op==='bid'&&Number.isInteger(a.points)&&(a.points===0||a.points>g.bid&&a.points<=3))
  T.bid(g,a.points)
 }else{
  requireRule(a.op==='play'&&Array.isArray(a.cards)&&a.cards.length<=20&&T.playCards(g,a.cards),'牌型不合法或无法压过上家')
 }
 schedule(room)
}
function auto(room){
 const g=room.game,i=g.turn
 if(room.kind==='gomoku')return act(room,i,{op:'place',index:G.bestMove(g)})
 if(g.phase==='claim')return resolveClaims(room)
 if(g.phase==='bid'){
  const strength=g.hands[i].filter(c=>T.rankOf(c)>=15).length
  const points=controlled(room.seats[i])?Math.min(3,Math.max(0,strength-1)):0
  return act(room,i,{op:'bid',points:points>g.bid?points:0})
 }
 if(g.phase==='play')return act(room,i,{op:'play',cards:T.findPlay(g.hands[i],g.last?.combo)})
 const option=T.handOptions(g)[0]
 if(option)return act(room,i,{op:'meld',index:0})
 act(room,i,{op:'discard',index:T.discardIndex(g.players[i].hand)})
}
function view(room,user){
 const {code,kind,seats,host,rev,game:g}=room
 const me=seats.findIndex(s=>s.id===user.id)
 const data={code,kind,seats,host,rev,me,capacity:capacity[kind]}
 if(!g)return data
 const over=g.phase==='over'
 const common={turn:g.turn,phase:g.phase,log:g.log,winner:g.winner,score:g.score,totals:seats.map(s=>s.points||0)}
 if(over&&needsRematchConsent(room)){
  data.rematch={roundId:room.startRev??0,bots:seats.map(s=>!!s.bot),ready:seats.map(s=>!!s.bot||!!room.rematchVotes?.includes(s.id))}
 }
 data.seconds=over?0:Math.max(0,Math.ceil((room.until-Date.now())/1000))
 if(kind==='mahjong'){
  const players=g.players.map((p,i)=>({
   count:p.hand.length,river:p.river,
   hand:i===me||over?p.hand:undefined,
   melds:p.melds.map(m=>m.hidden&&i!==me&&!over?{hidden:true}:m)
  }))
  let options=[]
  if(g.phase==='claim'&&!Object.hasOwn(room.answers,me))options=T.claimOptions(g,me)
  if(g.phase==='discard'&&me===g.turn)options=T.handOptions(g)
  data.game={...common,players,options,drawn:me===g.turn?g.drawn:undefined,claimId:g.claimId,pending:g.pending,remaining:g.wall.length}
 }else if(kind==='gomoku'){
  data.game={...common,board:g.board,last:g.last,winLine:g.winLine}
 }else{
  data.game={...common,hand:g.hands[me],counts:g.hands.map(h=>h.length),last:g.last,
   bid:g.bid,landlord:g.landlord,multiplier:g.multiplier,bottom:g.landlord==null?[]:g.bottom}
 }
 return data
}
module.exports=function initTables(db,boardRooms){
 db.exec('CREATE TABLE IF NOT EXISTS card_rooms(code TEXT PRIMARY KEY,json TEXT)')
 const tables=new Map(db.prepare('SELECT * FROM card_rooms').all().map(r=>[r.code,JSON.parse(r.json)]))
 const save=db.prepare('INSERT OR REPLACE INTO card_rooms VALUES(?,?)')
 const remove=db.prepare('DELETE FROM card_rooms WHERE code=?')
 // Only a seated human's own table requests count as presence.
 const lastSeen=new Map()
 const openedAt=Date.now()
 function touch(room,id){
  if(!lastSeen.has(room.code))lastSeen.set(room.code,new Map())
  lastSeen.get(room.code).set(id,Date.now())
 }
 function destroy(room){
  remove.run(room.code)
  tables.delete(room.code)
  lastSeen.delete(room.code)
 }
 function idleFor(room){
  const seen=lastSeen.get(room.code)
  let last=0
  for(const seat of room.seats){
   if(!seat.bot)last=Math.max(last,seen?.get(seat.id)??openedAt)
  }
  return Date.now()-last
 }
 function commit(room,modeOnly=false){
  settleScore(room)
  if(!modeOnly)room.rev++
  room.updated=Date.now()
  save.run(room.code,JSON.stringify(room))
  tables.set(room.code,room)
 }
 function expire(room){
  if(!room)return
  const idle=idleFor(room)
  if(!room.seats.some(s=>!s.bot)||idle>=60000||Date.now()-room.updated>7*86400000){
   destroy(room)
   return
  }
  if(idle>5000)return room
  if(active(room)&&Date.now()>=room.until){
   const next=structuredClone(room)
   auto(next)
   commit(next)
   return next
  }
  return room
 }
 setInterval(()=>{
  for(const room of tables.values())expire(room)
 },250).unref()
 function active(room){
  return Boolean(room?.game && room.game.phase!=='over')
 }
 function detach(room,id){
  const index=room.seats.findIndex(s=>s.id===id)
  const other=room.seats.find(s=>!s.bot&&s.id!==id)
  if(!other)return null
  if(room.host===id)room.host=other.id
  if(!room.game)room.seats.splice(index,1)
  else{
   const old=room.seats[index]
   const botId=Math.min(0,...room.seats.map(s=>s.id))-1
   room.seats[index]={id:botId,bot:true,name:active(room)?'电脑补位'+(index+1):old.name,points:active(room)?0:old.points,retired:true}
   if(room.game.phase==='claim'){
    room.manualUntil??=room.until
    updateClaimTimer(room)
   }else if(room.game.turn===index)room.until=Date.now()+800
  }
  restartIfReady(room)
  return room
 }
 // Move seats and write the new table in one transaction. Roll back the in-memory index too.
 function transfer(room,previous,fromLobby=false){
  const before=new Map(tables)
  db.exec('BEGIN IMMEDIATE')
  try{
   for(const [code,old] of previous){
    if(old)commit(old)
    else{remove.run(code);tables.delete(code)}
   }
   if(fromLobby)db.prepare('DELETE FROM rooms WHERE code=?').run(room.code)
   commit(room)
   db.exec('COMMIT')
  }catch(error){
   db.exec('ROLLBACK')
   tables.clear()
   for(const [code,value] of before)tables.set(code,value)
   throw error
  }
  for(const [code,old] of previous){
   if(!old)lastSeen.delete(code)
   else for(const id of lastSeen.get(code)?.keys()||[]){
    if(!old.seats.some(s=>s.id===id))lastSeen.get(code).delete(id)
   }
  }
  if(fromLobby)boardRooms.delete(room.code)
  for(const s of room.seats)if(!s.bot)touch(room,s.id)
 }
 function blockers(g){
  return g.players.filter(p=>!p.bot&&active(findSeat(p.id)))
 }
 function leaveActive(user,code){
  const room=findSeat(user.id)
  requireRule(room&&room.code===code,'原牌桌已变化，请刷新')
  return request(user,{op:'leave',code,rev:room.rev})
 }
 function request(user,a){
  if(!user)return null
  const seat={id:user.id,name:user.name}
  let room=findSeat(user.id)
  if(room&&idleFor(room)>=60000){destroy(room);room=undefined}
  if(room&&a.op!=='leave'){
   touch(room,user.id)
   room=expire(room)
  }
  if(a.op==='state')return room&&view(room,user)
  if(a.op==='create'||a.op==='join'){
   if(a.op==='join'&&room?.code===String(a.code))return view(room,user)
   requireRule(!active(room),'你正在另一桌对局，请先返回或退出原桌')
   const previous=room
   if(a.op==='create'){
    requireRule(typeof a.kind==='string'&&Object.hasOwn(capacity,a.kind))
    let code
    do{code=String(randomInt(100000,1000000))}while(tables.has(code)||boardRooms.has(code))
    room={code,kind:a.kind,host:user.id,seats:[seat],rev:0}
   }else{
    room=structuredClone(expire(tables.get(String(a.code))))
    requireRule(room,'牌桌不存在')
    requireRule(!room.game,'已开局')
    requireRule(room.seats.length<capacity[room.kind],'牌桌已满')
    room.seats.push(seat)
   }
   if(previous){
    transfer(room,[[previous.code,detach(structuredClone(previous),user.id)]])
    return view(room,user)
   }
  }else{
   requireRule(room&&room.code===a.code,'请重新进入牌桌')
   const choosingRematch=a.op==='rematch'&&needsRematchConsent(room)&&room.game?.phase==='over'&&a.roundId===(room.startRev??0)
   requireRule(a.op==='leave'||choosingRematch||a.op==='managed'&&a.rev>=(room.startRev||0)||room.rev===a.rev || (a.op==='claim'&&room.game?.phase==='claim'&&a.claimId===room.game.claimId),'牌局已变化，请重试')
   room=structuredClone(room)
   const index=room.seats.findIndex(s=>s.id===user.id)
   if(a.op==='managed'){
    setManaged(room,index,a.enabled)
   }else if(a.op==='rematch'){
    requireRule(choosingRematch,'本局尚未结束或续局已完成')
    room.rematchVotes??=[]
    if(room.rematchVotes.includes(user.id))return view(room,user)
    room.rematchVotes.push(user.id)
    restartIfReady(room)
   }else if(a.op==='leave'){
    if(!detach(room,user.id)){
     destroy(room)
     return
    }
   }else if(!room.game||room.game.phase==='over'){
    requireRule(room.host===user.id,'仅房主可操作')
    if(room.game){
     requireRule(!needsRematchConsent(room),'需要所有真人玩家同意再来一局')
     requireRule(a.op==='reset')
     room.seats=room.seats.filter(s=>!s.retired)
     room.seats.forEach(s=>delete s.managed)
     delete room.game
    }else if(a.op==='bot'){
     requireRule(room.seats.length<capacity[room.kind],'牌桌已满')
     const id=Math.min(0,...room.seats.map(s=>s.id))-1
     room.seats.push({id,bot:true,name:'电脑'+(-id)})
    }else if(a.op==='remove'){
     requireRule(Number.isInteger(a.index)&&a.index>=0&&a.index<room.seats.length&&a.index!==index)
     room.seats.splice(a.index,1)
    }else{
     requireRule(a.op==='start'&&room.seats.length===capacity[room.kind],'请邀请好友或添加电脑坐满牌桌')
     beginRound(room)
    }
   }else{
    requireRule(!room.seats[index].managed,'请先取消托管')
    act(room,index,a)
   }
  }
  commit(room,a.op==='managed')
  if(a.op==='leave'){
   lastSeen.get(room.code)?.delete(user.id)
   return
  }
  touch(room,user.id)
  return view(room,user)
 }
 function findSeat(id){
  return [...tables.values()].find(r=>r.seats.some(s=>!s.bot&&s.id===id))
 }
 // Write the seat change inside the account transaction, publish only after commit.
 function stageNickname(user){
  const room=findSeat(user.id)
  if(!room)return
  const next=structuredClone(room)
  next.seats.find(s=>s.id===user.id).name=user.name
  settleScore(next)
  next.rev++
  next.updated=Date.now()
  save.run(next.code,JSON.stringify(next))
  return ()=>tables.set(next.code,next)
 }
 function startFromLobby(g){
  requireRule(g.players.length===capacity[g.kind],'请先邀请好友或添加电脑坐满牌桌')
  const busy=blockers(g)
  requireRule(!busy.length,busy.map(p=>p.name).join('、')+' 正在其他牌桌对局，请本人确认换桌')
  const previous=new Map()
  for(const player of g.players){
   if(player.bot)continue
   const old=findSeat(player.id)
   if(!old)continue
   const copy=previous.get(old.code)??structuredClone(old)
   previous.set(old.code,detach(copy,player.id))
  }
  const room={code:g.code,host:g.host,kind:g.kind,rev:g.rev,
   seats:g.players.map(({id,name,bot})=>({id,name,bot}))}
  beginRound(room)
  transfer(room,previous,true)
 }
 return {request,findSeat,blockers,leaveActive,startFromLobby,stageNickname,has:code=>tables.has(code)}
}
