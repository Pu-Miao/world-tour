'use strict'
if(!localMode){
 const lobby=document.querySelector('#lobby')
 const match=document.querySelector('#match')
 const feedback=document.querySelector('#feedback')
 const kind=tableKind
 const params=new URLSearchParams(location.search)
 let invite=params.get('room')
 if(!/^\d{6}$/.test(invite))invite=''
 let current,user,key,busy=false,register=false
 const title=type=>tableTitles[type]||'牌桌'
 const button=(op,label,extra='')=>'<button data-op="'+op+'" '+extra+'>'+label+'</button>'
 const offline='<a href="/tabletop?game='+kind+'&local=1">单机练习</a>'
 const name=i=>current.seats[i].name+(i===current.me?'（我）':'')
 function login(){
  lobby.innerHTML='<h2>'+(invite?'加入牌桌 '+invite:'好友联机')+'</h2><form id="account">'+
   AccountPanel.fields(register)+
   '<button class="mainAction">'+(register?'注册并登录':'登录')+'</button></form><div class="bar">'+button('mode',register?'已有账号，去登录':'注册账号')+offline+'</div>'
  document.querySelector('#account').onsubmit=e=>{
   e.preventDefault()
   request(register?'register':'login',Object.fromEntries(new FormData(e.target)))
  }
 }
 function home(){
  lobby.innerHTML='<h2>'+user.name+'，欢迎入座</h2><div class="bar">'+button('create','创建房间','class="mainAction"')+offline+button('logout','退出登录')+'</div>'+
   '<form id="join" class="bar"><input aria-label="房间号" name="code" inputmode="numeric" required pattern="[0-9]{6}" maxlength="6" placeholder="6 位房间号"><button>加入房间</button></form>'
  document.querySelector('#join').onsubmit=e=>{e.preventDefault();request('join',{code:e.target.elements.code.value})}
 }
 function roomView(){
  const {seats,host,code,capacity,game:state}=current
  const owner=host===user.id
  const leave=button('leave','离开房间')
  if(state){
   const managed=seats[current.me].managed
   const control=state.phase==='over'?'':button('managed',managed?'取消托管':'托管','aria-pressed="'+!!managed+'"')
   const centralResult=state.phase==='over'&&kind!=='gomoku'
   lobby.innerHTML='<div class="bar"><b>房间 '+code+'</b><span id="clock"></span>'+control+
    (state.phase==='over'&&owner&&kind==='gomoku'?button('reset','再来一局','class="mainAction"'):'')+(centralResult?'':leave)+'</div>'
   match.hidden=false
   renderOnline()
   return
  }
  const players=seats.map((s,i)=>'<li>'+name(i)+(s.id===host?' · 房主':'')+' · '+(s.points||0)+' 分'+
    (owner&&i!==current.me?button('remove','移出','data-index="'+i+'"'):'')+'</li>').join('')
  lobby.innerHTML='<h2>房间 '+code+' · '+seats.length+' / '+capacity+'</h2>'+
   '<div class="bar"><input readonly id="share" aria-label="邀请链接">'+button('copy','复制邀请链接')+'</div>'+
   '<ol>'+players+'</ol><div class="bar">'+(owner?
   (seats.length<capacity?button('bot','添加电脑'):button('start','开始游戏','class="mainAction"')):'等待房主开始')+leave+'</div>'
  document.querySelector('#share').value=location.origin+'/tabletop?game='+kind+'&room='+code
 }
 function renderOnline(){
  const {seats,me}=current
  game=current.game
  game.rematch=current.rematch
  const label=i=>(i===me?'你':seats[i].name)+(seats[i].managed?' · 托管':'')
  game.managed=!!seats[me].managed
  renderTable(game,me,label,request)
 }
 lobby.onclick=async e=>{
  const b=e.target.closest('[data-op]')
  if(!b)return
  const {op,index}=b.dataset
  if(op==='managed')return request(op,{enabled:!current.seats[current.me].managed})
  if(op==='mode'){register=!register;login();return}
  if(op==='copy'){
   const field=document.querySelector('#share')
   field.select()
   try{await navigator.clipboard.writeText(field.value)}
   catch{if(!document.execCommand('copy')){feedback.textContent='链接已选中，请手动复制';return}}
   feedback.textContent='邀请链接已复制'
   return
  }
  if(op==='leave'&&!confirm('退出后释放你的座位，可立即参加新局。最后一名真人退出时本桌解散。'))return
  request(op,{index:Number(index)})
 }
 async function request(op='state',extra={}){
  const data={op,table:true,kind,code:current?.code,rev:current?.rev,...extra}
  if(busy){
   if(op==='state')return
   while(busy)await new Promise(resolve=>setTimeout(resolve,40))
  }
  busy=true
  try{
   const response=await fetch('/api',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(data),signal:AbortSignal.timeout(6500)})
   const result=await response.json()
   if(result.error){feedback.textContent=result.error;return}
   if(op==='leave'){
    location.replace('/')
    return
   }
   if(op!=='state'||feedback.textContent==='正在重连…')feedback.textContent=''
   if(op==='logout')register=false
   user=result.user
   AccountPanel.setUser(user)
   current=result.room?.seats?result.room:null
   if(invite&&user){
    const code=invite
    invite=''
    history.replaceState(null,'','/tabletop?game='+kind)
    if(!current||(!current.game||current.game.phase==='over')&&current.code!==code)setTimeout(()=>request('join',{code}),0)
    else if(current.code!==code)feedback.textContent='请先退出当前牌桌，再加入邀请房间'
   }
   const next=[user?.id,current?.code,current?.rev,user?.name,current?.seats.map(s=>!!s.managed)].join('/')
   if(key!==next){
    document.body.classList.toggle('playing',Boolean(current?.game&&current.kind===kind))
    const keep=key?.split('/').slice(0,3).join('/')===next.split('/').slice(0,3).join('/')&&!current?.seats[current.me]?.managed
    const held=keep?[...selected]:[]
    key=next
    selected.clear()
    match.hidden=true
    if(!user)login()
    else if(!current)home()
    else if(current.kind!==kind){
     lobby.innerHTML='<p>你已在'+title(current.kind)+'房间 '+current.code+'</p><div class="bar"><a href="/tabletop?game='+current.kind+'">返回原牌桌</a>'+button('leave','离开房间')+'</div>'
    }else{
     roomView()
     for(const card of held)document.querySelector('#hand button[data-code="'+card+'"]')?.click()
    }
   }
   const clock=document.querySelector('#clock')
   if(clock){
    clock.textContent=current.game.phase==='over'?'本局结束':current.seconds+' 秒'
    clock.classList.toggle('urgent',current.seconds<=5&&current.game.phase!=='over')
   }
  }catch(error){console.error(error);feedback.textContent='正在重连…'}
  finally{busy=false}
 }
 document.querySelector('.wordmark').onclick=e=>{
  if(!current)return
  e.preventDefault()
  if(current.game?.phase==='over'&&current.kind!=='gomoku')request('leave')
  else lobby.querySelector('[data-op=leave]')?.click()
 }
 request()
 setInterval(()=>request(),800)
}
