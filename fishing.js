'use strict'
const R=require('./public/fishing/rules')
const {randomInt,randomUUID}=require('node:crypto')
const check=(v,msg='操作无效')=>{if(!v)throw Error(msg)}
const index=(i,n)=>Number.isInteger(i)&&i>=0&&i<n
const fresh=()=>({v:0,gold:100,rod:0,equipped:0,bag:0,pages:1,book:{},items:[{id:randomUUID(),bait:1,n:10,x:0,y:0,page:0}]})
function pick(weights){
 let roll=randomInt(1e6)*weights.reduce((a,b)=>a+b,0)/1e6
 return weights.findIndex(w=>(roll-=w)<0)
}
function rollFish(site,rod,bait,t){
 const {area,tier}=site,time=R.period(t)
 let grade=0
 for(let i=0;i<=tier;i++)grade=Math.max(grade,pick(R.odds[bait]))
 const king=grade===5&&tier===2&&rod>=3&&R.kingTimes[area].includes(time)&&randomInt(5)===0
 const pool=R.fish.filter(f=>f.area===area&&f.grade===grade&&f.king===king)
 const limits=[[0,299],[300,699],[700,9999]]
 const groups=limits.map(([lo,hi])=>pool.filter(f=>f.min*10<=hi&&f.max*10>=lo))
 const size=pick(R.weights[rod][tier].map((w,i)=>groups[i].length?w:0))
 const choices=groups[size]
 const f=choices[pick(choices.map(f=>(time===2&&[6,16,28].includes(f.id))||(time===3&&f.id===30)?2:1))]
 const [lo,hi]=limits[size]
 const cm=randomInt(Math.max(lo,f.min*10),Math.min(hi,f.max*10)+1)/10
 return {id:randomUUID(),f:f.id,cm,value:R.price(f.id,cm),site:site.id,time}
}
function cast(p,m,site,bait,now){
 check(!m.cast,'请先处理当前鱼获')
 check(index(bait,6))
 if(bait){
  const stack=p.items.find(i=>i.page===0&&i.bait===bait)
  check(stack,'随身鱼饵不足')
  if(!--stack.n)p.items.splice(p.items.indexOf(stack),1)
 }
 const rod=p.equipped,fish=rollFish(site,rod,bait,now)
 const wait=randomInt(...[[4000,9001],[5000,11001],[6000,14001]][site.area])
 const bite=now+Math.round(wait*(R.period(now)===0?.8:1)*([1,.95,.9][rod]||1))
 const grade=R.fish[fish.f].grade,size=R.body(fish.cm)
 const count=[[1,1,2],[1,2,3],[2,2,3],[2,3,4],[3,4,5],[3,4,5]][grade][size]
 const force=Math.min(4,Math.floor(grade/2)+size)
 m.cast={id:randomUUID(),fish,bite,rod,bait,step:0,miss:0}
 if(rod>=3){
  const width=[45,38,30,24,18][force]+(rod-3)*5
  Object.assign(m.cast,{count,force,width,duration:1560-force*175,swing:[.09,-.07,0][fish.f%3]})
  next(m.cast,bite)
 }else m.cast.deadline=bite+3000
 m.cost+=R.costs[bait];m.casts++
}
function next(c,start){
 c.start=start
 c.left=randomInt(4,97-c.width)
 c.deadline=start+Math.round(2.25*c.duration)
}
function hook(p,m,g,now){
 const c=m.cast
 check(c&&!c.landed,'没有待提竿的鱼')
 if(now<c.bite||now>c.deadline+150){
  delete m.cast
  return now<c.bite?'提早了，空竿':'鱼已逃走'
 }
 if(c.rod>=3){
  check(now>=c.start,'等待下一段')
  const pos=R.pointer(c,Math.min(now,c.deadline))
  const hit=pos>=c.left&&pos<=c.left+c.width
  if(!hit)c.miss++
  if(c.miss>(c.count>=3?1:0)){delete m.cast;return '鱼线断了'}
  if(++c.step<c.count){
   next(c,now+400)
   return hit?'收线成功':'失误！下一次要抓稳'
  }
 }
 c.landed=true
 const item=c.fish,f=R.fish[item.f]
 const book=p.book[item.f]??={count:0,max:0,first:now}
 c.record=item.cm>book.max
 book.count++;book.max=Math.max(book.max,item.cm)
 if(c.rod>=3)p.lureCount=(p.lureCount||0)+1
 m.caught++;m.max=Math.max(m.max,item.cm)
 if(f.grade>=4||c.record){
  g.history.unshift(m.name+' 钓到 '+f.name+' '+item.cm.toFixed(1)+' cm'+(c.record?' · 个人纪录':''))
  g.history.length=Math.min(g.history.length,12)
 }
}
function place(p,item,page,manual){
 const loc=manual??R.spot(p,item,page)
 check(loc&&R.fits(p,{...item,rot:!!loc.rot},page,loc.x,loc.y),'没有合适的空位，请先整理或旋转')
 Object.assign(item,{page,x:loc.x,y:loc.y,rot:!!loc.rot})
}
function addBait(p,k,n,page){
 for(const i of p.items){
  if(i.page!==page||i.bait!==k)continue
  const take=Math.min(50-i.n,n)
  i.n+=take;n-=take
 }
 while(n>0){
  const i={id:randomUUID(),bait:k,n:Math.min(50,n)}
  place(p,i,page);p.items.push(i);n-=i.n
 }
}
function tidy(p,page){
 const items=p.items.filter(i=>i.page===page)
 for(const i of items)i.page=-1
 const area=i=>R.shape(i).reduce((a,b)=>a*b)
 for(const i of items.sort((a,b)=>area(b)-area(a)))place(p,i,page)
}
function inventory(p,m,a,live){
 const {cmd,page}=a
 const item=p.items.find(i=>i.id===a.id)
 check(R.space(p,page)&&(!live||page===0),'无法访问此页')
 if(cmd==='tidy')return tidy(p,page)
 if(cmd==='store'){
  check(!live)
  let left=0
  for(const i of p.items.slice()){
   if(i.page!==0)continue
   for(let dest=1;dest<=p.pages;dest++){
    if(i.bait)for(const j of p.items){
     if(j.page===dest&&j.bait===i.bait){
      const take=Math.min(50-j.n,i.n)
      j.n+=take;i.n-=take
     }
    }
    if(i.bait&&!i.n){p.items.splice(p.items.indexOf(i),1);break}
    const loc=R.spot(p,i,dest)
    if(loc){place(p,i,dest,loc);break}
   }
   if(i.page===0&&i.n!==0)left++
  }
  return left?'空间不足，剩余 '+left+' 件留在背包':'已全部存入仓库'
 }
 check(item&&(!live||item.page===0),'找不到物品')
 if(cmd==='move'){
  if(a.target){
   const j=p.items.find(i=>i.id===a.target)
   check(item.bait&&j&&j!==item&&j.bait===item.bait&&j.page===page&&j.n<50,'无法合并')
   const take=Math.min(item.n,50-j.n)
   j.n+=take;item.n-=take
   if(!item.n)p.items.splice(p.items.indexOf(item),1)
  }else place(p,item,page,a.loc)
 }else if(cmd==='split'){
  check(item.bait&&Number.isInteger(a.n)&&a.n>0&&a.n<item.n,'拆分数量不正确')
  item.n-=a.n;addSplit(p,item,a.n,page)
 }else if(cmd==='lock'){
  check(!item.bait);item.lock=!item.lock
 }else if(cmd==='release'){
  check(live&&!item.bait&&!item.lock,'鱼获已锁定')
  if(item.trip===m.trip)m.released++
  p.items.splice(p.items.indexOf(item),1)
 }else check(false)
}
function addSplit(p,i,n,page){
 const stack={id:randomUUID(),bait:i.bait,n}
 place(p,stack,page);p.items.push(stack)
}
function business(p,a){
 const spend=cost=>{check(p.gold>=cost,'金币不足');p.gold-=cost}
 switch(a.cmd){
  case 'rename':
   check(index(a.page-1,p.pages)&&typeof a.page==='number')
   check(typeof a.name==='string'&&/^[\p{L}\d _-]{1,8}$/u.test(a.name.trim()),'页名限 1–8 个字，可用汉字、字母和数字')
   p.labels??={}
   p.labels[a.page]=a.name.trim()
   break
  case 'buy':
   check(index(a.bait,6)&&a.bait>0&&Number.isInteger(a.n)&&a.n>0&&a.n<=500)
   check(R.space(p,a.page))
   spend(R.costs[a.bait]*a.n);addBait(p,a.bait,a.n,a.page)
   return '已购入 '+R.baits[a.bait]+' ×'+a.n
  case 'sell':{
   const protect=R.protectedIds(p)
   const sale=p.items.filter(i=>!i.bait&&!i.lock&&(a.id==='all'?!protect.has(i.id):a.id===i.id))
   check(sale.length,'没有可出售的鱼获')
   const sum=sale.reduce((n,i)=>n+i.value,0)
   p.items=p.items.filter(i=>!sale.includes(i));p.gold+=sum;p.revenue=(p.revenue||0)+sum
   return '出售 '+sale.length+' 条 · +'+sum+' 金币'
  }
  case 'equip':
   check(index(a.k,p.rod+1));p.equipped=a.k;break
  case 'expand':
   check(p.pages<R.pages.length);spend(R.pages[p.pages]);p.pages++;return '已增加一页仓库'
  case 'upgrade':{
   check(['rod','bag'].includes(a.type))
   const recipe=R.requirements(p,a.type)
   check(recipe?.enough&&Array.isArray(a.ids)&&new Set(a.ids).size===a.ids.length,'升级材料不足')
   const chosen=p.items.filter(i=>a.ids.includes(i.id))
   check(chosen.length===recipe.selected.length&&a.ids.length===chosen.length)
   const fulfilled=recipe.rows.filter(r=>r.matches.filter(i=>chosen.includes(i)).length===r.n)
   check(fulfilled.length===(recipe.any?1:recipe.rows.length),'材料不符合要求')
   spend(recipe.cost)
   p.items=p.items.filter(i=>!chosen.includes(i))
   p[a.type]++
   if(a.type==='rod')p.equipped=p.rod
   return '升级成功'
  }
  default:check(false)
 }
}

function summary(p,m,g,now){
 const items=p.items.filter(i=>i.trip===m.trip)
 return {site:g.site??0,seconds:Math.floor((now-g.started)/1000),caught:m.caught,released:m.released,
  brought:items.length,value:items.reduce((v,i)=>v+i.value,0),cost:m.cost,max:m.max}
}
function publicRoom(g,id,now){
 const {code,host,phase,rev,history,started,site=0}=g
 const players=g.players.map(m=>{
  const {id,name,slot,ready,rod,bag,caught,max,value}=m
  const c=m.cast
  const status=!c?'空闲':c.landed?'整理鱼获':now>c.deadline?'空闲':now<c.bite?'等鱼':'中鱼'
  return {id,name,slot,ready,rod,bag,caught,max,value,status}
 })
 const own=g.players.find(m=>m.id===id)
 let cast=own.cast
 if(cast&&!cast.landed){
  const {fish,...visible}=cast
  cast=now>cast.deadline+150?null:visible
 }
 return {code,host,phase,rev,site,started,history,players,cast,kind:'fishing',capacity:8}
}
module.exports=function createFishing(db,rooms){
 db.exec(`CREATE TABLE IF NOT EXISTS anglers(id INTEGER PRIMARY KEY,json TEXT);
  CREATE TABLE IF NOT EXISTS fishing_log(id INTEGER, stamp INTEGER, action TEXT, delta INTEGER, balance INTEGER, room TEXT)`)
 const read=db.prepare('SELECT json FROM anglers WHERE id=?')
 const put=db.prepare('INSERT OR REPLACE INTO anglers VALUES(?,?)')
 const record=db.prepare('INSERT INTO fishing_log VALUES(?,?,?,?,?,?)')
 function profile(id){
  const row=read.get(id)
  if(row)return JSON.parse(row.json)
  const p=fresh()
  put.run(id,JSON.stringify(p))
  return p
 }
 function action(u,room,a){
  const now=Date.now()
  check(!room||room.kind==='fishing','请返回大厅')
  const p=profile(u.id)
  if(a.cmd==='view')return {user:u,p:a.v===p.v&&a.userId===u.id?undefined:p,room:room&&publicRoom(room,u.id,now),now}
  check(a.v===p.v&&room?.code===a.code,'页面已更新，请重试')
  // Never publish room mutations before the money and items commit together.
  const g=room&&structuredClone(room),m=g?.players.find(i=>i.id===u.id)
  const live=g?.phase==='fishing',site=R.sites[g?.site??0]
  const changed=new Map([[u.id,p]])
  let msg,report
  if(m?.cast&&!m.cast.landed&&now>m.cast.deadline+150)delete m.cast
  if(['site','ready','start'].includes(a.cmd)){
   check(g&&!live&&g.phase==='lobby','房间有变化，请重新确认')
   if(a.cmd==='ready'&&a.site!==undefined)check(a.site===site.id,'钓场已更换，请重新确认')
   else check(a.rev===g.rev,'房间有变化，请重新确认')
   if(a.cmd==='ready'){
    if(!m.ready)check(p.gold>=site.fee,'金币不足，请选择其他钓场')
    m.ready=!m.ready;m.rod=p.equipped;m.bag=p.bag
   }else{
    check(g.host===u.id,'仅房主可以操作')
    if(a.cmd==='site'){
     check(index(a.site,R.sites.length));g.site=a.site
     for(const q of g.players)q.ready=false
    }else{
     check(g.players.every(i=>i.ready&&!i.bot),'请等待全员准备')
     g.started=now;g.phase='fishing';g.history=[]
     for(const q of g.players){
      const data=q===m?p:profile(q.id)
      check(data.gold>=site.fee,q.name+' 金币不足')
      data.gold-=site.fee;changed.set(q.id,data)
      Object.assign(q,{cost:0,caught:0,released:0,casts:0,max:0,value:0,trip:randomUUID()})
     }
    }
   }
  }else if(a.cmd==='exit'){
   check(m&&!m.cast,'请先结束当前抛竿或处理鱼获')
   if(live){
    report=summary(p,m,g,now);p.last=report
    g.history.unshift(m.name+' 撤离 · 带出 '+report.value+' 金币')
   }
   g.players=g.players.filter(i=>i.id!==u.id)
   if(g.host===u.id)g.host=g.players[0]?.id
  }else if(live&&['cast','hook','dismiss','keep','cancel'].includes(a.cmd)){
   if(a.cmd==='cast')cast(p,m,site,a.bait,now)
   else{
    check(m.cast&&a.castId===m.cast.id,'本次抛竿已结束')
    if(a.cmd==='hook')msg=hook(p,m,g,now)
    else if(a.cmd==='cancel'){check(!m.cast.landed);delete m.cast}
    else{
     check(m.cast.landed)
     if(a.cmd==='keep'){
      const fish=m.cast.fish
      place(p,fish,0,a.loc);fish.trip=m.trip;p.items.push(fish)
     }else m.released++
     delete m.cast
    }
   }
  }else{
   check(live||!m?.ready,'请先取消准备')
   check(!m?.cast||m.cast.landed,'收竿后再操作')
   if(['move','split','store','tidy','lock','release'].includes(a.cmd))msg=inventory(p,m,a,live)
   else{
    check(!live||a.cmd==='equip','请撤离后操作')
    msg=business(p,a)
   }
  }
  if(m){
   m.rod=p.equipped;m.bag=p.bag
   if(live)m.value=summary(p,m,g,now).value
   g.rev++;g.updated=now
  }
  db.exec('BEGIN IMMEDIATE')
  try{
   for(const [id,data] of changed){
    const delta=data.gold-profile(id).gold
    data.v++
    put.run(id,JSON.stringify(data))
    if(delta||report||a.cmd==='start')record.run(id,now,a.cmd,delta,data.gold,g?.code??null)
   }
   if(g){
    if(g.players.length)db.prepare('UPDATE rooms SET json=? WHERE code=?').run(JSON.stringify(g),g.code)
    else db.prepare('DELETE FROM rooms WHERE code=?').run(g.code)
   }
   db.exec('COMMIT')
  }catch(e){db.exec('ROLLBACK');throw e}
  if(g){
   if(g.players.length)rooms.set(g.code,g)
   else rooms.delete(g.code)
  }
  return {user:u,p,room:m&&a.cmd!=='exit'?publicRoom(g,u.id,now):undefined,now,msg,report}
 }
 return {action,publicRoom}
}
