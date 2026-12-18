const games={
 board:['环球大富翁','2–8 人','环球地产 · 掷骰经营','🎲'],
 mahjong:['四人麻将','4 人','吃碰杠胡 · 番数结算','🀄'],
 landlord:['三人斗地主','3 人','叫分争地主 · 倍数结算','🃏'],
 gomoku:['五子棋','2 人','黑白对弈 · 五子连珠',''],
 fishing:['闲钓时光','1–8 人','湖畔垂钓 · 鱼获收藏',''],
 farm:['星露谷','单人','像素农场 · 四季经营','']
}
let cardRoom
let preferred='board'
function showHub(){
 const front=!g||g.phase==='lobby'
 document.body.classList.toggle('hall',front)
 document.body.classList.toggle('roomLobby',!!g&&front)
 const area=$('#hub')
 if(!front){
  area.innerHTML=''
  return
 }
 const host=g?.host===user?.id
 const kind=g?.kind||preferred
 const choices=Object.entries(games).filter(([id])=>!g||id!=='farm').map(([id,[name,size,desc]])=>
  btn('chooseGame','<div class="gameCoverCopy"><b>'+name+'</b><small>'+size+'<span> · '+desc+'</span></small></div><span class="gameCoverAction">'+(id===kind?'已选择':'选择游戏')+' ›</span>','gameChoice '+id,
   'data-kind="'+id+'" aria-pressed="'+(id===kind)+'" '+(g&&(!host||id==='farm')?'disabled':''))).join('')
 area.innerHTML='<h2>'+(g?(host?'选择游戏':'房主选择的游戏'):'游戏大厅')+'</h2><div class="choiceGrid">'+choices+'</div>'
 if(!g){
  if(kind==='gomoku')area.innerHTML+='<a class="campLink" href="/tabletop?game=gomoku&local=1">直接开始电脑练习 →</a>'
  if(kind==='fishing'&&user)area.innerHTML+='<a class="campLink" href="/fishing">个人营地 · 仓库、工坊和商店 →</a>'
  if(kind==='farm'&&user)area.innerHTML+='<a class="campLink" href="/farm">进入个人农场 · 自动保存 →</a>'
  return
 }
 const lock=host?'':'disabled'
 if(kind==='board'){
  area.innerHTML+='<h3>选择地图</h3><div class="mapChoice">'+Object.entries(maps).map(([id,m])=>btn('map',m.name+'<small>2–'+m.capacity+' 人 · '+(m.diceCount===2?'双骰':'单骰')+'</small>',id===mapId?'chosen':'','data-map="'+id+'" '+lock)).join('')+'</div>'
  if(mapId==='global')area.innerHTML+='<img class="islandPreview" src="/islands.png" alt="全球款四区分支地图"><p>从海港出发，在金色岔路口选择方向。剩余点数继续前进。</p>'
 }else area.innerHTML+='<p>'+games[kind][0]+' · 坐满 '+g.capacity+' 人即可开局，可用电脑补位。</p>'
}
