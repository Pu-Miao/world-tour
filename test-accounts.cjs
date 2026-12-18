const assert=require('node:assert/strict')
const {DatabaseSync}=require('node:sqlite')
const {randomBytes,scryptSync}=require('node:crypto')
const {spawn}=require('node:child_process')
const {once}=require('node:events')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const net=require('node:net')

;(async()=>{
 const directory=fs.mkdtempSync(path.join(os.tmpdir(),'game-accounts-test-'))
 const db=new DatabaseSync(path.join(directory,'bay.db'))
 db.exec('CREATE TABLE users(id INTEGER PRIMARY KEY,name TEXT UNIQUE,salt TEXT,hash TEXT); CREATE TABLE sessions(token TEXT PRIMARY KEY,id INTEGER,expires INTEGER); CREATE TABLE farms(owner INTEGER PRIMARY KEY,json TEXT NOT NULL)')
 const salt=randomBytes(32).toString('hex'),token=randomBytes(32).toString('hex')
 db.prepare('INSERT INTO users VALUES(?,?,?,?)').run(42,'老账号',salt,scryptSync('previous-password',salt,64).toString('hex'))
 db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(token,42,Date.now()+600000)
 const saved=require('./farm').fresh()
 saved.gold=5678;saved.day=14
 db.prepare('INSERT INTO farms VALUES(?,?)').run(42,JSON.stringify(saved))
 db.close()
 const listener=net.createServer()
 listener.listen(0,'127.0.0.1')
 await once(listener,'listening')
 const port=listener.address().port
 await new Promise(resolve=>listener.close(resolve))
 const server=spawn(process.execPath,['server.js'],{cwd:__dirname,env:{...process.env,HOST:'127.0.0.1',PORT:String(port),DATA_DIR:directory,SECURE_COOKIE:'0'},stdio:['ignore','pipe','inherit']})
 try{
  await new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>reject(Error('server startup timeout')),6000)
   server.stdout.on('data',data=>{if(String(data).includes('监听')){clearTimeout(timer);resolve()}})
   server.once('exit',code=>{clearTimeout(timer);reject(Error('server exited '+code))})
  })
  const url='http://127.0.0.1:'+port+'/api'
  async function call(op,fields={},cookie=''){
   const r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json',cookie},body:JSON.stringify({op,...fields})})
   return {data:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]||cookie}
  }
  const legacy='bay='+token
  const profile=(await call('state',{},legacy)).data.user
  assert.deepEqual(profile,{id:42,account:'老账号',name:'老账号'})
  assert.equal((await call('farm',{action:'state'},legacy)).data.farm.gold,5678)
  const otherSession=await call('login',{account:'老账号',password:'previous-password'})
  assert.equal(otherSession.data.user.id,42)
  const a=await call('register',{account:'new-a',password:'password-one',nickname:'同一个昵称'})
  const b=await call('register',{account:'new-b',password:'password-two',nickname:'同一个昵称'})
  assert.notEqual(a.data.user.id,b.data.user.id)
  assert.equal(a.data.user.name,b.data.user.name)
  assert.match((await call('register',{account:'new-a',password:'password-one',nickname:'新玩家'})).data.error,/已注册/)
  assert.match((await call('register',{account:'evil',password:'password-one',nickname:'<script>'})).data.error,/昵称/)
  assert.match((await call('login',{account:'同一个昵称',password:'password-one'})).data.error,/错误/)
  assert.match((await call('changePassword',{oldPassword:'incorrect-password',newPassword:'updated-password'},legacy)).data.error,/原密码错误/)
  assert.equal((await call('changePassword',{oldPassword:'previous-password',newPassword:'updated-password'},legacy)).data.ok,true)
  assert.equal((await call('state',{},otherSession.cookie)).data.user,undefined)
  assert.equal((await call('state',{},legacy)).data.user.id,42)
  assert.match((await call('login',{account:'老账号',password:'previous-password'})).data.error,/错误/)
  assert.equal((await call('login',{account:'老账号',password:'updated-password'})).data.user.id,42)
  const room=(await call('create',{kind:'landlord'},legacy)).data.game
  const named=await call('changeNickname',{nickname:'新昵称'},legacy)
  assert.equal(named.data.user.account,'老账号')
  assert.equal(named.data.user.name,'新昵称')
  assert.equal((await call('state',{},legacy)).data.game.players[0].name,'新昵称')
  assert.equal((await call('farm',{action:'state'},legacy)).data.farm.gold,5678)
  assert.equal((await call('state',{},legacy)).data.game.code,room.code)
  const created=(await call('create',{table:true,kind:'landlord'},a.cookie)).data.room
  await call('join',{table:true,kind:'landlord',code:created.code},b.cookie)
  const seated=(await call('state',{table:true,kind:'landlord'},a.cookie)).data.room
  assert.equal(seated.seats.length,2)
  assert.ok(seated.seats.every(s=>!Object.hasOwn(s,'account')))
  await call('changeNickname',{nickname:'牌桌新昵称'},a.cookie)
  const renamed=(await call('state',{table:true,kind:'landlord'},b.cookie)).data.room
  assert.equal(renamed.seats[0].name,'牌桌新昵称')
  console.log('Legacy account and sessions, farm preservation, unique account, duplicate nickname, password changes, session revocation and room nickname sync passed')
 }finally{
  if(server.exitCode===null){
   server.kill()
   await once(server,'exit')
  }
 }
})().catch(error=>{console.error(error);process.exitCode=1})
