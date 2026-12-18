'use strict'
const R=FishingRules,$=s=>document.querySelector(s),app=$('#app'),sheet=$('#sheet')
let p,g,user,me,site,live,host,cast,offset=0,request=0,pending=false,report
let tab='',page=1,selected='',rot=false,area=0,bait=0,bookArea=0,craft='rod'
let background='',renderKey='',timer,biteSound='',materials=[],drag,polling=false,latency=0
let filter='all',track=''
const now=()=>Date.now()+offset
const num=n=>n.toLocaleString('zh-CN')
const gold=n=>'<i class="coin"></i>'+num(n)
const duration=seconds=>Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')
function toast(msg){
 clearTimeout(timer)
 const el=$('#toast')
 ;(sheet.open?sheet:document.body).append(el)
 el.textContent=msg
 timer=setTimeout(()=>el.textContent='',2800)
}
function button(op,label,cls='',disabled=false){
 return '<button type="button" data-act="'+op+'" class="'+cls+'" '+(disabled?'disabled':'')+'>'+label+'</button>'
}
// Illustration sheets have slightly uneven gutters. Keep the actual cell bounds
// here so adjacent fins don't appear when the trophy is enlarged.
const cells=[
 [[0,500,1000,1536],[0,480,1020,1536],[0,480,1050,1536],[0,515,990,1536]],
 [[0,500,1010,1536],[0,505,1024,1536],[0,480,1030,1536],[0,491,985,1536]],
 [[0,512,1016,1536],[0,520,1005,1536],[0,490,1010,1536],[0,510,970,1536]]
]
const bands=[[0,256,483,726,1024],[0,256,510,760,1024],[0,236,478,735,1024]]
function icon(type,k){
 const fish=type==='fish',i=fish?k%12:k,a=fish?R.fish[k].area:0
 const file=fish?'fish'+a:type,row=Math.floor(i/3),col=i%3
 const xs=fish?cells[a][row]:type==='bags'&&row?[0,512,1008,1536]:[0,512,1024,1536]
 const ys=fish?bands[a]:[0,512,1024]
 const x=xs[col],y=ys[row],w=xs[col+1]-x,h=ys[row+1]-y
 return '<i class="sprite '+type+'" style="background-image:url(/fishing/'+file+'.png);background-size:'+153600/w+'% '+102400/h+'%;background-position:'+100*x/(1536-w)+'% '+100*y/(1024-h)+'%"></i>'
}
const color=(k,s)=>'<b style="color:'+R.colors[k]+'">'+s+'</b>'
const fishName=id=>color(R.fish[id].grade,R.fish[id].name)
const inBag=k=>p.items.filter(i=>i.page===0&&i.bait===k).reduce((a,i)=>a+i.n,0)
const bagText=()=>R.used(p,0)+' / '+R.sizes[p.bag]**2
const nameOf=i=>i.bait?color(i.bait,R.baits[i.bait])+' ×'+i.n:fishName(i.f)+' '+i.cm.toFixed(1)+' cm'
const target=i=>['rod','bag'].some(t=>R.requirements(p,t)?.rows.some(r=>r.id===i.f&&i.cm>=r.min&&i.cm<=r.max&&r.matches.length<r.n))
const clock=()=>R.times[R.period(now())]+' · '+duration(300-Math.floor(now()/1000)%300)
const bg=(id,t)=>'background-image:url(/fishing/site'+id+'.png);background-position:'+(t%2?99.85:.15)+'% '+(t>=2?99.8:.2)+'%'
function setScene(){
 const t=R.period(now()),key=site.id+'-'+t
 if(background===key)return
 background=key
 const el=document.createElement('div')
 el.setAttribute('style',bg(site.id,t))
 const layer=$('#world')
 layer.append(el)
 if(layer.children.length>2)layer.firstChild.remove()
}
async function call(cmd='view',extra={}){
 if(pending)return
 const write=cmd!=='view',ticket=++request,began=Date.now()
 pending=write
 const payload={op:'fish',cmd,code:g?.code,v:p?.v,userId:user?.id,rev:g?.rev,castId:cast?.id,...extra}
 try{
  const res=await fetch('/api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(7000)})
  const data=await res.json()
  if(ticket!==request)return
  if(data.returnHub||data.error==='请先登录')return location.replace('/')
  if(data.error){toast(data.error);return}
  if(write||!p||!cast){
   const rtt=Date.now()-began
   offset=data.now-began-rtt/2
   latency=Math.min(120,rtt/2)
  }
  const old=g,oldCast=cast
  if(user&&user.id!==data.user.id)return location.reload()
  p=data.p??p;g=data.room;user=data.user
  AccountPanel.setUser(user)
  me=g?.players.find(m=>m.id===user.id)
  live=g?.phase==='fishing';host=g?.host===user.id;cast=g?.cast
  site=R.sites[g?.site??0]
  if(!old||old.site!==g?.site)area=site.area
  if(cast)bait=cast.bait
  else if(bait&&!inBag(bait))bait=0
  if(data.msg)toast(data.msg)
  if(cmd==='exit'&&!data.report)return location.replace('/')
  if(data.report){report=data.report;tab='report'}
  else if(old&&(old.phase!==g?.phase||old.code!==g?.code)){tab='';selected=''}
  if(cmd==='cast'&&cast)fishingAudio.play('cast')
  if(cmd==='cancel'||(old?.phase==='fishing'&&!live))fishingAudio.cancel()
  if(cmd==='dismiss'||cmd==='release')fishingAudio.play('release')
  if(oldCast&&!oldCast.landed&&live){
   if(!cast&&(cmd==='hook'||cmd==='view')){
    fishingAudio.play('escape')
    if(cmd==='view')toast('鱼跑了，再试一次')
   }else if(cast&&!cast.landed&&cast.step>oldCast.step){
    fishingAudio.play(cast.miss>oldCast.miss?'miss':'reel')
   }
  }
  if(cast?.landed&&!oldCast?.landed){
   tab='bag';selected='new';rot=false;fishingAudio.play('landed')
  }
  if(['dismiss','keep','equip','cancel','start','exit'].includes(cmd)&&!data.report)tab=''
  if(['move','split','store','release','sell','tidy','expand'].includes(cmd)){
   selected=cast?.landed?'new':'';rot=false
  }
  if(cmd==='upgrade'){materials=[];if(p[craft]===5)track=''}
  const key=[g?.code,g?.rev,p.v,cast?.id,R.period(now()),g?.players.map(m=>m.status)].join('|')
  if(write||renderKey!==key){
   renderKey=key;render()
   if(write||!tab||tab==='rank'||!sheet.open||old?.phase!==g?.phase||old?.code!==g?.code||oldCast?.id!==cast?.id)drawSheet()
  }
 }catch(err){console.error(err);toast('连接中断，正在重新同步')}
 finally{if(write)pending=false}
}
async function lobbyOp(op,extra={}){
 if(pending)return
 request++;pending=true
 try{
  const res=await fetch('/api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op,code:g?.code,rev:g?.rev,...extra})})
  const data=await res.json()
  if(data.error)return toast(data.error)
  if(op==='kind')location.replace('/')
 }catch{toast('网络异常')}
 finally{pending=false;call()}
}
function render(){
 setScene()
 fishingAudio.scene(live?site:null,R.period(now()))
 const heading=live?R.names[site.area]+' · '+site.name:'闲钓时光'
 app.className=live?'playing':'landing'
 $('header').hidden=false
 $('#heading').textContent=heading
 $('.cash').innerHTML=gold(p.gold)
 $('#content').innerHTML=live?play():lobby()
 frame()
}
function lobby(){
 const frozen=me?.ready
 const chosen=R.sites.filter(s=>s.area===area)
 const people=g?.players.map(m=>'<div class="person"><span>'+(m.id===g.host?'♛ ':'')+m.name+(m.id===user.id?'（我）':'')+'</span>'+(host&&m.id!==user.id?button('remove:'+m.id,'移出','link'):'')+'<small>'+(m.ready?'已准备':'准备中')+'</small></div>').join('')
 const labels=['湖面平静，柳荫下有鲫鱼和鲤鱼。','湖心竹亭附近有锦鲤和银龙鱼。','黄金龙鲤 · 早上、黄昏出没','溪水清浅，适合寻找白条鱼。','峡谷急流中潜藏着巨型鲶鱼。','苍龙巨鲟 · 黄昏、夜晚出没','港口盛产鲭鱼和黄金石斑鱼。','深海巨鲨 · 夜晚出没']
 const tabs=R.names.map((s,i)=>button('area:'+i,s,area===i?'active':'',!host)).join('')
 const cards=chosen.map(s=>button('site:'+s.id,'<div class="thumb" style="'+bg(s.id,1)+'"><small>'+R.levels[s.tier]+'</small></div><b>'+s.name+'</b><span>'+(s.fee?gold(s.fee):'免费')+'</span>','site '+(s.id===site.id?'chosen':''),!host)).join('')
 const cost=site.fee?num(site.fee)+' 金币':'免费'
 const ready=button('ready',frozen?'取消准备':('准备 · '+cost),frozen?'':'primary',!frozen&&p.gold<site.fee)
 const start=host?button('start','开始钓鱼','primary',!g.players.every(m=>m.ready)):''
 return '<div class="lobby"><section class="grounds"><h1>'+site.name+'</h1><p>'+labels[site.id]+'</p><div class="row tabs">'+tabs+'</div><div class="cards">'+cards+'</div><p class="terms">'+R.levels[site.tier]+'钓场 · 品质判定 ×'+(site.tier+1)+' · 每人 '+cost+(site.tier===2&&p.equipped<3?' · 挑战鱼王需要路亚竿':'')+'</p></section>'+
 '<aside class="panel"><div class="row spread"><h2>'+(g?'房间 '+g.code:'个人营地')+'</h2>'+(g?button('invite','复制邀请','small'):'')+'</div>'+
 (g?'<div class="people">'+people+'</div>':'<p>'+user.name+'，欢迎回来。</p>')+
 '<div class="row gear">'+button('rods',icon('rods',p.equipped)+R.rods[p.equipped],'',frozen)+button('bag',icon('bags',p.bag)+bagText(),'',frozen)+'</div>'+
 '<div class="menu">'+button('bag','仓库','',frozen)+button('shop','商店','',frozen)+button('craft','工坊','',frozen)+button('book','图鉴')+'</div>'+
 (g?'<small>'+(p.gold<site.fee?'金币不足，请换场或出售鱼获':'开局时扣费 · '+g.players.filter(m=>m.ready).length+'/'+g.players.length+' 已准备')+'</small><div class="row actions">'+ready+start+'</div>':button('create','创建钓鱼房间','primary'))+
 '<div class="row spread">'+button('leave',g?'离开房间':'返回大厅','link')+(host?button('switch','切换游戏','link'):p.last&&!g?button('last','上次结算','link'):'')+'</div></aside></div>'
}
function actor(m,i,n){
 const mine=m.id===user.id
 const x=n===1?50:50+(i-(n-1)/2)*Math.min(21,80/(n-1))
 const facing=x>55?-1:1
 const active=mine?!!cast&&!cast.landed:['等鱼','中鱼'].includes(m.status)
 const pole=R.colors[m.rod]||'#ffdf92'
 const sprite=mine?'<img src="/fishing/angler.png" alt="">':'<div class="friend" style="background-position:'+((i%3)*50)+'% center"></div>'
 return '<div class="actor '+(mine?'mine':m.status==='中鱼'?'hooked':'')+'" style="left:'+x+'%;--dir:'+facing+';--hue:'+(mine?0:Math.floor(i/3)*18)+'deg"><div class="figure">'+
 '<svg viewBox="0 0 200 250" class="pole" aria-hidden="true"><path d="M48 201 Q90 72 148 91" stroke="#341f17" stroke-width="4"/><path d="M48 201 Q90 72 148 91" stroke="'+pole+'" stroke-width="2.1"/>'+
  (active?'<path d="M148 91 L157 128" stroke="white" stroke-width=".85"/><g class="float"><ellipse cx="157" cy="130" rx="18" ry="4" stroke="white"/><path d="M157 130v-12" stroke="white" stroke-width="5"/><path d="M157 126v-8" stroke="#eb3636" stroke-width="5"/></g><text x="157" y="106" stroke="white" stroke-width="2" fill="#fb352b">!</text>':'')+'</svg>'+sprite+'</div><small>'+m.name+'</small></div>'
}
function tracker(){
 const rec=track&&R.requirements(p,track)
 if(!rec)return ''
 return '<div class="tracker"><b>'+(track==='rod'?R.rods:R.bags)[p[track]+1]+(rec.any?' · 任选一条':'')+'</b>'+
  rec.rows.map(r=>'<small>'+fishName(r.id)+' '+r.min+'–'+r.max+' cm · '+Math.min(r.n,r.matches.length)+'/'+r.n+'</small>').join('')+'</div>'
}
function play(){
 const sorted=g.players.filter(m=>m!==me)
 sorted.splice(Math.floor(sorted.length/2),0,me)
 const actors=sorted.map((m,i)=>actor(m,i,sorted.length)).join('')
 const gear=button('rods',icon('rods',p.equipped)+R.rods[p.equipped],'',!!cast)+button('bait',icon('bait',bait)+R.baits[bait]+' ×'+(bait?inBag(bait):'∞'),'',!!cast)
 const action=cast?.landed?button('bag','处理鱼获','primary'):cast?'<div id="meter"></div>'+button('hook','提竿','primary'):button('cast','抛竿','primary')
 return '<nav>'+button('rank','钓友 '+g.players.length+'/8')+button('craft','目标')+button('book','图鉴')+'</nav>'+
 (g.history.length?'<div class="news">'+g.history[0]+'</div>':'')+
 tracker()+'<div class="stage '+(sorted.length>1?'group':'')+'">'+actors+'</div><div class="dock"><div class="row gear">'+gear+'</div><div class="mainAction">'+action+'</div><div class="row gear">'+button('bag',icon('bags',p.bag)+bagText(),'',!!cast&&!cast.landed)+button(cast&&!cast.landed?'cancel':'leave',cast&&!cast.landed?'收竿':'撤离','exit')+'</div></div>'
}
function frame(){
 if(!p)return
 if($('#clock'))$('#clock').textContent=clock()
 if(!live||!cast||cast.landed)return
 const t=now(),bit=t>=cast.bite,btn=$('[data-act=hook]'),meter=$('#meter')
 if(!btn)return
 if(bit&&t<cast.deadline&&biteSound!==cast.id){
  fishingAudio.play('bite');biteSound=cast.id
  if(sheet.open){tab='';sheet.close()}
 }
 const left=Math.max(0,cast.deadline-t)
 const lure=cast.rod>=3
 const label=!bit?'等待咬钩…':!left?'鱼已逃走':lure?'立即收线':'提竿'
 if(btn.textContent!==label)btn.textContent=label
 btn.disabled=!bit||!left||t<cast.start
 app.classList.toggle('biting',bit&&!!left)
 if(!bit)return
 if(!lure){
  meter.innerHTML='<b>'+(left/1000).toFixed(1)+' s</b><div class="bar"><i style="width:'+left/30+'%"></i></div>'
 }else{
  if(!$('#needle'))meter.innerHTML='<b>收线 '+(cast.step+1)+' / '+cast.count+' · '+['轻微','普通','强烈','凶猛','极强'][cast.force]+(cast.miss?' · 已失误':'')+'</b><div class="bar"><i style="left:'+cast.left+'%;width:'+cast.width+'%"></i><em id="needle"></em></div>'
  $('#needle').style.left=R.pointer(cast,t+latency)+'%'
 }
}


function grid(n){
 const s=R.space(p,n),protect=R.protectedIds(p)
 const pendingFish=n===0&&selected==='new'?{...cast.fish,rot}:null
 const loc=pendingFish&&R.spot(p,pendingFish,0)
 let preview=''
 if(loc){
  const [w,h]=R.shape({...pendingFish,rot:loc.rot})
  preview='<div class="placement" style="grid-column:'+(loc.x+1)+' / span '+w+';grid-row:'+(loc.y+1)+' / span '+h+'"></div>'
 }
 const items=p.items.filter(i=>i.page===n).map(i=>{
  const [w,h]=R.shape(i),k=i.bait??R.fish[i.f].grade
  const dim=n&&filter!=='all'&&filter!==(i.bait?'bait':'fish')
  return '<button data-act="item:'+i.id+'" aria-label="'+(i.bait?R.baits[k]:R.fish[i.f].name)+'" class="piece '+(selected===i.id?'selected':dim?'dim':'')+'" style="--color:'+R.colors[k]+';grid-column:'+(i.x+1)+' / span '+w+';grid-row:'+(i.y+1)+' / span '+h+'">'+
  '<span style="width:'+(i.rot?h/w*100:100)+'%;height:'+(i.rot?w/h*100:100)+'%;transform:rotate('+(i.rot?90:0)+'deg)">'+icon(i.bait?'bait':'fish',i.bait??i.f)+'</span>'+
  (i.bait?'<b>'+i.n+'</b>':i.lock?'<b>锁</b>':protect.has(i.id)?'<b>★</b>':'')+'</button>'
 }).join('')
 return '<section><div class="row spread"><b>'+(n?p.labels?.[n]||'仓库 '+n:R.bags[p.bag])+' · '+R.used(p,n)+'/'+s*s+'</b>'+button('tidy:'+n,'整理','small')+'</div><div class="grid" data-page="'+n+'" style="--s:'+s+'">'+items+preview+'<div class="ghost"></div></div></section>'
}
function picked(){
 return selected==='new'?cast?.fish:p.items.find(i=>i.id===selected)
}
function inventory(){
 const i=picked(),isNew=selected==='new'
 const hint=cast?.landed&&!isNew?button('item:new','返回新鱼获','primary'):''
 const grids=grid(0)+(live?'':grid(page))
 let detail='<p>点选物品，再点空格放置。也可拖动，按 R 旋转。★ 为升级材料。</p>'
 if(i){
  const [w,h]=R.shape({...i,rot})
  const facts=i.bait?'每组最多 50 个':w+'×'+h+'　'+gold(i.value)+'　每格 '+(i.value/w/h).toFixed(1)
  const controls=isNew?button('dismiss','放生')+button('keep','放入背包','primary'):
   (i.bait?button('split','拆分','',i.n<2):button('lock',i.lock?'解锁':'锁定'))+
   (live?button('release','放生','',i.lock):button('transfer',i.page?'取出':'存入','primary'))
  detail='<div class="detail">'+(isNew?'<h3>'+(cast.record?'新纪录':'新鱼获')+'</h3>':'')+icon(i.bait?'bait':'fish',i.bait??i.f)+'<h3>'+nameOf(i)+'</h3><p>'+facts+'</p>'+
   (isNew&&target(i)?'<p class="gold">符合工坊升级要求</p>':'')+
   '<div class="row wrap">'+(!i.bait?button('rotate','旋转'+(rot?' ↻':'')):'')+controls+'</div></div>'
 }
 const pages=Array.from({length:p.pages},(_,i)=>button('page:'+(i+1),i+1,page===i+1?'active':'')).join('')
 return '<div class="inventory '+(live?'live':'')+'">'+(live?'<section>'+detail+hint+'</section>':'')+grids+'</div>'+
 (live?'':'<div class="row wrap pages">'+pages+(p.pages<6?button('expand','＋ 扩容 '+gold(R.pages[p.pages])):'')+button('store','一键存入')+button('shop','商店')+'</div><div class="row wrap">'+button('rename','更改页名','small')+
 ['all','fish','bait'].map((k,j)=>button('filter:'+k,['全部','鱼获','鱼饵'][j],'small '+(filter===k?'active':''))).join('')+'</div>'+detail)
}
function shop(){
 const protection=R.protectedIds(p)
 const fish=p.items.filter(i=>!i.bait)
 const sellable=fish.filter(i=>!i.lock&&!protection.has(i.id))
 const sum=sellable.reduce((n,i)=>n+i.value,0)
 return '<div class="row tabs">'+button('shop','出售鱼获','active')+button('buy','购买鱼饵')+button('bag','仓库')+'</div><p>★ 升级材料和锁定鱼获不会被批量出售。</p><div class="sales">'+
 (fish.map(i=>'<div class="line">'+icon('fish',i.f)+'<span>'+nameOf(i)+'<small>'+(i.page?'仓库 '+i.page:'背包')+(protection.has(i.id)?' · ★材料':'')+'</small></span>'+button('sell:'+i.id,i.lock?'已锁定':gold(i.value)+' 出售','',i.lock)+'</div>').join('')||'<p>尚无鱼获，去钓场试试吧。</p>')+
 '</div>'+button('sell:all','全部出售 · '+sellable.length+' 条　'+gold(sum),'primary',!sellable.length)
}
function baitList(buy){
 return (buy?'<div class="row tabs">'+button('shop','出售鱼获')+button('buy','购买鱼饵','active')+button('bag','仓库')+'</div><p>购入随身背包，每组最多 50 个。</p>':'')+
 '<p>'+R.levels[site.tier]+'钓场 · 紫色及以上咬钩率</p>'+R.baits.map((name,k)=>{
  const q=R.odds[k].slice(3).reduce((a,b)=>a+b,0)/100
  const prob=(100*(1-(1-q)**(site.tier+1))).toFixed(2)
  return '<div class="line">'+icon('bait',k)+'<span>'+color(k,name)+' · '+prob+'%<small>随身 '+(k?inBag(k):'无限')+'</small></span>'+
   (buy?(k?button('buyOne:'+k,gold(R.costs[k])+' 购买'):'免费'):button('choose:'+k,bait===k?'已选用':'选用',bait===k?'active':'',!!k&&!inBag(k)))+'</div>'
 }).join('')
}
function workshop(){
 const tier=p[craft],names=craft==='rod'?R.rods:R.bags
 const rec=R.requirements(p,craft)
 let html='<div class="row tabs">'+button('type:rod','鱼竿',craft==='rod'?'active':'')+button('type:bag','背包',craft==='bag'?'active':'')+'</div>'
 if(!rec)return html+'<h3>'+names[tier]+' · 已满级</h3>'
 if(!materials.length)materials=rec.selected.map(i=>i.id)
 const count=rec.any?1:rec.rows.reduce((a,r)=>a+r.n,0)
 return html+'<div class="line">'+icon(craft==='rod'?'rods':'bags',tier+1)+'<h3>'+names[tier]+' → '+color(tier+1,names[tier+1])+'</h3>'+gold(rec.cost)+'</div><p>'+(rec.any?'以下任选一条':'收集以下材料')+' · 已选 '+materials.length+'/'+count+'</p>'+
 rec.rows.map(r=>{
  const f=R.fish[r.id]
  return '<div class="line">'+icon('fish',r.id)+'<span>'+fishName(r.id)+'　'+r.min+'–'+r.max+' cm ×'+r.n+'<small>'+R.names[f.area]+(f.king?' · 高级 · '+R.kingTimes[f.area].map(t=>R.times[t]).join('/'):'')+'</small></span><b>'+r.matches.length+'/'+r.n+'</b></div>'+
  (!live?r.matches.map(i=>button('material:'+i.id,i.cm+' cm · '+(i.page?'仓库 '+i.page:'背包'),materials.includes(i.id)?'small active':'small')).join(''):'')
 }).join('')+'<div class="row wrap">'+button('track',track===craft?'取消追踪':'追踪材料')+(live?'<p>撤离后可在工坊升级</p>':button('upgrade','确认升级','primary',!rec.enough||materials.length!==count||p.gold<rec.cost))+'</div>'
}
function album(){
 const records=Object.values(p.book)
 const total=records.reduce((s,r)=>s+r.count,0)
 const awards=[['初出茅庐',total>=1],['百竿达人',total>=100],['巨物猎人',records.some(r=>r.max>200)],['路亚大师',p.lureCount>=100],['满载而归',p.bag===5],['海神',p.rod===5],['三域钓王',[11,23,35].every(id=>p.book[id])],['鱼类收藏家',records.length===36],['富甲一方',p.revenue>=1000000]]
 return '<details><summary>成就 '+awards.filter(a=>a[1]).length+'/9　累计捕获 '+total+' 条</summary><p>'+awards.map(([name,ok])=>ok?'<b class="gold">★ '+name+'</b>':'☆ '+name).join('　')+'</p><p>路亚上鱼 '+(p.lureCount||0)+' 条　累计售出 '+gold(p.revenue||0)+'</p></details><div class="row tabs">'+R.names.map((n,i)=>button('region:'+i,n,bookArea===i?'active':'')).join('')+'</div><div class="album">'+
 R.fish.filter(f=>f.area===bookArea).map(f=>{
  const b=p.book[f.id]
  return '<article class="'+(b?'':'hiddenFish')+'">'+icon('fish',f.id)+fishName(f.id)+'<small>'+f.min+'–'+f.max+' cm</small><small>'+(b?'捕获 '+b.count+' · 最大 '+b.max+' cm':'未发现')+'</small>'+(b?'<small>首次 '+new Date(b.first).toLocaleDateString()+'</small>':'')+(f.king?'<small>高级 · '+R.kingTimes[f.area].map(t=>R.times[t]).join('/')+'</small>':'')+'</article>'
 }).join('')+'</div>'
}
function results(){
 const s=R.sites[report.site]
 return '<h3>'+s.name+' · '+duration(report.seconds)+'</h3><p>捕获 '+report.caught+' 条　放生 '+report.released+' 条　带出 '+report.brought+' 条</p>'+
 [['鱼获估值',report.value],['入场费',-s.fee],['鱼饵成本',-report.cost],['预计净收益',report.value-s.fee-report.cost]].map(([k,v])=>'<div class="line"><span>'+k+'</span>'+gold(v)+'</div>').join('')+
 '<p>鱼获仍在背包中，出售后获得金币。</p><div class="row actions">'+button('bag','整理仓库')+button('shop','出售鱼获','primary')+'</div>'
}
function drawSheet(){
 document.body.append($('#toast'))
 if(!tab){sheet.close();return}
 const titles={bag:live?'鱼获背包':'背包与仓库',book:'鱼类图鉴　'+Object.keys(p.book).length+'/36',rods:'选择鱼竿',shop:'渔获商店',buy:'购买鱼饵',rank:'本局钓友',craft:live?'升级目标':'渔具工坊',report:'撤离结算',bait:'选用鱼饵',help:'钓鱼指南'}
 const panels={bag:inventory,shop,buy:()=>baitList(true),bait:()=>baitList(false),craft:workshop,book:album,report:results,
  rods:()=>R.rods.map((n,k)=>'<div class="line">'+icon('rods',k)+'<span>'+color(k,n)+'<small>'+(k>=3?'路亚 · 大型权重 '+R.weights[k][site.tier][2]+'%':'普通 · 3 秒提竿')+'</small></span>'+button('equip:'+k,k>p.rod?'未解锁':k===p.equipped?'已装备':'装备','',k>p.rod||k===p.equipped)+'</div>').join(''),
  rank:()=>g.players.slice().sort((a,b)=>b.value-a.value).map(m=>'<div class="line"><span>'+m.name+' · '+m.status+'<small>'+m.caught+' 条 · 最大 '+m.max+' cm</small></span>'+gold(m.value)+'</div>').join('')+g.history.map(h=>'<p>'+h+'</p>').join(''),
  help:()=>'<h3>先备好鱼饵，再选钓场</h3><p>开局每人扣一次入场费。普通场免费，中级和高级分别抽 2 次、3 次品质，保留最高结果。鱼王只在高级场指定时段出现，需路亚竿。每 5 分钟更换时段。</p><h3>点击主按钮或按空格</h3><p>等待浮漂下沉，普通竿 3 秒内提竿。路亚竿在指针进入绿色区时收线，3 段以上允许失误一次。每竿消耗 1 个饵。</p><h3>留鱼与撤离</h3><p>鱼可旋转，不可重叠。放生也能解锁图鉴。点击撤离带回鱼获，出售赚金币，或保留工坊需要的尺寸。仓库和商店只在岸上开放。</p>'}
 sheet.className='panel '+tab
 sheet.innerHTML='<div class="row spread title"><h2>'+titles[tab]+'</h2><span>'+gold(p.gold)+'</span>'+button('close','关闭','small')+'</div>'+panels[tab]()
 if(tab==='shop'||tab==='buy')sheet.innerHTML='<div class="merchant"></div><section class="trading">'+sheet.innerHTML+'</section>'
 sheet.append($('#toast'))
 if(!sheet.open)sheet.showModal()
}
function openTab(name){
 tab=name;selected=cast?.landed?'new':'';materials=[];rot=false
 drawSheet();sheet.scrollTop=0
}
sheet.oncancel=e=>{e.preventDefault();openTab('')}


function choose(id){
 selected=id;rot=!!picked()?.rot;drawSheet()
}
function position(grid,e){
 const b=grid.getBoundingClientRect(),n=+grid.dataset.page,s=R.space(p,n)
 const x=Math.floor((e.clientX-b.left)/b.width*s),y=Math.floor((e.clientY-b.top)/b.height*s)
 return {page:n,loc:{x,y,rot}}
}
function drop(grid,e){
 const i=picked()
 if(!i)return
 const {loc,page}=position(grid,e)
 if(!R.fits(p,{...i,rot},page,loc.x,loc.y))return toast('空间不足，试试旋转或整理')
 call(selected==='new'?'keep':'move',{id:i.id,loc,page})
}
sheet.onpointerdown=e=>{
 const piece=e.target.closest('.piece')
 if(!piece)return
 drag={id:piece.dataset.act.split(':')[1],x:e.clientX,y:e.clientY}
}
document.addEventListener('pointermove',e=>{
 if(!drag)return
 if(!drag.active&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<6)return
 if(!drag.active){selected=drag.id;rot=picked().rot;drag.active=true}
 sheet.querySelectorAll('.ghost').forEach(i=>i.hidden=true)
 const grid=document.elementFromPoint(e.clientX,e.clientY)?.closest('.grid')
 if(!grid)return
 const {loc,page}=position(grid,e),item={...picked(),rot},[w,h]=R.shape(item)
 const hint=grid.querySelector('.ghost')
 hint.hidden=false
 hint.style.cssText='display:block;position:absolute;left:'+loc.x*100/R.space(p,page)+'%;top:'+loc.y*100/R.space(p,page)+'%;width:'+w*100/R.space(p,page)+'%;height:'+h*100/R.space(p,page)+'%;background:'+(R.fits(p,item,page,loc.x,loc.y)?'#35ffab88':'#ed483888')
})
let dragEnd=0
document.addEventListener('pointerup',e=>{
 if(drag?.active){
  dragEnd=Date.now()
  const el=document.elementFromPoint(e.clientX,e.clientY),grid=el?.closest('.grid')
  const target=el?.closest('.piece')?.dataset.act.split(':')[1]
  if(grid&&target&&target!==selected&&picked()?.bait)call('move',{id:selected,page:+grid.dataset.page,target})
  else if(grid)drop(grid,e)
  drawSheet()
 }
 drag=null
})
document.onpointercancel=()=>{drag=null;if(tab==='bag')drawSheet()}
function act(action){
 const [cmd,arg]=action.split(':'),k=Number(arg),i=picked()
 if(pending)return
 if(['help','rods','bag','shop','buy','craft','rank','book','bait'].includes(cmd))return openTab(cmd)
 switch(cmd){
  case 'area':if(k!==area)call('site',{site:R.sites.find(s=>s.area===k).id});break
  case 'region':bookArea=k;drawSheet();break
  case 'site':if(k!==site.id)call('site',{site:k});break
  case 'invite':{
   const link=location.origin+'/?room='+g.code
   navigator.clipboard?.writeText(link).then(()=>toast('已复制邀请链接')).catch(()=>prompt('复制邀请链接',link))
   if(!navigator.clipboard)prompt('复制邀请链接',link)
   break
  }
  case 'remove':if(confirm('移出这位钓友？'))lobbyOp('remove',{id:k});break
  case 'switch':lobbyOp('kind',{kind:'board'});break
  case 'create':lobbyOp('create',{kind:'fishing'});break
  case 'leave':
   if(!g)return location.replace('/')
   if(confirm(live?'确认撤离并带出背包内的鱼获？':'离开这个房间？'))call('exit')
   break
  case 'last':report=p.last;openTab('report');break
  case 'close':openTab('');break
  case 'equip':call('equip',{k});break
  case 'choose':bait=k;openTab('');render();break
  case 'cast':call('cast',{bait});break
  case 'item':choose(arg);break
  case 'rotate':rot=!rot;drawSheet();break
  case 'keep':{
   const spot=R.spot(p,{...cast.fish,rot},0)
   if(spot)call('keep',{loc:spot})
   else toast('空间不足，先整理背包或放生旧鱼')
   break
  }
  case 'release':case 'dismiss':
   if(confirm('确认放生这条鱼？放生后不能找回。'))call(cmd,{id:i.id,page:0})
   break
  case 'transfer':call('move',{id:i.id,page:i.page?0:page});break
  case 'lock':call('lock',{id:i.id,page:i.page});break
  case 'split':{
   const n=Number(prompt('拆出几个？最多 '+(i.n-1),1))
   if(n)call('split',{page:i.page,id:i.id,n})
   break
  }
  case 'page':page=k;selected='';drawSheet();break
  case 'filter':filter=arg;drawSheet();break
  case 'rename':{
   const name=prompt('仓库页名（最多 8 个字）',p.labels?.[page]||'仓库 '+page)
   if(name)call('rename',{page,name})
   break
  }
  case 'track':track=track===craft?'':craft;openTab('');render();toast(track?'钓鱼时显示材料需求':'已取消追踪');break
  case 'expand':if(confirm('花费 '+R.pages[p.pages]+' 金币增加一页仓库？'))call('expand');break
  case 'tidy':call('tidy',{page:k});break
  case 'store':call('store',{page:0});break
  case 'buyOne':{
   const n=Number(prompt(R.baits[k]+' · 单价 '+R.costs[k]+' 金币，购买数量（1–500）',1))
   if(n)call('buy',{n,bait:k,page:0})
   break
  }
  case 'sell':if(confirm(arg==='all'?'出售全部未锁定的非任务鱼获？':'确认出售这条鱼？出售后无法用于升级。'))call('sell',{id:arg});break
  case 'type':craft=arg;materials=[];drawSheet();break
  case 'material':{
   const rec=R.requirements(p,craft),r=rec.rows.find(r=>r.matches.some(i=>i.id===arg))
   if(materials.includes(arg)){toast('点另一条鱼替换当前材料');break}
   if(rec.any)materials=[arg]
   else{
    const matches=materials.filter(id=>r.matches.some(i=>i.id===id))
    if(matches.length>=r.n)materials.splice(materials.indexOf(matches[0]),1)
    materials.push(arg)
   }
   drawSheet();break
  }
  case 'upgrade':{
   const names=materials.map(id=>p.items.find(i=>i.id===id)).map(i=>R.fish[i.f].name+' '+i.cm+' cm')
   if(confirm('消耗 '+R.requirements(p,craft).cost+' 金币及 '+names.join('、')+' 升级？'))call('upgrade',{type:craft,ids:materials})
   break
  }
  case 'ready':call(cmd,{site:site.id});break
  case 'start':case 'hook':case 'cancel':call(cmd);break
 }
}
const volumeSlider=$('#volume'),volumeButton=$('#volume-button'),volumePanel=$('#volume-panel'),muteButton=$('[data-act=sound]')
function showVolume(open){
 volumePanel.hidden=!open
 volumeButton.setAttribute('aria-expanded',String(open))
}
function updateVolume(){
 const level=fishingAudio.volume
 volumeSlider.value=level
 volumeSlider.setAttribute('aria-valuetext',level+'%')
 $('#volume-panel output').value=level+'%'
 muteButton.setAttribute('aria-pressed',String(!level))
 muteButton.title=level?'静音':'取消静音'
}
volumeButton.onclick=()=>showVolume(volumePanel.hidden)
volumeSlider.oninput=()=>{
 fishingAudio.setVolume(volumeSlider.valueAsNumber)
 updateVolume()
}
volumeSlider.onchange=()=>{if(!live)fishingAudio.play('on')}
updateVolume()
document.addEventListener('click',e=>{
 if(!volumePanel.hidden&&!e.target.closest('.sound-controls'))showVolume(false)
 fishingAudio.unlock()
 if(Date.now()-dragEnd<100&&e.target.closest('.grid'))return
 const b=e.target.closest('[data-act]')
 if(b===muteButton){fishingAudio.toggle();updateVolume();return}
 if(b)return act(b.dataset.act)
 const grid=e.target.closest('.grid')
 if(grid&&selected)drop(grid,e)
})
document.addEventListener('keydown',e=>{
 if(e.code==='Escape'&&!volumePanel.hidden){
  showVolume(false);volumeButton.focus();return
 }
 if(e.repeat)return
 if(e.code==='KeyR'&&tab==='bag'&&picked())act('rotate')
 if(e.code==='Space'&&live&&!sheet.open){
  if(!cast&&e.target.closest?.('.sound-controls button'))return
  e.preventDefault()
  const b=$('.mainAction button')
  if(b&&!b.disabled)b.click()
 }
})
call()
setInterval(async()=>{
 if(pending||polling)return
 polling=true
 try{await call()}finally{polling=false}
},1000)
setInterval(()=>{if(!cast)frame()},500)
function animate(){if(cast)frame();requestAnimationFrame(animate)}
requestAnimationFrame(animate)
