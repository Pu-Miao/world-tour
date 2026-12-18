const $=s=>document.querySelector(s),panel=$('#panel'),modal=$('dialog')
let maps,mapId,tiles,user,g,me,mode='login',busy=false,loaded=false,toastId,sound=true,audio,last='',invite=new URLSearchParams(location.search).get('room')||''
if(!/^\d{6}$/.test(invite))invite=''
$('.logo').innerHTML=svg('<g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M9 29c12-20 33-20 46-6-6 15-18 23-31 19" stroke="#f0ce8e" stroke-width="3"/><path d="M3 37c12-8 21-4 32 2 9 5 16 7 25 0M5 46c10-7 18-5 28 0 10 5 19 6 27 0" stroke="#56a5b0" stroke-width="4"/><circle cx="45" cy="22" r="2.5" fill="#f0ce8e" stroke="none"/></g>')
function tone(freq=600){
 if(!sound||!audio)return
 let o=audio.createOscillator(),v=audio.createGain()
 o.frequency.value=freq;o.connect(v);v.connect(audio.destination);v.gain.setValueAtTime(.07,audio.currentTime);v.gain.exponentialRampToValueAtTime(.001,audio.currentTime+.2);o.start();o.stop(audio.currentTime+.21)
}
function speaker(){$('#sound').innerHTML=svg('<path fill="currentColor" d="M4 18h13L35 4v46L17 36H4Z"/><path d="'+(sound?'M43 15q11 12 0 24M50 7q18 20 0 40':'M42 18l17 18m0-18L42 36')+'" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round"/>')}
speaker()
$('#sound').onclick=()=>{sound=!sound;speaker();tone()}
document.addEventListener('click',()=>{if(!audio&&window.AudioContext)audio=new AudioContext()},{capture:true,once:true})
function toast(s,variant=''){
 clearTimeout(toastId)
 const notification=$('#toast')
 notification.className=variant
 notification.textContent=s
 toastId=setTimeout(()=>notification.textContent='',variant?5500:3000)
}
function show(title,s){$('#content').innerHTML='<h2>'+title+'</h2>'+s;modal.showModal()}
$('#close').onclick=()=>modal.close()
function priceTable(t,level=0,payments=[]){
 const names=['买地','盖房','第一次升级','第二次升级','第三次升级']
 const coins=n=>n.toLocaleString('zh-CN')
 let total=0
 const rows=t.costs.map((cost,i)=>{
  cost=payments[i]??cost
  total+=cost
  return '<tr class="'+(level===i+1?'current':'')+'"><td>'+names[i]+'</td><td>'+coins(cost)+'</td><td>'+coins(total)+'</td><td>'+coins(t.rents[i])+'</td></tr>'
 }).join('')
 return '<table class="pricing"><thead><tr><th>阶段</th><th>本次费用</th><th>累计投入</th><th>基础租金</th></tr></thead><tbody>'+rows+'</tbody></table>'
}
const utilityRules='持有者掷骰经过或停在起点时，其他玩家按名下已建房屋的当前租金总和缴费，含持有加成，每人四舍五入一次。单持电力公司或自来水厂收 1%，同一人持有两家合收 3%。空地、机场和公共事业免缴，飞行不触发。'
function utilityPreview(){
 return (g.utilityBills||[]).map(b=>{
  if(b.owner===me.id)return row('过起点预计收'+b.label+' '+b.rate+'%<strong>+'+b.total.toLocaleString()+'</strong>')
  if(!b.due)return ''
  return row('预计付'+b.label+' '+b.rate+'%<strong>−'+b.due.toLocaleString()+'</strong>')
 }).join('')
}
const airportRules='掷骰停在自己名下的机场，可选择飞往另一座机场。两座都是自己的免费飞，目的地无人持有付银行 500，目的地属于对手付对方 1,000。票款需有足够现金，超时默认不飞。伦敦飞夏威夷会跨过起点，飞越不领奖。夏威夷飞伦敦后，继续掷骰经过或停在起点可正常领奖。抵达后不收租、不能连飞。无人机场可按双倍地价买下，放弃或超时则结束回合。'
$('#rules').onclick=()=>show('游戏规则','<p>经典款 2–4 人，全球款 2–8 人。房主开局前选择地图，全球款在岔路口选择路线，保留剩余步数。超时由系统随机选路，停在岔路格时下次掷骰后再选。注册登录后创建房间，把邀请链接或六位房间号发给朋友。房主也能添加电脑。</p><h3>沿棋盘路线前进</h3><p>开局每人 '+(g?.startCash??10000).toLocaleString()+' 金币。每回合掷一次。经典款掷一枚骰子，全球款同时掷两枚，按总点数前进 2–12 格。掷骰经过或停在起点领 '+(g?.passBonus??2000).toLocaleString()+' 金币，开局站在起点不领。两项金额均由房主在开局前设置。机会、命运各有 12 张牌，落地自动抽取。启用 DeepSeek 后，模型根据匿名地产、房屋、机场及水电资产，从候选事件中选择实际执行的奖励或惩罚，金币按显示规则自动结算。</p><h3>特殊格</h3><p>所得税和财产税每次固定收取 700 金币。停在监狱只探访，进牢则随机跳过接下来 1–5 轮，每轮自动扣减一次。服刑期间其他玩家停在其名下的国家、机场和公共事业均免租，出狱后恢复。免费停车场不收费。</p><p>机场和公共事业可购买，租金固定，不能盖房。</p><h3>水电费</h3><p>'+utilityRules+'</p><h3>机场起飞</h3><p>'+airportRules+'</p><h3>收租机制</h3><p>停在无人拥有的国家可以购买。对手停在你的国家要付租金。买地后再次停在这块空地才能盖房。盖好后每次停在这里可升级一次，最多升级三次。路过不触发。</p><p>盖房费为原地价的 50%，每次升级费用比上一次建设费提高 30%，逐档四舍五入。空地租金为地价的 30%，盖房后为地价的 50%。每次升级后，基础租金比上一档提高 30%，逐档四舍五入到整数金币。</p><b>中国 · 地价 3,600 金币</b>'+(tiles?priceTable(tiles[1]):'')+'<p>本次费用由地主支付。同时持有中国和俄罗斯，两国各级租金提高 50%。同时持有美国和日本，两国各级租金提高 30%。</p><p>美国地主停在对手的日本或韩国时只付一半租金。买入无人持有的日本或韩国享七折，盖房和升级按原价。金额四舍五入到整数金币。</p><h3>结算</h3><p>现金可以为负，仍可收租、领起点奖励，租金和罚款照常全额扣除。买地、盖房、升级和付费乘机需要足额现金。净资产等于现金加所有地产的实际累计投入。负债上限为地产投入的 20%，向下取整。欠款等于上限时仍可继续，超过才清算出局。破产玩家排在所有未破产玩家之后。名下房屋和等级全部清除，地皮、机场和公共事业恢复待售。其他玩家停在该格时可以重新购买。每位在场玩家依次行动一次算一轮，服刑跳过也计入。达到房主设定的轮数后，按净资产从高到低排名，同分并列。房主可发起 20 秒结束投票，房主自动投同意，其他真人玩家各投一票，未投算弃权。同意多于不同意时按净资产结算，平票继续。不限轮数或提前只剩一名玩家时，最后一名未破产的玩家获胜。</p><p>掷骰限时 40 秒，投资限时 18 秒。超时自动掷骰。手动模式超时默认放弃投资或起飞。点击托管后，电脑会代替你掷骰、投资和选择免费航班，点击取消托管即可接手。断线后重新登录可回局，主动离开则交给电脑，最后一名真人离开时解散。</p>')
function btn(op,label,cls='',extra=''){return '<button class="'+cls+'" data-op="'+op+'" '+extra+'>'+label+'</button>'}
const row=s=>'<div class="row">'+s+'</div>'
function track(width,height){
 const points=[]
 for(let x=width;x>=1;x--)points.push([x,height])
 for(let y=height-1;y>=1;y--)points.push([1,y])
 for(let x=2;x<=width;x++)points.push([x,1])
 for(let y=2;y<height;y++)points.push([width,y])
 return points
}
const paths={classic:track(12,7)}
const diceTotal=dice=>dice.reduce((sum,value)=>sum+value,0)
const zoneColors=['#e55343','#e38c23','#ad5fd1','#267fbd','#e36c92','#27976a','#745ed1','#008bb7','#cf8732','#df5a49','#367ada','#21988a','#ba559c','#558939','#d56329','#7964be','#218ea5','#295baa','#278483']
function board(){
 const global=mapId==='global'
 $('#board').classList.toggle('global',global)
 document.querySelectorAll('#board .tile,#islandSurface').forEach(el=>el.remove())
 let surface=$('#board')
 if(global){
  surface=document.createElement('div')
  surface.id='islandSurface'
  surface.innerHTML='<svg id="routesLayer" viewBox="0 0 1536 1024" aria-hidden="true"></svg>'
  $('#board').append(surface)
 }
 $('#title').innerHTML=global?'环球之旅<small>51 COUNTRIES</small>'+btn('atlas','查看 51 国图鉴','atlasOpen')+'<div id="progress"></div>':'<span>经典款大富翁</span>'

 tiles.forEach((t,i)=>{
 const b=document.createElement('button')
 b.className='tile '+t.type
 b.id='t'+i
 b.style.setProperty('--color',(global?zoneColors:palette)[t.zone])
 if(global){
  const {x,y,next}=maps.global.roads[i]
  b.style.left=x/1536*100+'%'
  b.style.top=y/1024*100+'%'
  b.classList.toggle('junction',next.length>1)
  b.classList.toggle('longName',t.name.length>=4)
  b.title=t.name+(t.price?' · '+t.price:'')+(next.length>1?' · 岔路口':'')
  b.innerHTML='<b>'+t.name+'</b>'+(t.price?'<small>'+t.price+'</small>':'')+'<span class="tokens"></span>'
 }else{
  const [x,y]=paths.classic[maps.classic.order.indexOf(i)]
  b.style.gridArea=y+'/'+x
  if((x===1||x===12)&&(y===1||y===7))b.classList.add('corner')
  b.innerHTML=art(t,i)+'<b class="classicTileName">'+(i===0?'← ':'')+t.name+'</b>'+(t.price?'<small>'+t.price+'</small>':t.tax?'<strong>−'+t.tax+'</strong>':'')+'<span class="tokens"></span>'
 }
 b.onclick=()=>detail(i);surface.append(b)
 })
}
function branchOptions(cur,mine){
 const roads=maps.global.roads
 const choices=roads[cur.pos].next.map((edge,index)=>{
  let to=edge.to
  const via=[roads[cur.pos]]
  const color=['routeA','routeB','routeC'][index]
  let left=g.stepsLeft
  while(left>0){
   via.push(roads[to])
   $('#t'+to).classList.add(color)
   left--
   if(!left||roads[to].next.length>1||to===0)break
   to=roads[to].next[0].to
  }
  const line=document.createElementNS('http://www.w3.org/2000/svg','polyline')
  line.setAttribute('points',via.map(v=>v.x+','+v.y).join(' '))
  line.classList.add(color)
  $('#routesLayer').append(line)
  $('#t'+to).classList.add('destination')
  const dest=tiles[to],plot=g.plots[to]
  const fee=g.discounts?.find(d=>d.i===to)
  let note=left?dest.name+'再选路':dest.name
  if(!left&&plot)note+=plot.owner===cur.id?' · 自有':' · 租 '+(mine?fee?.rent??plot.rent:plot.rent)
  if(!left&&!plot&&dest.price)note+=' · '+(mine?fee?.price??dest.price:dest.price)
  return btn('branch',edge.label+'<small>'+note+'</small>',color,'data-to="'+edge.to+'" '+(mine?'':'disabled'))
 })
 return '<div class="forkActions">'+choices.join('')+'</div>'
}
const marketPicks=new Set()
let marketRoundKey
function updateMarketPicks(){
 for(const button of document.querySelectorAll('.marketPoints [data-point]')){
  const picked=marketPicks.has(Number(button.dataset.point))
  button.setAttribute('aria-pressed',String(picked))
  button.disabled=!picked&&marketPicks.size===2
 }
 const confirm=$('[data-op=marketGuess]')
 if(confirm){
  confirm.disabled=marketPicks.size!==2
  confirm.textContent='确认猜点 · '+marketPicks.size+'/2'
 }
}
function marketView(player,mine){
 const coins=n=>n.toLocaleString('zh-CN')
 if(g.phase==='marketOffer'){
  if(!mine)return '<p>等待 '+player.name+' 选择投入金额</p>'
  const max=Math.min(Math.floor(player.money),Math.floor((Number.MAX_SAFE_INTEGER-player.money)/7))
  return '<p>可用现金 '+coins(max)+' · 每轮选两点，任中一点即命中</p><form id="marketForm">'+
   '<label>投入金币 <input name="amount" type="number" inputmode="numeric" min="500" max="'+max+'" step="1" required value="500"></label>'+
   '<div class="marketControls"><button type="button" data-op="marketMax" data-max="'+max+'">全部现金</button><button class="primary">确认投入</button><button type="button" data-op="pass">放弃</button></div></form>'+
   '<small>命中 0 / 1 / 2 / 3 次，分别返还 0 / 50% / 3倍 / 8倍</small>'
 }
 const market=g.market
 const rounds=Array.from({length:3},(_,i)=>{
  const r=market.rounds[i]
  return '<span class="'+(r?r.hit?'marketHit':'marketMiss':'')+'"><b>第 '+(i+1)+' 轮</b><small>'+
   (r?'猜 '+(r.points?.join('、')??r.guess)+'<br>开 '+r.rolled+(r.hit?' ✓':' ×'):i===market.rounds.length?'待开盘':'待开始')+'</small></span>'
 }).join('')
 const summary='<p>投入 '+coins(market.stake)+' 金币 · 命中 '+(market.hits||0)+' / 3</p><div class="marketRounds">'+rounds+'</div>'
 if(market.payout!==undefined){
  const profit=market.payout-market.stake
  const notice=g.marketNotice?.seq===g.seq?g.marketNotice:null
  return summary+'<p class="'+(profit>=0?'marketHit':'marketMiss')+'">返还 '+coins(market.payout)+' · 盈亏 '+(profit>0?'+':'')+coins(profit)+'</p>'+
   (notice?'<div class="marketAnnouncement '+(notice.loss?'marketMiss':'marketHit')+'"><b></b><span></span></div>':'')
 }
 const remaining=3-market.rounds.length,hits=market.hits||0
 const returns=[0,0.5,3,8]
 const range='<small>最终可能返还 '+coins(Math.round(market.stake*returns[hits]))+' ～ '+coins(market.stake*returns[hits+remaining])+'</small>'
 const points=Array.from({length:6},(_,i)=>btn('marketPick',String(i+1),'','data-point="'+(i+1)+'"')).join('')
 return summary+range+(mine?'<p>第 '+(market.rounds.length+1)+' 轮 · 请选择两个不同点数</p><div class="marketPoints" aria-label="猜点数">'+points+'</div>'+btn('marketGuess','确认猜点','primary','disabled'):'<p>等待 '+player.name+' 猜点</p>')
}
function stage(level){
 return ['待售','空地','已盖房','升级 1/3','升级 2/3','满级 3/3'][level]
}
function detail(i){
 let t=tiles[i],a=g?.plots[i],p=g?.players.find(p=>p.id===a?.owner)
 const head=(p?.jailed?'<p class="facts">业主服刑中 · 剩余 '+p.jailed+' 轮 · 停留免租</p>':'')+'<div style="width:88px;margin:12px auto">'+art(t,i)+'</div>'
 if(!t.price)return show(t.name,head+'<p>'+{
 go:'掷骰经过或停在起点，获得 '+(g?.passBonus??2000).toLocaleString()+' 金币。每圈只领一次，机场传送不领取。',luck:'抽一张机会卡，自动结算随机奖惩。',fate:'抽一张命运卡，自动结算生活事件。',jail:'正常抵达只算探访，可以照常行动。',arrest:'直接前往监狱，不领取起点奖励，随机停 1–5 轮，刑满自动出狱。',parking:'免费休息，现金和资产不变。',income:'固定缴纳 '+t.tax+' 金币。',property:'固定缴纳 '+t.tax+' 金币。',market:'抵达后可投入500金币以上的现金。共三轮，每轮选两个不同点数，掷中任意一个就算命中。命中0、1、2、3次分别返还0、50%、3倍、8倍。'
 }[t.type]+'</p>')
 if(t.type!=='land'){
 return show(t.name,head+'<p>'+t.region+' · 售价 '+t.price+' 金币<br>'+(a?'业主 '+p?.name+' · 当前租金 '+a.rent:'待售')+'</p><p>每次固定收租 '+t.rents[0]+' 金币。不可盖房或升级。</p>'+(t.type==='airport'?'<h3>机场起飞</h3><p>'+airportRules+'</p>':'<h3>水电费</h3><p>'+utilityRules+'</p>'))
 }
 const info=t.iso?'<p class="facts">'+t.continent+' · '+(t.iso==='ZA'?'行政首都':t.iso==='CH'?'联邦城':'首都')+' '+t.capital+' · '+t.currency+'</p>':''
 const status=a?'业主 '+(p?.name||'已离场')+' · '+stage(a.level)+' · 租金 '+a.rent:'待售 · 地价 '+t.price
 const pair=t.bonus===50?'中国和俄罗斯':'美国和日本'
 const bonus=t.partner==null?'':'<p class="facts">'+(a&&a.owner===g.plots[t.partner]?.owner?'已生效 · ':'同时持有')+pair+'租金各提高 '+t.bonus+'%</p>'
 const deal=p?.jailed?null:g?.discounts?.find(d=>d.i===i)
 const benefit=deal?.price?'美国地主七折 · 你的买地价 '+deal.price:deal?.rent?'美国地主半价 · 你应付租金 '+deal.rent:t.discountOwner!=null?'美国地主购买无人空地享七折，付租享半价。':t.name==='美国'?'持有美国后，买入无人持有的日本、韩国享七折，向对手付这两国的租金享半价。':''
 const payments=a?.payments??[deal?.price??t.price]
 const total=t.costs.reduce((sum,cost,n)=>sum+(payments[n]??cost),0)
 show(t.name,head+info+'<p>'+status+'</p>'+bonus+(benefit?'<p class="facts">'+benefit+'</p>':'')+priceTable(t,a?.level,payments)+'<p>'+(a?'已投入 '+a.invested+' 金币':'从买地到满级共 '+total+' 金币')+'<br>空地收地价的 30%，盖房后收 50%，此后每次升级涨租 30%。</p>')
}
function paint(){
 $('#routesLayer')?.replaceChildren()
 tiles.forEach((t,i)=>{
 let b=$('#t'+i),a=g?.plots[i],owner=g?.players.find(p=>p.id===a?.owner)
 b.classList.remove('routeA','routeB','routeC','destination')
 b.classList.toggle('owned',!!owner)
 b.classList.toggle('here',!!g&&g.phase!=='lobby'&&g.phase!=='over'&&g.players[g.turn]?.pos===i)
 if(t.price){b.style.setProperty('--owner',palette[owner?.slot]||'');b.querySelector('small').innerHTML=owner?(owner.jailed?'免租':t.type!=='land'?'租 '+a.rent:a.level===1?'空地':house+(a.level===2?'已盖房':(a.level-2)+'/3')):t.price}
 b.querySelector('span').innerHTML=!g||g.phase==='lobby'?'':g.players.filter(p=>!p.out&&p.pos===i).map(p=>'<i title="'+p.name+'" style="--player:'+palette[p.slot]+'" class="'+(g.players[g.turn]===p?'active':'')+'">'+avatar(p.slot)+'</i>').join('')
 })
 $('#center').classList.toggle('inPlay',!!g&&g.phase!=='lobby'&&g.phase!=='over')
 $('#message').innerHTML=g?.phase==='over'?'本局结束':''
}
function auth(){
 panel.innerHTML='<div class="faces">'+avatar(1)+avatar(0)+avatar(2)+'</div><h1>登录游戏厅</h1><p>'+(invite?'登录后加入房间 '+invite:'2–8 人在线同玩 · 支持电脑陪玩')+'</p><div class="tabs">'+btn('loginTab','登录',mode==='login'?'selected':'')+btn('registerTab','注册',mode==='register'?'selected':'')+'</div><form>'+AccountPanel.fields(mode==='register')+'<button class="primary">'+(mode==='login'?'登录游戏':'注册并登录')+'</button></form><small>好友约局 · 房间邀请 · 断线重连</small>'
 panel.querySelector('form').onsubmit=e=>{e.preventDefault();api(mode,Object.fromEntries(new FormData(e.target)))}
}
function person(p){
 return '<div class="person '+(p.money<0?'debt ':'')+(p.out?'out':g.phase!=='lobby'&&g.phase!=='over'&&g.players[g.turn]===p?'turn':'')+'" style="--player:'+palette[p.slot]+'">'+avatar(p.slot)+'<div><b>'+p.name+(p.id===user.id?' (我)':'')+'</b><small>'+(p.out?'已破产':(p.bot?'电脑':p.managed?'托管中':!p.online?'离线':p.id===g.host?'房主':'在线')+(g.phase==='lobby'?'':p.jailed?' · 服刑剩 '+p.jailed+' 轮':' · '+g.plots.filter(a=>a?.owner===p.id).length+' 处'))+'</small></div>'+(g.phase==='lobby'?(user.id===g.host&&p.id!==user.id?btn('remove','移出','text','data-id="'+p.id+'"'):''):'<strong> '+(g.phase==='over'?p.worth:p.money).toLocaleString()+'</strong>')+'</div>'
}
function roster(players){
 const rows=players.map(person).join('')
 return players.length>4?'<div class="roster">'+rows+'</div>':rows
}
function roundSetting(host){
 const label=g.roundLimit?g.roundLimit+' 轮':'不限轮数'
 const control=host?btn('editRounds',label+'　修改','cash'):'<strong>'+label+'</strong>'
 const hint=g.roundLimit?'最后一轮结束后按净资产排名':'最后一名未破产的玩家获胜'
 return row('<b>游戏轮数</b>'+control)+'<small>'+hint+'</small>'
}
function voteSummary(result){
 return '同意 '+result.yes+' · 不同意 '+result.no+' · 弃权 '+result.abstain
}
function showVote(vote){
 const controls=vote.choice
  ? '<div class="voted">'+(vote.choice==='yes'?'已投同意':'已投不同意')+'，等待计票</div>'
  : row(btn('castVote','不同意','reject','data-choice="no"')+btn('castVote','同意','accept','data-choice="yes"'))
 $('#message').innerHTML='<section class="voteBox"><b>是否结束本局？</b><div>同意 '+vote.yes+' · 不同意 '+vote.no+' · 待投 '+vote.abstain+'</div>'+
  '<small>剩余 <span id="voteSeconds">'+vote.seconds+'</span> 秒 · 超时弃权，平票继续</small>'+controls+'</section>'
}
function rankRow(rank,player,value,details){
 const winner=rank===1?' winner':''
 return '<li class="rankRow'+winner+'" title="'+details+'">'+
  '<span class="place">'+rank+'.</span>'+avatar(player.slot)+
  '<b class="rankName">'+player.name+'</b><strong>'+value+'</strong></li>'
}
function showStandings(host,leave){
 const reason=g.endReason==='vote'?'投票通过<br>'+voteSummary(g.voteResult):g.endReason==='rounds'?'达到轮数上限':'破产淘汰结束'
 const rows=g.results.map(p=>{
  const details=p.out?'已破产':'现金 '+p.money.toLocaleString()+' · 地产 '+(p.worth-p.money).toLocaleString()
  return rankRow(p.rank,p,p.worth.toLocaleString(),p.name+' · '+details)
 }).join('')
 panel.innerHTML='<h2>财富排行榜</h2><p>第 '+g.round+' 轮 · '+reason+'</p><small>净资产 = 现金 + 地产投入</small><ol class="rankList">'+rows+'</ol>'+
  (host?btn('reset','再来一局','primary'):'等待房主重开')+leave
}
function manageButton(){
 if(me.out||me.finished)return ''
 return btn('managed',me.managed?'取消托管':'托管',me.managed?'managed enabled':'managed','aria-pressed="'+!!me.managed+'"')
}
function render(){
 const message=$('#message')
 message.classList.remove('rollingTurn')
 if(message.parentElement!==$('#center'))$('#center').append(message)
 showHub();$('#exit').hidden=!user||!!g;panel.className=''
 $('#hallBack').hidden=!g||g.phase==='lobby'
 document.body.classList.toggle('hasPlayer',!!user)
 AccountPanel.setUser(user)
 $('#hallName').textContent=user?.name||''
 $('.hallAvatar').innerHTML=user?avatar(g?.players.find(p=>p.id===user.id)?.slot??0):''
 if(!user)return auth()
 if(!g){
 if(preferred==='farm'){
  panel.innerHTML='<h2>个人农场</h2><p>星露谷 · 四季种植与养殖。每个账号拥有自己的农场，进度自动保存。</p>'+btn('create','进入农场 ›','primary')+'<p>使用同一账号登录可继续经营。</p>'
  return
 }
 panel.innerHTML='<h2>快速组队</h2><p>已选择 '+games[preferred][0]+' · '+games[preferred][1]+'</p>'+(cardRoom?'<p><a href="/tabletop?game='+cardRoom.kind+'">返回牌桌 '+cardRoom.code+'</a></p>':'')+btn('create','＋ 创建房间','primary')+'<div class="hallJoin"><label for="code">加入好友的房间</label><input id="code" maxlength="6" inputmode="numeric" placeholder="请输入房间号" value="'+invite+'">'+btn('join','加入房间 ›','full')+'</div>'
 return
 }
 let host=g.host===user.id,people=roster(g.players),leave=btn('confirmLeave','离开房间','text')
 if(g.phase==='lobby'){
 panel.className='waiting'
 panel.innerHTML=row('<b>房间号</b><span class="code">'+g.code+'</span>')+'<label for="share">邀请链接</label><div class="shareLine"><textarea id="share" rows="2" readonly spellcheck="false"></textarea>'+btn('invite','复制')+'</div>'+row('<b>房间成员</b><small>'+g.players.length+' / '+g.capacity+'</small>')+people+(host&&g.players.length<g.capacity?btn('bot','＋ 添加电脑','full empty'):'')+(g.kind==='board'?row('<b>每人开局金额</b>'+(host?btn('editCash',g.startCash.toLocaleString()+'　修改','cash'):('<strong>'+g.startCash.toLocaleString()+' 金币</strong>')))+row('<b>过起点奖励</b>'+(host?btn('editBonus',g.passBonus.toLocaleString()+'　修改','cash'):'<strong>'+g.passBonus.toLocaleString()+' 金币</strong>'))+roundSetting(host):'')+(host?btn('start','开始游戏','primary'):'<p>等待房主开始游戏</p>')+leave
 const blocked=g.players.filter(p=>g.busySeats?.includes(p.id))
 if(blocked.length){
  const notice=document.createElement('div')
  notice.className='seatWarning'
  notice.textContent=blocked.map(p=>p.name).join('、')+' 正在其他牌桌对局，请本人确认换桌。'
  if(g.previous){
   notice.innerHTML+='<div class="row"><a href="/tabletop?game='+g.previous.kind+'">返回原桌</a>'+btn('switchTable','换到本房间')+'</div>'
  }
  const start=panel.querySelector('[data-op=start]')
  if(start)start.disabled=true
  panel.querySelector('.shareLine').after(notice)
 }
 const link=$('#share')
 link.value=location.origin+'/?room='+g.code
 link.onclick=()=>link.select()
 return
 }
 paint()
 panel.className='game'
 if(g.phase==='over'){
 return showStandings(host,leave)

 }
 const cur=g.players[g.turn],mine=me===cur&&!me.managed,rolling=g.phase==='roll',buying=g.phase==='buy'
 const who=cur.managed?cur.name+' · 托管中':mine?'你的回合':cur.name+' 的回合'
 const faces=rolling?(mapId==='global'?[3,5]:[5]):g.dice
 const dice='<span class="diceFaces">'+faces.map(die).join('')+'</span>'
 const face=rolling&&mine?btn('roll',dice+'<span>掷骰子</span>','rollDie'):'<div class="resultDie">'+dice+'<span>'+(rolling?'等待中':(faces.length>1?'合计 ':'')+diceTotal(faces)+' 点')+'</span></div>'
 const progress=$('#progress')
 if(progress)progress.textContent=tiles[cur.pos].name
 const heading=rolling?who:tiles[cur.pos].name+(cur.jailed?' · 停 '+cur.jailed+' 轮':'')
 let text=rolling?(mine?(mapId==='global'?'点击掷双骰':'点击骰子出发'):'等待对方掷骰'):buying?offerInfo(cur):g.history[0]
 let action=''
 const stock=g.phase==='marketOffer'||g.phase==='marketGuess'||(g.phase==='end'&&g.market)
 const newMarketRound=g.phase==='marketGuess'&&mine?g.code+':'+g.seq+':'+g.market.rounds.length:null
 if(newMarketRound!==marketRoundKey){
  marketRoundKey=newMarketRound
  marketPicks.clear()
 }
 if(stock){
  text=marketView(cur,mine)
  if(g.phase==='end'&&mine)action=btn('end','结束回合','endTurn')
 }else if(g.phase==='event'){
  text='<div class="eventPending"><span class="eventSpinner" aria-hidden="true"></span>正在根据当前地产、房屋及经营情况生成'+(g.pendingEvent?.category||'事件')+'，请稍等</div>'
 }else if(g.phase==='fork'){
  text='还剩 '+g.stepsLeft+' 步 · '+(mine?'选择路线':'等待 '+cur.name+' 选路')
  action=branchOptions(cur,mine)
 }else if(g.phase==='flight'){
  const f=g.flight
  const due=f.fee?'付'+(f.recipient||'银行')+' '+f.fee:'免费起飞'
  const note=f.canFly?(f.crossesStart?'飞越起点不领奖':'之后走过起点可领奖'):'现金不足'
  text='<div class="flightInfo">飞往'+tiles[f.to].name+'<br>'+due+'<br>'+note+(f.buyPrice?'<br>落地可购入 '+f.buyPrice:'')+'</div>'
  if(mine)action=row(btn('pass','不飞')+btn('fly','确认起飞','primary',f.canFly?'':'disabled'))
  else text+='<div>等待对方决定</div>'
 }else if(buying){
  const label=(g.plots[cur.pos]?g.offer.label:'购买'+tiles[cur.pos].name)+' '+g.offer.cost
  if(mine)action=row(btn('pass',g.arrival?'不购买':'放弃')+btn('buy',label,'primary'))
  else text+='<div>等待对方决定</div>'
 }else if(g.phase==='end'&&g.lastEvent?.seq===g.seq&&g.lastEvent.slot===cur.slot){
  const e=g.lastEvent,positive=e.amount>0
  text='<div class="monopolyEvent"><div class="eventSource">'+e.source+' · '+e.category+'</div><b>'+e.title+'</b><strong class="'+(positive?'eventGain':'eventLoss')+'">'+(positive?'+':'−')+Math.abs(e.amount).toLocaleString()+' 金币</strong><p>'+e.description+'</p><small>'+e.rule+'</small></div>'
  if(mine)action=btn('end',cur.insolvent?'破产清算':'结束回合','endTurn')
 }else if(!rolling&&mine)action=btn('end',cur.insolvent?'破产清算':'结束回合','endTurn')
 if(g.phase==='end'&&cur.insolvent)text+='<div class="bankrupt">欠款 '+Math.abs(cur.money).toLocaleString()+' · 破产清算</div>'
 $('#message').innerHTML=stock?'<b>'+heading+'</b>'+text+action:'<div class="turnBody">'+face+'<div class="turnText"><b>'+heading+'</b><div>'+text+'</div></div></div>'+action
 $('#message').classList.toggle('stockMessage',!!stock)
 const announcement=$('.marketAnnouncement')
 if(announcement){
  announcement.querySelector('b').textContent=g.marketNotice.headline
  announcement.querySelector('span').textContent=g.marketNotice.message
 }
 $('#message').classList.toggle('rollingTurn',rolling&&!g.vote)
 if(g.vote)showVote(g.vote)

 panel.innerHTML=row('<b>'+maps[mapId].name+' · 第 '+g.round+(g.roundLimit?' / '+g.roundLimit:'')+' 轮</b><small>房间 '+g.code+'</small>')+people+'<h3>'+(g.vote?'回合暂停':who)+' · <span id="seconds">'+g.remaining+'</span>s</h3>'+'<div class="ledger">'+row('现金<strong>'+me.money.toLocaleString()+'</strong>')+row('地产投入<strong>'+(me.worth-me.money).toLocaleString()+'</strong>')+(me.out?'':row('负债上限<strong>'+me.debtLimit.toLocaleString()+'</strong>'))+utilityPreview()+row('<b>净资产</b><strong>'+me.worth.toLocaleString()+'</strong>')+(me.money<0&&!me.out?'<div class="debtNote">'+(me.insolvent?'已触发破产清算':'剩余负债额度 '+(me.debtLimit+me.money).toLocaleString())+'</div>':'')+'</div>'+'<div class="recent">'+g.history.slice(0,3).map(s=>'<div class="log">'+s+'</div>').join('')+'</div>'+row((mapId==='global'?btn('atlas','国家图鉴','text'):'')+btn('stockStats','股市记录','text')+btn('logs','对局记录','text')+leave)
 panel.insertAdjacentHTML('afterbegin',manageButton())
 if(mapId==='global'){
  panel.insertAdjacentHTML('afterbegin',row(btn('zoom',$('#islandSurface').classList.contains('zoomed')?'缩小地图':'放大地图','mapZoom')+btn('labels',$('#islandSurface').classList.contains('scenic')?'显示地名':'隐藏地名','mapZoom')))
 }
 if(stock)panel.prepend($('#message'))
 if(newMarketRound)updateMarketPicks()
 const marketForm=$('#marketForm')
 if(marketForm)marketForm.onsubmit=e=>{
  e.preventDefault()
  api('marketInvest',{amount:marketForm.elements.amount.valueAsNumber,code:g.code,rev:g.rev})
 }
 if(host&&!g.vote&&g.phase!=='event'&&!['marketOffer','marketGuess'].includes(g.phase))panel.insertAdjacentHTML('beforeend',btn('startVote','结束游戏','finishVote full'))
}
let throwView=null
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms))
const reducedMotion=()=>matchMedia('(prefers-reduced-motion: reduce)').matches

// A short, damped two-tone impact. Use the existing sound switch and audio context.
function clack(hz,volume){
 if(!sound||!audio||audio.state!=='running')return
 const now=audio.currentTime
 for(const ratio of [1,2.72]){
  const osc=audio.createOscillator(),gain=audio.createGain()
  osc.type='triangle'
  osc.frequency.setValueAtTime(hz*ratio,now)
  osc.frequency.exponentialRampToValueAtTime(hz*ratio*.64,now+.04)
  gain.gain.setValueAtTime(volume/ratio,now)
  gain.gain.exponentialRampToValueAtTime(.0001,now+.06)
  osc.connect(gain);gain.connect(audio.destination)
  osc.start(now);osc.stop(now+.065)
 }
}
function startThrow(count,local){
 const tray=document.createElement('div')
 tray.className='throwTray'
 tray.innerHTML='<div class="throwStage" aria-hidden="true">'+Array.from({length:count},(_,i)=>cubeArt(i)).join('')+'</div><b role="status"></b>'
 const center=$('#center')
 center.classList.add('throwActive')
 center.append(tray)
 const cubes=[...tray.querySelectorAll('.cube')]
 const start=performance.now(),reduced=reducedMotion()
 if(!reduced)cubes.forEach((cube,i)=>{
  const side=i===0?-1:1
  cube.closest('.dieSpace').animate([
   {transform:'translateX('+side*65+'%) scale(.76)'},
   {transform:'translateX('+side*18+'%) scale(1.06)',offset:.44},
   {transform:'translateX(0) scale(1)'}
  ],{duration:local?680:425,easing:'ease-out'})
 })
 const duration=reduced?100:local?740:450
 const label=tray.querySelector('b')
 let raf,settling=false,landed=false
 const spin=(cube,i,t)=>{
  const dir=i?1:-1
  const x=360*t,y=dir*270*t,z=dir*90*t
  cube.style.transform='rotateZ('+z+'deg) rotateX('+x+'deg) rotateY('+y+'deg)'
 }
 function windup(now){
  const elapsed=Math.max(0,now-start)
  if(!reduced)cubes.forEach((cube,i)=>spin(cube,i,elapsed/410))
  if(elapsed>1400&&!label.textContent)label.textContent='等待点数…'
  if(!settling)raf=requestAnimationFrame(windup)
 }
 if(local)audio?.resume().catch(()=>{})
 clack(890,.13)
 raf=requestAnimationFrame(windup)
 return {
  async finish(result){
   // The server supplies the final orientation. Never derive a game result from the motion.
   const elapsed=performance.now()-start
   const wait=Math.max(0,duration*.34-elapsed)
   if(wait)await delay(wait)
   settling=true
   cancelAnimationFrame(raf)
   const ms=Math.max(reduced?40:250,duration-(performance.now()-start))
   if(!reduced){
    const t=(performance.now()-start)/410
    const turns=[[0,0],[-90,0],[0,-90],[0,90],[90,0],[0,180]]
    cubes.forEach((cube,i)=>{
     const dir=i?1:-1,[rx,ry]=turns[result[i]-1]
     const x0=360*t,y0=dir*270*t,z0=dir*90*t
     const x=rx+360*Math.ceil((x0+150-rx)/360)
     const y=ry+dir*360*Math.ceil((dir*(y0-ry)+85)/360)
     const z=360*Math.round(z0/360)
     const at=(x,y,z)=>'rotateZ('+z+'deg) rotateX('+x+'deg) rotateY('+y+'deg)'
     cube.animate([
      {transform:at(x0,y0,z0)},
      {transform:at(x-52,y-dir*32,z-dir*14),offset:.54},
      {transform:at(x+10,y+dir*9,z+dir*4),offset:.8},
      {transform:at(x,y,z)}
     ],{duration:ms,fill:'forwards'})
     cube.parentElement.animate([
      {transform:'translateY(-35%)'},
      {transform:'translateY(6%)',offset:.54},
      {transform:'translateY(-10%)',offset:.74},
      {transform:'translateY(0)'}
     ],{duration:ms,easing:'linear'})
    })
    await delay(ms*.54)
    clack(535,.24)
    await delay(ms*.46)
   }else{
    await delay(ms)
    tray.querySelector('.throwStage').innerHTML=result.map(die).join('')
   }
   landed=true
   clack(710,.12)
   tray.classList.add('landed')
   label.textContent=(result.length===2?result.join(' + ')+' = ':'')+diceTotal(result)+' 点'
   await delay(reduced?130:local?270:155)
  },
  close(){
   cancelAnimationFrame(raf)
   tray.remove()
   center.classList.remove('throwActive')
   if(!landed&&$('.rollDie'))$('.rollDie').disabled=false
  }
 }
}
async function rollOnce(button){
 if(throwView||g?.phase!=='roll'||g.players[g.turn]!==me)return
 button.disabled=true
 const view=throwView=startThrow(maps[mapId].diceCount,true)
 const request={code:g.code,rev:g.rev}
 try{
  while(busy&&throwView===view)await delay(30)
  if(throwView===view&&g?.code===request.code&&g.rev===request.rev)await api('roll',request)
 }finally{
  if(throwView===view){view.close();throwView=null}
 }
}
document.addEventListener('click',async e=>{
 let b=e.target.closest('[data-op]');if(!b)return
 let {op,id}=b.dataset
 if(op==='managed')return api('managed',{enabled:!me.managed,code:g.code,rev:g.rev})
 if(op==='roll')return rollOnce(b)
 if(op==='marketMax'){$('#marketForm').elements.amount.value=b.dataset.max;return}
 if(op==='marketPick'){
  const point=Number(b.dataset.point)
  if(!marketPicks.delete(point)&&marketPicks.size<2)marketPicks.add(point)
  updateMarketPicks()
  return
 }
 if(op==='marketGuess'&&marketPicks.size===2)return api(op,{points:[...marketPicks],code:g.code,rev:g.rev})
 if(op==='stockStats'){
  const players=g.players.filter(p=>p.marketStats).sort((a,b)=>(b.marketStats.returned-b.marketStats.invested)-(a.marketStats.returned-a.marketStats.invested))
  return show('本局股市记录',players.map(p=>{
   const s=p.marketStats
   return '<div class="log"><b>'+p.name+' · 净盈亏 '+(s.returned-s.invested).toLocaleString()+'</b><br>投入 '+s.invested.toLocaleString()+' · 返还 '+s.returned.toLocaleString()+' · 最大单次盈利 '+s.maxProfit.toLocaleString()+'<br>八倍 '+s.jackpots+' 次 · 亏光本金 '+s.losses+' 次</div>'
  }).join('')||'<p>本局暂无投资记录。</p>')
 }
 if(op==='startVote')return api(op,{code:g.code,rev:g.rev})
 if(op==='castVote'&&g?.vote)return api(op,{poll:g.vote.id,choice:b.dataset.choice})
 if(op==='atlas'){
  show('全球款 · 国家图鉴','<input id="countryFilter" type="search" placeholder="查国家、首都、洲或货币代码"><div id="countries"></div>')
  const search=$('#countryFilter')
  function filter(){
   const key=search.value.trim().toLowerCase()
   $('#countries').innerHTML=tiles.map((t,i)=>{
    if(!t.iso||![t.name,t.capital,t.currency,t.iso,t.continent].join(' ').toLowerCase().includes(key))return ''
    const asset=g?.plots[i]
    return btn('country',art(t,i)+'<span>'+t.name+'<small>'+t.continent+' · '+t.capital+' · '+t.currency+'</small></span><b>'+(asset?'租 '+asset.rent:t.price)+'</b>','atlasEntry','data-id="'+i+'"')
   }).join('')||'<p>没有匹配的国家</p>'
  }
  search.oninput=filter;filter();return
 }
 if(op==='country'){
  detail(+id)
  $('#content').insertAdjacentHTML('beforeend',btn('atlas','返回国家图鉴','full'))
  return
 }
 if(op==='switchTable'&&g?.previous){
  if(confirm('退出原牌桌 '+g.previous.code+' 并留在当前房间？退出后释放你的座位，原桌最后一名真人退出时解散。')){
   return api(op,{previous:g.previous.code,code:g.code})
  }
  return
 }
 if(op==='chooseGame'){
  if(g&&b.dataset.kind==='farm')return
  if(g)return api('kind',{kind:b.dataset.kind})
  preferred=b.dataset.kind
  showHub()
  if(user)render()
  return
 }
 if(op==='create'){
  if(preferred==='farm'){location.href='/farm';return}
  return api('create',{kind:preferred})
 }
 if(op==='labels'){
  const hidden=$('#islandSurface').classList.toggle('scenic')
  b.textContent=hidden?'显示地名':'隐藏地名'
  return
 }
 if(op==='zoom'){
  const big=$('#islandSurface').classList.toggle('zoomed')
  b.textContent=big?'缩小地图':'放大地图'
  const board=$('#board'),target=$('#t'+g.players[g.turn].pos)
  board.scrollTo(target.offsetLeft-board.clientWidth/2,target.offsetTop-board.clientHeight/2)
  return
 }
 if(op==='branch')return api('branch',{to:Number(b.dataset.to),rev:g.rev})
 if(op==='map')return api('map',{map:b.dataset.map})
 if(op.endsWith('Tab')){mode=op.slice(0,-3);let account=panel.querySelector('[name=account]').value;auth();panel.querySelector('[name=account]').value=account;return}
 if(op==='editRounds'){
  show('游戏轮数','<form id="roundForm"><label>自定义轮数<input id="roundInput" type="number" min="0" step="1" inputmode="numeric" required value="'+g.roundLimit+'"></label>'+
   '<div class="roundChoices">'+[0,15,30,50].map(n=>'<button type="button" data-rounds="'+n+'">'+(n?n+' 轮':'无限')+'</button>').join('')+
   '</div><p>每人依次行动一次算一轮。最后一轮结束后按净资产排名，填 0 可不限轮数。</p><button class="primary">保存轮数</button></form>')
  const input=$('#roundInput')
  input.select()
  for(const choice of document.querySelectorAll('[data-rounds]'))choice.onclick=()=>{input.value=choice.dataset.rounds}
  $('#roundForm').onsubmit=e=>{
   e.preventDefault()
   modal.close()
   api('roundLimit',{amount:input.valueAsNumber})
  }
  return
 }
 if(op==='editCash'||op==='editBonus'){
 const bonus=op==='editBonus'
 show(bonus?'过起点奖励':'每人开局金额','<form id="cashForm"><label>金币<input id="amount" type="number" inputmode="numeric" min="'+(bonus?0:1)+'" max="9999999" step="1" required value="'+(bonus?g.passBonus:g.startCash)+'"></label><p>'+(bonus?'掷骰经过或停在起点领取一次，飞行不领。设为 0 可关闭奖励。':'真人玩家和电脑使用相同金额。')+'开局后锁定。</p><button class="primary">保存金额</button></form>')
 $('#amount').select()
 $('#cashForm').onsubmit=e=>{e.preventDefault();const amount=$('#amount').valueAsNumber;modal.close();api(bonus?'bonus':'cash',{amount})}
 return
 }
 if(op==='logs')return show('对局记录',g.history.map(t=>'<div class="log">'+t+'</div>').join(''))
 if(op==='confirmLeave')return show('离开房间？','<p>进行中的席位将由电脑接管。最后一名真人离开后，房间解散。</p>'+btn('leave','确认离开','full'))
 if(op==='invite'){
 const field=$('#share')
 let copied=false
 if(navigator.clipboard?.writeText){
  try{await navigator.clipboard.writeText(field.value);copied=true}catch{}
 }
 if(!copied){
  field.focus();field.select();field.setSelectionRange(0,field.value.length)
  try{copied=document.execCommand('copy')}catch{}
 }
 if(copied){
  b.focus();b.textContent='已复制'
  setTimeout(()=>b.textContent='复制',2000)
  toast('邀请链接已复制')
 }else toast('链接已选中，请按 Ctrl+C 或长按复制')
 return
 }
 modal.close()
 api(op,{id:+id,...(op==='join'?{code:$('#code').value}:{})})
})
$('#exit').onclick=()=>api('logout')
async function api(op='state',extra={}){
 if(busy){if(op!=='state')setTimeout(()=>api(op,extra),120);return}
 busy=true
 try{
 let r=await fetch('/api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op,init:!loaded,code:g?.code,rev:g?.rev,...extra}),signal:AbortSignal.timeout(6000)})
 let data=await r.json()
 $('#online').textContent='已连接';$('#online').className=''
 if(data.error)return toast(data.error)
 if(op==='logout')mode='login'
 if(!loaded){maps=data.maps;loaded=true}
 cardRoom=data.cardRoom
 if(cardRoom&&g&&g.code===cardRoom.code){
  location.assign('/tabletop?game='+cardRoom.kind)
  return
 }
 const incoming=data.game
 if(incoming?.kind==='fishing'){location.replace('/fishing');return}
 const moved=incoming&&g&&incoming.code===g.code&&incoming.seq>g.seq&&incoming.dice.length&&incoming.phase!=='over'
 const guessed=incoming?.market&&g?.code===incoming.code&&g?.seq===incoming.seq&&incoming.market.rounds.length>(g.market?.rounds.length||0)
 if((moved||guessed)&&!document.hidden){
  const dice=guessed?[incoming.market.rounds.at(-1).rolled]:incoming.dice
  const view=throwView||startThrow(dice.length,false)
  throwView=view
  const began=performance.now()
  try{await view.finish(dice)}
  finally{view.close();throwView=null}
  incoming.remaining=Math.max(0,incoming.remaining-Math.round((performance.now()-began)/1000))
 }
 const selected=data.game?.map||'classic'
 if(selected!==mapId){mapId=selected;tiles=maps[mapId].tiles;board()}
 let prev=g;user=data.user;g=data.game;me=g?.players.find(p=>p.id===user.id)
 AccountPanel.setUser(user)
 if(invite&&user&&!g&&['register','login','state'].includes(op)){let code=invite;invite='';history.replaceState(null,'','/');setTimeout(()=>api('join',{code}),10)}
 if(g&&invite){invite='';history.replaceState(null,'','/')}
 let key=[mapId,g?.busySeats?.join(","),g?.previous?.code,cardRoom?.code,user?.id,user?.name,g?.code,g?.rev,g?.players.map(p=>p.online+'/'+!!p.managed)].join(':')
 if(key!==last){
 if(prev&&prev.rev!==g?.rev){modal.close();if(!moved)tone(470)}
 last=key;render()
 const notice=g?.marketNotice
 if(notice&&prev?.code===g.code&&prev.marketNotice?.seq!==notice.seq){
  toast(notice.headline+'！'+notice.message,notice.loss?'marketLossToast':'marketWinToast')
 }
 if(prev?.vote&&g?.voteResult?.id===prev.vote.id&&g.phase!=='over')toast(voteSummary(g.voteResult)+'，继续游戏')
 const continued=prev?.phase==='fork'&&prev.code===g?.code&&prev.seq===g.seq&&g.trail?.length>prev.trail.length
 if((moved||continued)&&!reducedMotion())animateMove(prev)
 if($('#islandSurface.zoomed')&&(moved||continued)){
  const board=$('#board'),target=$('#t'+g.players[g.turn].pos)
  board.scrollTo({left:target.offsetLeft-board.clientWidth/2,top:target.offsetTop-board.clientHeight/2,behavior:'smooth'})
 }

 }else if($('#seconds'))$('#seconds').textContent=g.remaining
 if(g?.vote&&$('#voteSeconds'))$('#voteSeconds').textContent=g.vote.seconds
 }catch(e){console.error(e);$('#online').textContent='正在重连';$('#online').className='off';if(op!=='state')toast('网络异常，正在尝试恢复连接')}
 finally{busy=false}
}
api();setInterval(()=>api(),900)

function animateMove(prev){
 const cur=g.players[g.turn],from=prev.players.find(p=>p.slot===cur.slot)?.pos
 if(from===undefined)return
 const pathTaken=g.trail?.slice(prev.seq===g.seq?prev.trail?.length:0)
 const steps=pathTaken?.length??diceTotal(g.dice)
 const token=$('.tokens .active')
 if(!token||!steps)return
 const origin=token.getBoundingClientRect()
 const path=[]
 for(let n=0;n<=steps;n++){
 const cell=$('#t'+(n===steps?cur.pos:(pathTaken?.[n-1]??(from+n)%tiles.length))).getBoundingClientRect()
 let x=cell.x+cell.width/2-origin.x-origin.width/2,y=cell.y+cell.height/2-origin.y-origin.height/2
 if(n===steps)x=y=0
 path.push({transform:'translate('+x+'px,'+y+'px)'})
 }
 token.style.position='relative';token.style.zIndex=3
 token.animate(path,{duration:Math.min(1200,steps*155),easing:'ease-in-out'})

}
function offerInfo(cur){
 const a=g.plots[cur.pos]
 const partner=tiles[cur.pos].partner
 const bonus=partner!=null&&g.plots[partner]?.owner===cur.id?'<br>'+(tiles[cur.pos].bonus===50?'中俄':'美日')+'租金 +'+tiles[cur.pos].bonus+'%':''
 const priceLabel=g.offer.cost<tiles[cur.pos].price?'美国地主七折 ':'售价 '
 if(g.arrival)return '<div class="offer">飞抵 · 双倍购入 '+g.offer.cost+'<br>买入后租金 '+g.offer.after+'</div>'
 return '<div class="offer">'+(a?stage(a.level)+' → '+stage(a.level+1)+'<br>租金 '+a.rent+' → ' :priceLabel+g.offer.cost+'<br>买入后租金 ')+g.offer.after+bonus+'</div>'
}
