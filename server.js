const http=require('node:http'),fs=require('node:fs'),crypto=require('node:crypto'),{promisify}=require('node:util')
const {startVote,castVote,tally,resolveVote,landingRent,standings,play,auto,utilityBill,usDiscount,rentDue,priceAt,flightInfo,marketMaps:maps,boardFor,defaultCash,defaultBonus,player,debtStatus,rent,phase,check,log,resolveEvent}=require('./game')
const {hasEventAI,chooseEvent}=require('./event-writer')
const capacities={mahjong:4,landlord:3,gomoku:2,fishing:8}
function capacityOf(g){return capacities[g.kind]??maps[g.map].capacity}
const dir=process.env.DATA_DIR||'data'
fs.mkdirSync(dir,{recursive:true})
const db=new(require('node:sqlite').DatabaseSync)(dir+'/bay.db')
db.exec('CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY,name TEXT UNIQUE,salt TEXT,hash TEXT); CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,id INTEGER,expires INTEGER); CREATE TABLE IF NOT EXISTS rooms(code TEXT PRIMARY KEY,json TEXT)')
// Keep the original unique login name and user ID. Older accounts start with their original display name.
if(!db.prepare('PRAGMA table_info(users)').all().some(column=>column.name==='nickname')){
 db.exec('ALTER TABLE users ADD COLUMN nickname TEXT')
}
const query=(sql,...args)=>db.prepare(sql).get(...args),run=(sql,...args)=>db.prepare(sql).run(...args)
const userFields='users.id,users.name AS account,COALESCE(users.nickname,users.name) AS name'
const accountValid=value=>typeof value==='string'&&/^[\p{L}\d_-]{2,32}$/u.test(value)
const nicknameValid=value=>typeof value==='string'&&/^[\p{L}\d _-]{1,12}$/u.test(value)
const passwordValid=value=>typeof value==='string'&&value.length>=8&&value.length<=128
const passwordHash=async(password,salt)=>(await promisify(crypto.scrypt)(password,salt,64)).toString('hex')
const rooms=new Map(db.prepare('SELECT * FROM rooms').all().map(r=>[r.code,JSON.parse(r.json)])),seen=new Map(),rates=new Map()
// Restore rooms created before dice-only play.
for(const g of rooms.values()){
 g.kind??='board'
 if(g.kind==='explore'){
  rooms.delete(g.code);run('DELETE FROM rooms WHERE code=?',g.code);continue
 }
 g.map??='classic'
 g.marketMap=true
 g.network=g.map==='global'
 if(g.kind==='board'&&g.phase==='lobby'&&g.players.length>4&&g.map==='classic'){
  g.map='global';g.plots=Array(maps.global.tiles.length).fill(null)
 }
 const tiles=boardFor(g)
 g.startCash??=defaultCash
 g.passBonus??=defaultBonus
 g.roundLimit??=0
 delete g.limit
 for(const p of g.players){
  delete p.hand
  delete p.shield
  // Legacy saves used true for a single skipped turn.
  p.jailed=Number(p.jailed??0)
 }
 if(g.plots.length===28){
  // Keep matching assets and reimburse removed properties at their historical cost.
  const previous='出发 中国 日本 机会 韩国 泰国 越南 卡牌 海港 新加坡 加纳 机会 尼日利亚 喀麦隆 度假村 巴西 阿根廷 卡牌 秘鲁 古巴 美国 机会 加拿大 意大利 卡牌 法国 德国 海港'.split(' ')
  const mapped=i=>tiles.findIndex(t=>t.name===previous[i])
  const plots=Array(tiles.length).fill(null)
  g.plots.forEach((a,i)=>{
   if(!a)return
   a.invested??=(600+100*Math.floor(i/3))*(a.level+1)/2
   const j=mapped(i),owner=g.players.find(p=>p.id===a.owner)
   if(j>=0)plots[j]=a
   else if(owner){owner.money+=a.invested;owner.legacyCount=(owner.legacyCount||0)+1}
  })
  for(const p of g.players)p.pos=Math.max(0,mapped(p.pos))
  g.plots=plots
  // Existing plots were built under the previous construction schedule.
 g.plots.forEach((plot,i)=>{
  if(!plot||plot.payments)return
  const previous=[40,60,80,100].slice(0,plot.level-1).map(v=>Math.round(tiles[i].price*v/100))
  const purchase=plot.invested-previous.reduce((sum,v)=>sum+v,0)
  plot.payments=[purchase,...previous]
 })
 if(g.phase==='buy'){g.offer=null;phase(g,'end')}
  if(g.phase!=='over')log(g,'棋盘已更新，移除的地产已按投入返还')
 }
 // New stock markets are appended; existing property IDs do not move.
 while(g.plots.length<tiles.length)g.plots.push(null)
 // Older rooms paid half the land price per construction step.
 g.plots.forEach((a,i)=>{if(a)a.invested??=tiles[i].price*(a.level+1)/2})
 if(g.phase==='over')g.results??=standings(g)
 if(g.phase==='buy'){
 const p=g.players[g.turn],a=g.plots[p.pos]
 g.offer.cost=priceAt(g,p.pos)
 g.offer.after=rent(g,p.pos,(a?.level||0)+1,p.id)
 if(a?.level>1)g.offer.label='升级'
 if(p.money<g.offer.cost){g.offer=null;phase(g,'end');log(g,'现金不足，无法投资')}
 }
}
const cardTables=require('./tables')(db,rooms)
const fishing=require('./fishing')(db,rooms)
const farm=require('./farm')(db)
const eventRequests=new Set()
const token=()=>crypto.randomBytes(32).toString('hex')
function save(g,keepTimer=false){
 if(!keepTimer)g.rev++
 g.updated=Date.now()
 if(!keepTimer)g.botAt=g.updated+(g.players[g.turn]?.managed?900:2100)
 run('INSERT OR REPLACE INTO rooms VALUES(?,?)',g.code,JSON.stringify(g));rooms.set(g.code,g)
}
function settleEvent(g,eventId,answer){
 if(rooms.get(g.code)!==g||g.phase!=='event'||g.pendingEvent?.id!==eventId)return
 if(!resolveEvent(g,answer))return
 if(g.lastEvent.source==='DeepSeek')console.info('[DeepSeek] '+g.lastEvent.category+' · '+g.lastEvent.title+' '+g.lastEvent.amount+' 金币')
 save(g)
}
function processEvent(g){
 const event=g.pendingEvent
 if(!event){phase(g,'end');save(g);return}
 if(!hasEventAI()||Date.now()>=g.until){settleEvent(g,event.id);return}
 if(eventRequests.has(event.id))return
 eventRequests.add(event.id)
 chooseEvent(event).then(answer=>{
  settleEvent(g,event.id,Date.now()<g.until?answer:undefined)
 }).catch(error=>{
  console.warn('[DeepSeek] '+(error.message||'请求失败')+'，按内置候选事件结算')
  settleEvent(g,event.id)
 }).finally(()=>eventRequests.delete(event.id))
}
function lobby(code,u,players=[player(u.id,u.name,0)],startCash=defaultCash,passBonus=defaultBonus,map='classic',settings={},roundLimit=0){
 return {code,kind:'board',map,marketMap:true,settings,roundLimit,host:u.id,players,passBonus,startCash,phase:'lobby',turn:0,round:1,seq:0,rev:0,plots:Array(maps[map].tiles.length).fill(null),dice:[],history:[]}
}
function find(id){return [...rooms.values()].find(g=>g.players.some(p=>!p.bot&&p.id===id))}
const botNames=['小橘','阿布','桃桃','豆子','团团','可可','星星','薄荷']
function vacantSlot(g){
 check(g.players.length<capacityOf(g),'房间已满')
 const slot=botNames.findIndex((_,n)=>!g.players.some(p=>p.slot===n))
 check(slot>=0,'房间已满')
 return slot
}
function update(u,a){
 let g=find(u.id),op=a.op
 if(op==='create'||op==='join'){
 check(!g,'请先退出原房间')
 if(op==='create'){
 check(a.kind==null||a.kind==='board'||Object.hasOwn(capacities,a.kind),'游戏不存在')
 let code;do{code=String(crypto.randomInt(100000,1000000))}while(rooms.has(code)||cardTables.has(code))
 g=lobby(code,u)
 if(typeof a.kind==='string'&&Object.hasOwn(capacities,a.kind))g.kind=a.kind
 }else{
 g=rooms.get(String(a.code));check(g,'房间不存在');check(g.phase==='lobby','对局已经开始')
 g.players.push(player(u.id,u.name,vacantSlot(g)))
 }
 }else{
 check(g&&g.code===a.code,'房间状态已变化，请重试')
 if(g.kind==='fishing')check(g.phase==='lobby'&&['kind','leave','remove'].includes(op),'请在钓场操作')
 if(op==='switchTable'){
  check(g.phase==='lobby'&&['landlord','mahjong','gomoku'].includes(g.kind),'房间状态已变化')
  cardTables.leaveActive(u,a.previous)
  return
 }
 if(resolveVote(g))save(g)
 // Votes from different players may reference the same room revision.
 if(op==='castVote'){
  castVote(g,u.id,a.poll,a.choice)
  return save(g)
 }
 const member=g.players.find(p=>p.id===u.id)
 if(op==='managed'){
  check(!['lobby','over'].includes(g.phase)&&!member.out&&!member.finished,'请在对局中切换托管')
  check(typeof a.enabled==='boolean'&&a.rev>=(g.startRev||0),'请刷新对局')
  member.managed=a.enabled
  if(a.enabled&&member===g.players[g.turn])g.botAt=Date.now()+900
  return save(g,true)
 }
 check(g.rev===a.rev,'房间状态已变化，请重试')
 check(!member.managed||['leave','reset','startVote'].includes(op),'请先取消托管')
 if(op==='startVote'){
  startVote(g,u.id)
  return save(g)
 }
 check(!g.vote||op==='leave','投票期间回合暂停')
 if(op==='leave'){
 let humans=g.players.filter(p=>!p.bot&&p.id!==u.id)
 if(!humans.length){rooms.delete(g.code);run('DELETE FROM rooms WHERE code=?',g.code);return}
 if(g.host===u.id)g.host=humans[0].id
 if(['lobby','over'].includes(g.phase))g.players=g.players.filter(p=>p.id!==u.id)
 else{let p=g.players.find(x=>x.id===u.id);p.bot=true;p.retired=true;p.id=-1-p.slot;for(let plot of g.plots)if(plot?.owner===u.id)plot.owner=p.id;p.name='托管'+(p.slot+1);log(g,u.name+' 离开，电脑接管')}
 }else if(g.phase==='lobby'||g.phase==='over'){
 check(g.host===u.id,'仅房主可设置')
 if(g.phase==='over'){
 check(op==='reset');let rev=g.rev
 const {kind}=g
 g=lobby(g.code,u,g.players.filter(p=>!p.retired).map(p=>player(p.id,p.name,p.slot,p.bot)),g.startCash,g.passBonus,g.players.filter(p=>!p.retired).length>4?'global':g.map,g.settings,g.roundLimit);g.rev=rev;g.kind=kind
 }else if(op==='kind'){
  check(typeof a.kind==='string'&&(a.kind==='board'||Object.hasOwn(capacities,a.kind)))
  if(a.kind==='fishing')check(!g.players.some(p=>p.bot),'请先移除电脑，钓鱼只支持真人')
  check(g.players.length<=(capacities[a.kind]||8),'房间人数超出该游戏上限')
  if(a.kind==='board'&&g.players.length>4&&g.map==='classic'){
   g.settings.classic={startCash:g.startCash,passBonus:g.passBonus}
   g.map='global'
   const config=g.settings.global||maps.global
   g.startCash=config.startCash;g.passBonus=config.passBonus
   g.plots=Array(maps.global.tiles.length).fill(null)
  }
  if(g.kind==='fishing')for(const p of g.players)delete p.ready
  g.kind=a.kind
 }else if(op==='map'){
 check(g.kind==='board')
 check(typeof a.map==='string'&&Object.hasOwn(maps,a.map),'无效地图')
 const target=maps[a.map]
 check(g.players.length<=target.capacity,'经典款最多 4 人，请先减少房间成员')
 g.settings??={}
 g.settings[g.map]={startCash:g.startCash,passBonus:g.passBonus}
 const chosen=g.settings[a.map]||target
 g.map=a.map;g.startCash=chosen.startCash;g.passBonus=chosen.passBonus
 g.plots=Array(target.tiles.length).fill(null)
 }else if(op==='bot'){
 const s=vacantSlot(g)
 g.players.push(player(-s-1,botNames[s],s,true))
 }else if(op==='remove'){g.players=g.players.filter(p=>p.id!==a.id||p.id===u.id)}
 else if(op==='roundLimit'){
  check(Number.isSafeInteger(a.amount)&&a.amount>=0&&a.amount<Number.MAX_SAFE_INTEGER,'请输入非负整数，0 代表不限轮数')
  g.roundLimit=a.amount
 }
 else if(op==='bonus'){
 check(Number.isInteger(a.amount)&&a.amount>=0&&a.amount<=9999999,'请输入 0–9,999,999 的整数')
 g.passBonus=a.amount
 }
 else if(op==='cash'){
 check(Number.isInteger(a.amount)&&a.amount>=1&&a.amount<=9999999,'请输入 1–9,999,999 的整数')
 g.startCash=a.amount
 }
 else if(op==='start'){
 if(['mahjong','landlord','gomoku'].includes(g.kind))return cardTables.startFromLobby(g)
 check(g.players.length>=2&&g.players.length<=maps[g.map].capacity,'邀请好友或添加电脑后开始')
 for(const p of g.players)p.money=g.startCash
 g.startRev=g.rev+1
 g.network=g.map==='global'
 phase(g,'roll');log(g,'每人获得 '+g.startCash.toLocaleString('zh-CN')+' 金币')
 }
 else check(false)
 }else play(g,u.id,a)
 }
 if(g.phase==='lobby')for(const p of g.players)p.money=g.startCash
 save(g)
}
function state(u){
 if(!u)return {}
 seen.set(u.id,Date.now())
 let g=find(u.id),tiles=g&&boardFor(g)
 if(g?.kind==='fishing')return {user:u,game:fishing.publicRoom(g,u.id,Date.now())}
 if(g&&resolveVote(g))save(g)
 const table=cardTables.findSeat(u.id)
 if(!g&&table)return {user:u,cardRoom:{kind:table.kind,code:table.code}}
 const busySeats=g?.phase==='lobby'&&['landlord','mahjong','gomoku'].includes(g.kind)?cardTables.blockers(g):[]
 const vote=g?.vote
 const poll=vote?{id:vote.id,...tally(vote),choice:vote.votes[u.id],
  seconds:Math.max(0,Math.ceil((vote.deadline-Date.now())/1000))}:null
 return {user:u,game:g&&{...g,
  pendingEvent:g.pendingEvent?{id:g.pendingEvent.id,category:g.pendingEvent.category}:null,
  busySeats:busySeats.map(p=>p.id),
  previous:busySeats.some(p=>p.id===u.id)?{code:table.code,kind:table.kind}:null,
  vote:poll,flight:flightInfo(g),capacity:capacityOf(g),
 utilityBills:g.players.flatMap(p=>{
  const bill=utilityBill(g,p)
  if(!bill)return []
  const {rate,label,total,charges}=bill
  return [{owner:p.id,rate,label,total,due:charges.find(c=>c.player.id===u.id)?.fee||0}]
 }),
 discounts:tiles.flatMap((t,i)=>usDiscount(g,i,u.id)&&g.plots[i]?.owner!==u.id?[{i,...(g.plots[i]?{rent:rentDue(g,i,u.id)}:{price:priceAt(g,i,u.id)})}]:[]),
 remaining:Math.max(0,Math.ceil((vote?vote.turnLeft:g.until-Date.now())/1000))||0,players:g.players.map(p=>({...p,...debtStatus(g,p),online:p.bot||Date.now()-seen.get(p.id)<10000})),plots:g.plots.map((p,i)=>p&&{...p,rent:landingRent(g,i),nextRent:p.level<tiles[i].rents.length?rent(g,i,p.level+1):null})}}
}
setInterval(()=>{
 for(let g of rooms.values()){
 if(Date.now()-g.updated>86400000*7){rooms.delete(g.code);run('DELETE FROM rooms WHERE code=?',g.code);continue}
 if(g.vote){if(resolveVote(g))save(g);continue}
 if(g.phase==='event'){processEvent(g);continue}
 const current=g.players[g.turn]
 const due=Date.now()>=g.until||((current?.bot||current?.managed)&&Date.now()>=g.botAt)
 if(['roll','fork','buy','flight','marketOffer','marketGuess','end'].includes(g.phase)&&due){auto(g);save(g)}
 }
},300).unref()
setInterval(()=>{rates.clear();run('DELETE FROM sessions WHERE expires<?',Date.now())},60000).unref()
const assets={'/islands.css':'islands.css','/':'index.html','/app.js':'app.js','/style.css':'style.css','/theme.css':'theme.css','/world.svg':'world.svg','/art.js':'art.js','/account.js':'account.js','/tabletop':'tabletop.html','/tabletop.css':'tabletop.css','/tabletop.js':'tabletop.js','/gomoku.js':'gomoku.js','/tabletop-ui.js':'tabletop-ui.js','/table-online.js':'table-online.js','/hub.js':'hub.js','/hub.css':'hub.css'}
http.createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff')
 res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'")
 let path=req.url.split('?')[0]
 if(path==='/farm'||/^\/farm\/(?:(?:client|character|field)\.js|style\.css|(?:cover|map|forest|mine)\.png)$/.test(path)){
  const file=path==='/farm'?'/farm/index.html':path
  res.setHeader('Content-Type',({html:'text/html; charset=utf-8',css:'text/css',js:'text/javascript',png:'image/png'})[file.split('.').pop()])
  if(file.endsWith('.png'))res.setHeader('Cache-Control','public,max-age=86400')
  return fs.createReadStream(__dirname+'/public'+file).on('error',()=>{res.statusCode=404;res.end()}).pipe(res)
 }
 if(path==='/fishing'||/^\/fishing\/(?:rules\.js|style\.css|audio\.js|client\.js|(?:angler|friends|pier|market|site[0-7]|fish[0-2]|bags|bait|rods)\.png)$/.test(path)){
  const file=path==='/fishing'?'/fishing/index.html':path
  res.setHeader('Content-Type',({html:'text/html; charset=utf-8',css:'text/css',js:'text/javascript',png:'image/png'})[file.split('.').pop()])
  if(file.endsWith('.png'))res.setHeader('Cache-Control','public,max-age=86400')
  return fs.createReadStream(__dirname+'/public'+file).on('error',()=>{res.statusCode=404;res.end()}).pipe(res)
 }
 if(/^\/flags\/[A-Z]{2}\.svg$/.test(path)&&fs.existsSync(__dirname+'/public'+path)){
 res.setHeader('Content-Type','image/svg+xml');res.setHeader('Cache-Control','public,max-age=86400')
 return res.end(fs.readFileSync(__dirname+'/public'+path))
 }
 if(path==='/classic-islands.webp'||path==='/islands.png'||path==='/game-covers.png'){
  res.setHeader('Cache-Control','public,max-age=86400')
  res.setHeader('Content-Type',path.endsWith('.webp')?'image/webp':'image/png')
  return fs.createReadStream(__dirname+'/public'+path).on('error',()=>{res.statusCode=404;res.end()}).pipe(res)
 }
 if(Object.hasOwn(assets,path)){
 res.setHeader('Content-Type',({'/islands.css':'text/css','/':'text/html','/style.css':'text/css','/theme.css':'text/css','/tabletop':'text/html','/tabletop.css':'text/css','/hub.css':'text/css','/world.svg':'image/svg+xml'}[path]||'text/javascript')+'; charset=utf-8')
 return res.end(fs.readFileSync(__dirname+'/public/'+assets[path]))
 }
 if(path==='/favicon.ico'){res.writeHead(204);return res.end()}
 if(path!='/api'){res.writeHead(404);return res.end()}
 res.setHeader('Content-Type','application/json')
 try{
 check(req.method==='POST'&&req.headers['content-type']==='application/json')
 if(req.headers.origin)check(new URL(req.headers.origin).host===req.headers.host,'来源地址不匹配')
 let body='';req.setEncoding('utf8');for await(let chunk of req){body+=chunk;check(body.length<2048)}
 let a=JSON.parse(body),sid=req.headers.cookie?.match(/(?:^|; *)bay=([a-f0-9]{64})/)?.[1]||''
 let u=query('SELECT '+userFields+' FROM users JOIN sessions ON users.id=sessions.id WHERE token=? AND expires>?',sid,Date.now())
 if(['login','register'].includes(a.op)){
 let ip=(process.env.TRUST_PROXY==='1'&&req.headers['x-real-ip'])||req.socket.remoteAddress;rates.set(ip,(rates.get(ip)||0)+1);check(rates.get(ip)<=35,'尝试次数过多，请稍后再试')
 const account=a.account??a.name,password=a.password
 check(accountValid(account),'账户需为 2–32 个汉字、字母、数字、下划线或短横线')
 check(passwordValid(password),'密码长度需为 8–128 位')
 const row=query('SELECT * FROM users WHERE name=?',account),salt=row?.salt||token()
 if(a.op==='register'){
  const nickname=(a.nickname??account)
  check(nicknameValid(nickname)&&nickname.trim(),'昵称需为 1–12 个汉字、字母、数字、空格、下划线或短横线')
  check(!row,'该账户已注册')
  const hash=await passwordHash(password,salt)
  check(run('INSERT OR IGNORE INTO users(name,nickname,salt,hash) VALUES(?,?,?,?)',account,nickname.trim(),salt,hash).changes,'该账户已注册')
 }else{
  const hash=await passwordHash(password,salt)
  check(row&&crypto.timingSafeEqual(Buffer.from(hash),Buffer.from(row.hash)),'账户或密码错误')
  check(query('SELECT hash FROM users WHERE id=?',row.id)?.hash===row.hash,'密码已更新，请重新登录')
 }
 u=query('SELECT '+userFields+' FROM users WHERE name=?',account);sid=token();run('INSERT INTO sessions VALUES(?,?,?)',sid,u.id,Date.now()+604800000)
 res.setHeader('Set-Cookie','bay='+sid+'; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800'+(process.env.SECURE_COOKIE==='1'||req.headers['x-forwarded-proto']==='https'?'; Secure':''))
 }else if(a.op==='logout'){run('DELETE FROM sessions WHERE token=?',sid);u=null}
 else if(a.op==='changePassword'){
  check(u,'请先登录')
  const key='password:'+u.id
  rates.set(key,(rates.get(key)||0)+1)
  check(rates.get(key)<=10,'尝试次数过多，请稍后再试')
  check(passwordValid(a.oldPassword)&&passwordValid(a.newPassword),'密码长度需为 8–128 位')
  const row=query('SELECT salt,hash FROM users WHERE id=?',u.id)
  const oldHash=await passwordHash(a.oldPassword,row.salt)
  check(crypto.timingSafeEqual(Buffer.from(oldHash),Buffer.from(row.hash)),'原密码错误')
  const salt=token(),hash=await passwordHash(a.newPassword,salt)
  db.exec('BEGIN IMMEDIATE')
  try{
   check(query('SELECT id FROM sessions WHERE token=? AND expires>?',sid,Date.now())?.id===u.id,'登录已失效，请重新登录')
   check(run('UPDATE users SET salt=?,hash=? WHERE id=? AND hash=?',salt,hash,u.id,row.hash).changes,'密码已更新，请重新登录')
   run('DELETE FROM sessions WHERE id=? AND token<>?',u.id,sid)
   db.exec('COMMIT')
  }catch(error){db.exec('ROLLBACK');throw error}
  return res.end(JSON.stringify({ok:true,user:u}))
 }
 else if(a.op==='changeNickname'){
  check(u,'请先登录')
  check(nicknameValid(a.nickname)&&a.nickname.trim(),'昵称需为 1–12 个汉字、字母、数字、空格、下划线或短横线')
  const nickname=a.nickname.trim()
  if(nickname!==u.name){
   const nextUser={...u,name:nickname}
   const room=find(u.id),nextRoom=room&&structuredClone(room)
   if(nextRoom){
    const member=nextRoom.players.find(p=>p.id===u.id)
    member.name=nickname
    const result=nextRoom.results?.find(p=>p.slot===member.slot)
    if(result)result.name=nickname
    nextRoom.rev++
    nextRoom.updated=Date.now()
   }
   let publishTable
   db.exec('BEGIN IMMEDIATE')
   try{
    run('UPDATE users SET nickname=? WHERE id=?',nickname,u.id)
    if(nextRoom)run('INSERT OR REPLACE INTO rooms VALUES(?,?)',nextRoom.code,JSON.stringify(nextRoom))
    publishTable=cardTables.stageNickname(nextUser)
    db.exec('COMMIT')
   }catch(error){db.exec('ROLLBACK');throw error}
   if(nextRoom)Object.assign(room,nextRoom)
   publishTable?.()
   u=nextUser
  }
  return res.end(JSON.stringify({ok:true,user:u}))
 }
 else if(a.op==='fish'){
  check(u,'请先登录')
  const room=find(u.id)
  if(room&&room.kind!=='fishing')return res.end('{"returnHub":true}')
  return res.end(JSON.stringify(fishing.action(u,room,a)))
 }
 else if(a.op==='farm'){
  check(u,'请先登录')
  return res.end(JSON.stringify(farm.request(u,a)))
 }
 else if(a.op!=='state'&&!a.table){check(u,'请先登录');update(u,a)}
 if(a.table){
  const op=['login','register','logout'].includes(a.op)?'state':a.op
  if(op!=='state')check(u,'请先登录')
  return res.end(JSON.stringify({user:u,room:cardTables.request(u,{...a,op})}))
 }
 res.end(JSON.stringify({...state(u),...(a.init?{maps,tiles:maps.classic.tiles}:{})}))
 }catch(e){res.end(JSON.stringify({error:/[\u4e00-\u9fff]/.test(e.message)?e.message:'请求失败'}))}
}).listen(Number(process.env.PORT||3080),process.env.HOST||'0.0.0.0',()=>console.log('环球大富翁监听 '+(process.env.HOST||'0.0.0.0')+':'+(process.env.PORT||3080)))
