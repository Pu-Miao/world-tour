const games={
 board:['环球大富翁','2–8 人','环球地产 · 掷骰经营','🎲'],
 mahjong:['四人麻将','4 人','吃碰杠胡 · 番数结算','🀄'],
 landlord:['三人斗地主','3 人','叫分争地主 · 倍数结算','🃏'],
 explore:['寻迹撤离','1–8 人','文字探索 · 搜集与撤离','🧭'],
 fishing:['闲钓时光','1–8 人','湖畔垂钓 · 鱼获收藏','']
}
let routes,cardRoom
let preferred='board'
function showHub(){
 const front=!g||g.phase==='lobby'
 document.body.classList.toggle('hall',front||g.kind==='explore')
 document.body.classList.toggle('exploring',!!g&&g.kind==='explore'&&!front)
 const area=$('#hub')
 if(!front){
  area.innerHTML=''
  return
 }
 const host=g?.host===user?.id
 const kind=g?.kind||preferred
 const choices=Object.entries(games).map(([id,[name,size,desc,icon]])=>
  btn('chooseGame','<span>'+icon+'</span><b>'+name+'</b><small>'+size+' · '+desc+'</small>','gameChoice '+id,
   'data-kind="'+id+'" aria-pressed="'+(id===kind)+'" '+(g&&!host?'disabled':''))).join('')
 area.innerHTML='<h2>'+(g?(host?'选择游戏':'房主选择的游戏'):'今天玩什么？')+'</h2><div class="choiceGrid">'+choices+'</div>'
 if(!g){
  if(kind==='fishing'&&user)area.innerHTML+='<a class="campLink" href="/fishing">个人营地 · 仓库、工坊和商店 →</a>'
  return
 }
 const lock=host?'':'disabled'
 if(kind==='explore'){
  area.innerHTML+='<h3>选择地图</h3><div class="routes">'+Object.entries(routes).map(([id,r])=>
   btn('route',r.name,'','data-route="'+id+'" aria-pressed="'+(id===g.route)+'" '+lock)).join('')+'</div><p>'+routes[g.route].intro+'</p><small>12 点行动力 · 5 格背包 · 撤离后按物资价值排名</small>'
 }else if(kind==='board'){
  area.innerHTML+='<h3>选择地图</h3><div class="mapChoice">'+Object.entries(maps).map(([id,m])=>btn('map',m.name+'<small>2–'+m.capacity+' 人 · '+(m.diceCount===2?'双骰':'单骰')+'</small>',id===mapId?'chosen':'','data-map="'+id+'" '+lock)).join('')+'</div>'
  if(mapId==='global')area.innerHTML+='<img class="islandPreview" src="/islands.png" alt="全球款四区分支地图"><p>从海港出发，在金色岔路口选择方向。剩余点数继续前进。</p>'
 }else area.innerHTML+='<p>'+games[kind][0]+' · 坐满 '+g.capacity+' 人即可开局，可用电脑补位。</p>'
}
function exploreView(host,leave){
 const area=$('#hub'),r=routes[g.route]
 const score=p=>p.bag.reduce((sum,item)=>sum+item.value,0)
 if(g.phase==='over'){
  const rows=g.results.map((p,i)=>rankRow(i+1,p,p.escaped?p.score.toLocaleString():'未撤离',p.name)).join('')
  area.innerHTML='<h2>'+r.name+' · 撤离结算</h2><ol class="rankList">'+rows+'</ol>'
  panel.innerHTML='<h2>行动结束</h2>'+(host?btn('reset','返回房间','primary'):'等待房主返回房间')+leave
  return
 }
 const p=g.players[g.turn],mine=p.id===user.id&&!p.managed,loc=p.place
 const moves=r.links[loc].map(to=>btn('walk','前往 '+r.sites[to]+'<small>'+(to===5?'撤离点':'余 '+g.stock[to]+' 次 · 风险 '+r.risk[to]+'%')+'</small>','','data-to="'+to+'"')).join('')
 const search=g.stock[loc]?btn('search','搜索物资<small>余 '+g.stock[loc]+' 次 · 风险 '+r.risk[loc]+'%</small>','primary'):''
 const escape=loc===5?btn('escape','确认撤离','primary'):''
 area.innerHTML=row('<b>'+r.name+'　·　第 '+g.round+' 轮</b><span id="seconds">'+g.remaining+'</span>')+
  '<h2>'+r.sites[loc]+'</h2><p>'+r.story[loc]+'</p><div class="brief">'+
  (mine?'轮到你了':p.name+' 正在行动')+' · 剩余 '+p.energy+' 点行动力</div>'+
  (mine?'<div class="moves">'+escape+search+moves+'</div>':'')+
  '<details><summary>查看路线</summary>'+r.sites.map((site,i)=>'<p>'+site+' → '+r.links[i].map(j=>r.sites[j]).join('、')+'</p>').join('')+'</details><p>移动和搜索各消耗 1 点。到达'+r.sites[5]+'后需留至少 1 点确认撤离。行动力耗尽将失去背包。</p>'+
  '<div class="recent">'+g.history.slice(0,5).map(t=>'<div class="log">'+t+'</div>').join('')+'</div>'
 panel.innerHTML=manageButton()+'<h3>我的背包 · '+me.bag.length+'/5</h3><p>'+ (me.bag.map(item=>item.name+' '+item.value).join('、')||'暂无物资')+'</p><b>价值 '+score(me)+'</b><hr>'+
  g.players.map(q=>row('<b>'+q.name+(q.managed?' · 托管':'')+'</b><small>'+(q.finished?q.escaped?'已撤离':'未撤离':r.sites[q.place]+' · '+q.energy+' 点')+'</small>')).join('')+leave
}
