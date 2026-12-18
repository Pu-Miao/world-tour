'use strict';
const T = tabletop;
const requestedKind=new URLSearchParams(location.search).get('game');
const tableKind=['mahjong','landlord','gomoku'].includes(requestedKind)?requestedKind:'mahjong';
const tableTitles={mahjong:'四人麻将',landlord:'三人斗地主',gomoku:'五子棋'};
const mahjong = tableKind==='mahjong';
const fiveInRow = tableKind==='gomoku';
const table = document.querySelector('#table');
const hand = document.querySelector('#hand');
const actions = document.querySelector('#actions');
const info = document.querySelector('#info');
let game, timer;
const selected = new Set();
const practiceScores = Array(fiveInRow?2:mahjong?4:3).fill(0);
const signed = n=>n>0?'+'+n:String(n);
document.querySelector('#title').textContent = tableTitles[tableKind];
document.querySelector('#tableGameName').textContent = tableTitles[tableKind];
document.querySelector('#rules').textContent = fiveInRow
  ? '15×15 棋盘，黑棋先行，双方轮流在空白交叉点落子。横、竖或斜向连续五颗及以上同色棋获胜，本桌采用自由规则，无禁手。棋盘下满则和棋。胜方加一分，负方扣一分，和棋不计分。联机每回合 40 秒，超时由电脑代下一步。手机可先选落点，再确认落子。'
  : mahjong
  ? '无花牌，东家先摸。只有下家可以吃，胡优先于碰和杠，碰和杠优先于吃。同级抢牌由离出牌者最近的座位优先。支持四组一对、七对、自摸和点炮。杠后补牌，牌墙摸完流局。本桌简化计番，基础胡 1 番，自摸、门前清及每杠各加 1 番，七对、碰碰胡、混一色各加 2 番，清一色加 3 番，字一色加 5 番。1 番为 1 分，每加 1 番翻倍。自摸三家各付一份，点炮由放炮者付一份，流局 0 分。'
  : '使用含大小王的一副牌，三人各发 17 张，剩三张给地主。依次叫 1–3 分，可不叫。地主先出，相同牌型比点数，炸弹与王炸可压普通牌。两人都不出则由上次出牌者重新领出。任一方先出完即获胜，从叫分起算，每个炸弹或王炸翻倍。农民每人按最终倍数赢或输一份，地主承担两份。';
if(!fiveInRow)document.querySelector('#rules').textContent+=' 本局结束后所有在席真人选择再来一局才开局，电脑自动同意。退出的座位由电脑补位。'

function addAction(text, handler, primary = false) {
  const button = document.createElement('button');
  button.textContent = text;
  if (primary) button.className = 'primary';
  button.onclick = handler;
  actions.append(button);
}
function computerBid() {
  const cards = game.hands[game.turn];
  const strength = cards.filter(c=>T.rankOf(c)>=15).length + 2 * (T.combos(cards.filter(c=>c>=52)).some(c=>c.type==='rocket') ? 1 : 0);
  const points = strength >= 5 ? 3 : strength >= 3 ? 2 : strength >= 2 ? 1 : 0;
  T.bid(game,points > game.bid ? points : 0);
}
const localControl=document.querySelector('#localControl')
const localMode=new URLSearchParams(location.search).get('local')==='1'
const advice=document.querySelector('#advice')
const audioToggle=document.querySelector('#audioToggle')
let audioContext, soundOn=true
document.body.className=fiveInRow?'woodland':mahjong?'jade':'indigo'
document.querySelector('.eyebrow').textContent=localMode?'单机练习':'好友牌桌'
function note(freq,volume=.06){
 if(!soundOn||!audioContext)return
 const osc=audioContext.createOscillator(),gain=audioContext.createGain()
 osc.type='triangle'
 osc.frequency.value=freq
 gain.gain.setValueAtTime(volume,audioContext.currentTime)
 gain.gain.exponentialRampToValueAtTime(.0001,audioContext.currentTime+.13)
 osc.connect(gain).connect(audioContext.destination)
 osc.start()
 osc.stop(audioContext.currentTime+.14)
}
document.addEventListener('pointerdown',()=>{
 if(!audioContext&&window.AudioContext)audioContext=new AudioContext()
},{once:true})
audioToggle.onclick=()=>{
 soundOn=!soundOn
 audioToggle.textContent=soundOn?'音效 开':'音效 关'
 audioToggle.setAttribute('aria-pressed',String(soundOn))
 note(740)
}
// Coordinates on a 48 × 64 face. The split layouts keep six, seven and eight easy to recognize.
const pine='#137148', vermilion='#bd352c', ink='#234778'
const grid=(xs,ys,paint)=>ys.flatMap((y,row)=>xs.map((x,col)=>[x,y,paint(row,col)]))
const circles=[
 [[24,32,pine]],
 [[24,18,pine],[24,46,ink]],
 [[12,14,ink],[24,32,vermilion],[36,50,pine]],
 grid([13,35],[17,47],(r,c)=>(r+c)%2?pine:ink),
 [...grid([12,36],[14,50],(r,c)=>(r+c)%2?pine:ink),[24,32,vermilion]],
 grid([13,35],[11,35,53],r=>r===0?pine:vermilion),
 [[9,9,pine],[24,17,pine],[39,25,pine],...grid([13,35],[42,55],()=>vermilion)],
 grid([13,35],[8,24,40,56],()=>ink),
 grid([8,24,40],[12,32,52],r=>[pine,vermilion,ink][r])
]
const bamboo=[
 [],
 grid([24],[18,46],()=>pine),
 [[24,13,pine],[14,44,pine],[34,44,pine]],
 grid([13,35],[17,47],()=>pine),
 [...grid([11,37],[15,49],()=>pine),[24,32,vermilion]],
 grid([9,24,39],[17,47],()=>pine),
 [[24,9,vermilion],...grid([9,24,39],[31,51],()=>pine)],
 grid([9,19,29,39],[18,46],()=>pine),
 grid([9,24,39],[12,32,52],(_,c)=>c===1?vermilion:pine)
]
function tileFace(code){
 const n=code%9+1
 if(code>=27)return '<b class="honor h'+code+'">'+('東南西北中發白'[code-27])+'</b>'
 if(code<9)return '<b class="wan">'+('一二三四五六七八九'[code])+'<i>萬</i></b>'
 const start='<svg class="tileArt" viewBox="0 0 48 64" aria-hidden="true">'
 if(code<18){
  const radius=[17,10,7.2,8.2,6.7,6.4,5.4,6,5.7][n-1]
  const dots=circles[n-1].map(([x,y,color])=>'<g class="dot" transform="translate('+x+' '+y+')" fill="none" stroke="'+color+'">'+
   '<circle r="'+radius+'" stroke-width="'+(n===1?2.8:1.7)+'"/>'+
   '<circle r="'+radius*.62+'" stroke-width="'+(n===1?2.8:1.45)+'"/>'+
   '<circle r="'+radius*.25+'" fill="'+(n===1?vermilion:color)+'" stroke="none"/></g>').join('')
  return start+dots+'</svg>'
 }
 if(n===1)return start+'<path fill="#137148" d="M5 52l11-16c-3-10 3-20 14-20 6 0 10 3 10 8l6 3-7 3c-1 12-12 18-20 15L5 52z"/>'+
  '<path fill="#e5b64d" d="M16 38c3-8 10-10 17-8-4 6-10 10-17 8z"/><circle cx="35" cy="22" r="2" fill="#fff0cd"/>'+
  '<circle cx="35" cy="22" r="1" fill="#243947"/><path stroke="#bd352c" stroke-width="2" d="M5 54h36M22 44l-3 10m9-12-4 12"/></svg>'
 return start+bamboo[n-1].map(([x,y,color],i)=>{
  const angle=n===8?(i%2? -22:22)*(i<4?1:-1):0
  const half=n===9?6.5:n===7?6.8:8
  return '<g class="bamboo" transform="translate('+x+' '+y+') rotate('+angle+')" stroke="'+color+'" stroke-width="2.6" stroke-linecap="round">'+
   '<path d="M-2 '+(-half)+'v'+(half*2)+'M2 '+(-half)+'v'+(half*2)+'M-3 0h6"/>'+
   '<path d="M0 -3h1m-1 6h1" stroke="#f7f2d9" stroke-width="1"/></g>'
 }).join('')+'</svg>'
}
function token(code,kind,button=false,enabled=true){
 const tile=kind==='tile'
 const label=tile?T.tileName(code):T.cardName(code)
 const tag=button?'button':'span'
 const red=code===53||code<52&&code%2===1
 const face=tile?tileFace(code):code>=52?'<b class="joker">'+label+'</b><i>★</i>':
  '<b>'+label.slice(0,-1)+'</b><i>'+label.slice(-1)+'</i><em>'+label.slice(-1)+'</em>'
 return '<'+tag+' data-code="'+code+'" aria-label="'+label+'" title="'+label+'" class="'+kind+(!tile&&red?' red':'')+'" '+
  (button&&!enabled?'disabled ':'')+(button?'aria-pressed="false"':'')+'>'+face+'</'+tag+'>'
}
function seatView(g,i,me,name,count){
 const relative=(i-me+count)%count
 const p=g.players?.[i]
 const role=mahjong?['东','南','西','北'][i]+'家':g.landlord==null?'叫分中':g.landlord===i?'地主':'农民'
 const size=mahjong?p.count:g.counts[i]
 const active=g.phase!=='over'&&g.phase!=='claim'&&g.turn===i
 const backs=relative?'<div class="hiddenHand">'+'<span class="back"></span>'.repeat(size)+'</div>':''
 const profile='<div class="profile">'+avatar(i)+'<div><strong>'+name(i)+'</strong><small>'+role+' · '+size+' 张 · '+signed(g.totals?.[i]||0)+' 分</small></div></div>'
 const melds=p?p.melds.map(m=>'<span class="meld">'+(m.hidden&&i!==me?'暗杠':m.tiles.map(c=>token(c,'tile')).join(''))+'</span>').join(''):''
 const river=p?p.river.map(c=>token(c,'tile')).join(''):''
 const riverClass=g.pending?.from===i?'river newest':'river'
 return '<div class="seat seat'+relative+(active?' active':'')+(role==='地主'?' boss':'')+'">'+profile+backs+
  '<div class="melds">'+melds+'</div></div>'+(p?'<div class="'+riverClass+' river'+relative+'">'+river+'</div>':'')
}
function scorePanel(g,me,name){
 const s=g.score
 if(!s)return ''
 const formula=mahjong
  ? s.fan?s.items.map(item=>item.label+' +'+item.value).join(' · ')+'<br>共 '+s.fan+' 番 · 每份 '+s.unit+' 分':'流局 · 本局 0 分'
  :'叫分 '+s.bid+' · 翻倍 '+s.doubles+' 次 · 最终 '+s.unit+' 倍'
 const order=s.delta.map((_,i)=>i).sort((a,b)=>g.totals[b]-g.totals[a])
 let rank=1
 const rows=order.map((i,index)=>{
  if(index&&g.totals[i]!==g.totals[order[index-1]])rank=index+1
  const v=s.delta[i]
  const role=mahjong?['东','南','西','北'][i]:i===g.landlord?'地主':'农民'
  const identity='<div class="scoreName"><span>'+rank+'.</span>'+avatar(i)+'<b title="'+role+' · '+name(i)+'">'+name(i)+'</b></div>'
  return '<tr class="'+(i===me?'myScore':'')+'"><td>'+identity+'</td><td class="'+(v>0?'gain':v<0?'loss':'')+'">'+signed(v)+'</td><td>'+signed(g.totals[i])+'</td></tr>'
 }).join('')
 return '<div class="formula">'+formula+'</div><table class="points"><thead><tr><th>玩家</th><th>本局</th><th>累计</th></tr></thead><tbody>'+rows+'</tbody></table>'
}
function celebrateHu(){
 const burst=document.createElement('div')
 burst.className='huBurst'
 burst.setAttribute('aria-hidden','true')
 burst.innerHTML='<span>胡</span>'
 table.append(burst)
 if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
  for(let i=0;i<48;i++){
   const bit=document.createElement('i')
   const angle=i*2.39996,dist=85+Math.random()*210
   bit.style.background=['#ffe9a2','#f48460','#5becc3','#fff'][i%4]
   burst.append(bit)
   bit.animate(Array.from({length:18},(_,j)=>{
    const t=j/17,x=Math.cos(angle)*dist*t,y=Math.sin(angle)*dist*t-130*t+220*t*t
    return {transform:'translate('+x+'px,'+y+'px) rotate('+(i+4)*t*16+'deg)',opacity:Math.min(1,4*(1-t))}
   }),{duration:1450,fill:'both'})
  }
 }
 for(const [i,f] of [523,659,784,1047].entries())setTimeout(()=>note(f),i*95)
 setTimeout(()=>burst.remove(),1500)
}
let showingResult=false
function rematchControls(g,me,name,send){
 const controls=document.createElement('div')
 controls.className='rematchControls'
 const buttons=document.createElement('div')
 buttons.className='rematchButtons'
 const play=document.createElement('button')
 play.type='button';play.className='primary'
 play.dataset.action='rematch'
 const chosen=!!g.rematch?.ready[me]
 play.textContent=chosen?'已同意 · 等待其他玩家':'再来一局'
 play.disabled=chosen
 play.onclick=()=>localMode?document.querySelector('#restart').click():send('rematch',{roundId:g.rematch.roundId})
 const leave=document.createElement('button')
 leave.type='button';leave.className='outline';leave.dataset.action='leave'
 leave.textContent='退出游戏'
 leave.onclick=()=>localMode?location.assign('/'):send('leave',{})
 buttons.append(play,leave)
 controls.append(buttons)
 if(!localMode&&g.rematch){
  const statuses=document.createElement('div')
  statuses.className='rematchStatuses'
  g.rematch.ready.forEach((ready,i)=>{
   const entry=document.createElement('span')
   entry.className=ready?'confirmed':'pending'
   entry.textContent=name(i)+' '+(g.rematch.bots[i]?'自动同意':ready?'已同意':'待确认')
   statuses.append(entry)
  })
  controls.append(statuses)
 }
 return controls
}
function renderTable(g,me,name,send){
 if(fiveInRow)return renderGomoku(g,me,name,send)
 const over=g.phase==='over',mine=g.turn===me&&!over&&!g.managed
 const log=g.log.replace(/你|南家|西家|北家/g,label=>name(['你','南家','西家','北家'].indexOf(label)))
 const turn=g.phase==='claim'?'等待应牌':mine?'轮到你了':name(g.turn)+' 的回合'
 info.textContent=over?log:turn+'　·　'+log
 actions.replaceChildren()
 advice.textContent=''
 table.className='table '+(mahjong?'mahjong':'landlord')
 const count=mahjong?4:3
 table.innerHTML=Array.from({length:count},(_,i)=>seatView(g,i,me,name,count)).join('')
 if(mahjong){
  const focus=g.pending?token(g.pending.tile,'tile'):'<b>'+g.remaining+'</b>'
  const wallLabel=g.pending?'余牌 '+g.remaining:'牌墙余张'
  table.insertAdjacentHTML('beforeend','<div class="center"><small>'+wallLabel+'</small>'+focus+'<strong>'+turn+'</strong></div>')
  if(g.managed)g.options=[]
  mahControls(g,me,mine,send,log)
 }else{
  const bottom=g.bottom.length?g.bottom.map(c=>token(c,'card')).join(''):'<i class="back"></i>'.repeat(3)
  const last=g.last
  const played=last?'<strong>'+name(last.seat)+' · '+T.typeNames[last.combo.type]+'</strong><div class="spread">'+[...last.cards].sort((a,b)=>b-a).map(c=>token(c,'card')).join('')+'</div>':'<strong>'+turn+'</strong>'
  table.insertAdjacentHTML('beforeend','<div class="bottom"><span class="bottomLabel">底牌</span>'+bottom+'<b class="multiplier">'+(g.phase==='bid'?'当前叫分 '+g.bid:'倍率 × '+g.multiplier)+'</b></div><div class="center">'+played+'</div>')
  cardControls(g,mine,send)
 }
 for(const river of table.querySelectorAll('.river'))river.scrollTop=river.scrollHeight
 if(g.managed&&!over)advice.textContent='电脑正在代打，点击「取消托管」接手'
 if(over){
  const won=mahjong?g.winner===me:(g.winner===g.landlord)===(me===g.landlord)
  const reveal=mahjong&&g.winner!=null?[...g.players[g.winner].hand,...g.players[g.winner].melds.flatMap(m=>m.tiles||[])].map(c=>token(c,'tile')).join(''):''
  table.querySelector('.center').innerHTML='<div class="finish"><b>'+(g.winner==null?'流局':won?'你赢了':'本局结束')+'</b><p>'+log+'</p>'+reveal+scorePanel(g,me,name)+'</div>'
  const finish=table.querySelector('.finish')
  // Keep the next-round controls immediately under the result.
  finish.querySelector('p').after(rematchControls(g,me,name,send))
  if(!showingResult){
   if(mahjong&&g.winner!=null)celebrateHu()
   note(won?880:320)
  }
 }else if(mine||g.options?.length)note(610)
 showingResult=over
}
let proposedPoint=null,proposalMove=null
function renderGomoku(g,me,name,send){
 const over=g.phase==='over',mine=!over&&g.turn===me&&!g.managed
 if(g.last!==null&&proposalMove!==g.last)note(over?880:430,.035)
 if(proposalMove!==g.last||!mine||g.board[proposedPoint]!==null){
  proposedPoint=null
 }
 proposalMove=g.last
 const confirmTouch=matchMedia('(pointer: coarse)').matches
 table.className='table gomoku'
 table.innerHTML='<div class="gomokuPlayers">'+[0,1].map(i=>
  '<div class="gomokuPlayer '+(!over&&g.turn===i?'active':'')+'"><span class="stone '+(i?'white':'black')+'"></span><div><b>'+name(i)+'</b><small>'+(i?'白棋':'黑棋')+' · '+g.totals[i]+' 分</small></div></div>'
 ).join('')+'</div><div class="gomokuFrame"><div class="gomokuGrid" role="group" aria-label="15乘15五子棋棋盘"></div></div>'
 const grid=table.querySelector('.gomokuGrid')
 for(let index=0;index<g.board.length;index++){
  const row=Math.floor(index/15),col=index%15
  const stone=g.board[index]
  const cell=document.createElement('button')
  cell.type='button'
  cell.dataset.point=index
  cell.className='intersection '+(row===0?'edge-top ':row===14?'edge-bottom ':'')+(col===0?'edge-left ':col===14?'edge-right ':'')
  if([3,7,11].includes(row)&&[3,7,11].includes(col))cell.classList.add('star')
  cell.setAttribute('aria-label',String.fromCharCode(65+col)+(row+1)+' '+(stone===null?'空位':stone===0?'黑棋':'白棋'))
  cell.disabled=!mine||stone!==null
  if(stone!==null){
   const piece=document.createElement('span')
   piece.className='stone '+(stone===0?'black':'white')
   if(g.last===index)piece.classList.add('last')
   if(g.winLine.includes(index))piece.classList.add('winning')
   cell.append(piece)
  }else if(proposedPoint===index){
   cell.classList.add('proposed')
   cell.setAttribute('aria-pressed','true')
  }
  cell.onclick=()=>{
   if(confirmTouch){
    proposedPoint=index
    renderGomoku(g,me,name,send)
    return
   }
   send('place',{index})
  }
  grid.append(cell)
 }
 info.textContent=over?g.log:mine?'轮到你落子':name(g.turn)+' 的回合'
 advice.textContent=over?(g.winner===null?'和棋 · 本局 0 分':g.winner===me?'本局 +1 分':'本局 −1 分'):g.managed?'电脑正在托管':mine&&confirmTouch?'点选交叉点后确认落子':'横、竖、斜向连成五子即获胜'
 hand.replaceChildren()
 actions.replaceChildren()
 if(mine&&proposedPoint!==null&&confirmTouch)addAction('确认落子',()=>send('place',{index:proposedPoint}),true)
 if(!over&&!g.managed)addAction('认输',()=>{if(confirm('确认认输并结束本局？'))send('resign',{})})
 if(over&&localMode)addAction('再来一局',()=>document.querySelector('#restart').click(),true)
}
function mahControls(g,me,mine,send,log){
 const p=g.players[me],canDiscard=mine&&g.phase==='discard'
 if(g.phase==='over'){hand.replaceChildren();return}
 const order=p.hand.map((tile,index)=>({tile,index}))
 if(canDiscard&&g.drawn!=null){
  const at=p.hand.lastIndexOf(g.drawn)
  if(at>=0)order.push(...order.splice(at,1))
 }
 hand.innerHTML=order.map(({tile})=>token(tile,'tile',true,canDiscard)).join('')
 if(canDiscard&&g.drawn!=null)hand.lastChild.classList.add('drawn')
 function highlight(tile){
  for(const el of document.querySelectorAll('.river .tile,.meld .tile'))el.classList.toggle('same',tile===Number(el.dataset.code))
 }
 if(canDiscard){
  Array.from(hand.children).forEach((el,k)=>{
   const {tile,index}=order[k]
   el.onpointerenter=()=>highlight(tile)
   el.onpointerleave=()=>highlight(null)
   el.onclick=()=>{note(290);send('discard',{index})}
  })
  advice.textContent='点击手牌打出'
 }
 const claim=g.phase==='claim'
 if(claim&&!g.options.length&&g.pending?.from!==me)advice.textContent='等待其他玩家应牌'
 if(g.options.length){
  const labels=[...new Set(g.options.map(o=>T.mahNames[o.type]))]
  const prompt=(claim?T.tileName(g.pending.tile):'本回合')+' 可'+labels.join('、')
  table.querySelector('.center strong').textContent=prompt
  info.textContent=prompt+' · '+log
  const important=g.options.some(o=>o.type==='hu')
  note(important?940:720)
  if(important)setTimeout(()=>note(1175),110)
 }
 g.options.forEach((op,index)=>{
  const label=op.type==='hu'?(claim?'胡 '+T.tileName(g.pending.tile):'自摸胡'):T.mahNames[op.type]+' '+(op.type==='chow'?op.take.map(T.tileName).join(' '):T.tileName(op.take[0]))
  addAction(label,()=>send(claim?'claim':'meld',{index,claimId:g.claimId}),true)
  actions.lastChild.classList.add('choice',op.type)
 })
 if(claim&&g.options.length)addAction('过',()=>send('claim',{index:-1,claimId:g.claimId}))
}
function cardControls(g,mine,send){
 const cards=[...g.hand].sort((a,b)=>b-a)
 selected.clear()
 hand.innerHTML=cards.map(card=>token(card,'card',true,mine&&g.phase==='play')).join('')
 hand.style.setProperty('--cards',cards.length)
 if(!mine)return
 if(g.phase==='bid'){
  addAction('不叫',()=>send('bid',{points:0}))
  for(let points=g.bid+1;points<=3;points++)addAction('叫 '+points+' 分',()=>send('bid',{points}),points===3)
  return
 }
 const buttons=[...hand.children]
 const last=g.last?.combo
 const hints=T.suggestions(cards,last)
 let cursor=0
 function sync(){
  for(const el of buttons)el.setAttribute('aria-pressed',String(selected.has(+el.dataset.code)))
  const valid=T.combos([...selected]).find(c=>T.beats(c,last))
  advice.textContent=selected.size?(valid?T.typeNames[valid.type]+' · '+selected.size+' 张':'当前选牌无法出牌'):(hints.length?'点击或滑动选牌':'没有更大的牌')
  play.disabled=!valid
 }
 addAction('出牌',()=>send('play',{cards:[...selected].sort((a,b)=>a-b)}),true)
 const play=actions.lastChild
 if(last)addAction('不出',()=>send('play',{cards:[]}))
 addAction('提示',()=>{
  if(!hints.length)return
  selected.clear()
  hints[cursor++%hints.length].forEach(c=>selected.add(c))
  sync();note(480)
 })
 actions.lastChild.disabled=!hints.length
 addAction('重选',()=>{selected.clear();sync()})
 let drag
 function range(end){
  selected.clear()
  drag.old.forEach(c=>selected.add(c))
  for(let i=Math.min(drag.start,end);i<=Math.max(drag.start,end);i++){
   if(drag.old.has(cards[i]))selected.delete(cards[i])
   else selected.add(cards[i])
  }
  sync()
 }
 buttons.forEach((el,i)=>{
  el.onpointerdown=e=>{
   if(e.button!==0||drag)return
   drag={start:i,old:new Set(selected),rects:buttons.map(b=>b.getBoundingClientRect())}
   el.setPointerCapture(e.pointerId)
   range(i);note(420)
  }
  el.onpointermove=e=>{
   if(!drag||!el.hasPointerCapture(e.pointerId))return
   const nearest=drag.rects.reduce((best,r)=>Math.abs(e.clientY-r.top-r.height/2)<Math.abs(e.clientY-best.top-best.height/2)?r:best)
   const row=drag.rects.map((r,index)=>({r,index})).filter(({r})=>Math.abs(r.top-nearest.top)<r.height/2)
   const target=row.filter(({r})=>r.left<=e.clientX).pop()||row[0]
   range(target.index)
  }
  el.onpointerup=el.onpointercancel=()=>{drag=null}
  el.onclick=e=>{if(e.detail===0){drag={start:i,old:new Set(selected)};range(i);drag=null}}
 })
 sync()
}
function render(){
 clearTimeout(timer)
 const g=game
 const localPlayer=i=>['你','小橘','阿布','桃桃'][i]
 const send=(op,a)=>{
  if(op==='place'&&!gomoku.place(g,a.index))return
  if(op==='resign'&&!gomoku.resign(g,0))return
  if(op==='bid')T.bid(g,a.points)
  if(op==='play'&&!T.playCards(g,a.cards))return
  if(op==='discard')T.dropTile(g,a.index)
  if(op==='meld')T.useHandOption(g,T.handOptions(g)[a.index])
  if(op==='claim')T.claim(g,T.claimOptions(g,0)[a.index])
  render()
 }
 if(g.score&&!g.settled){
  g.score.delta.forEach((value,i)=>practiceScores[i]+=value)
  g.settled=true
 }
 localControl.hidden=g.phase==='over'
 if(!fiveInRow)document.querySelector('#restart').hidden=g.phase==='over'
 localControl.textContent=g.managed?'取消托管':'托管'
 const view={...g,totals:practiceScores}
 if(fiveInRow){
  // All intersections and the final line are public.
 }else if(mahjong){
  view.players=g.players.map(p=>({...p,count:p.hand.length}))
  view.remaining=g.wall.length
  view.options=g.phase==='claim'?T.claimOptions(g,0):g.turn===0&&g.phase==='discard'?T.handOptions(g):[]
 }else{
  view.hand=g.hands[0]
  view.counts=g.hands.map(h=>h.length)
  view.bottom=g.landlord==null?[]:g.bottom
 }
 renderTable(view,0,localPlayer,send)
 if(g.phase==='over')return
 if(g.phase==='claim'){
  if(!view.options.length)timer=setTimeout(()=>{T.claim(g,g.managed?T.claimOptions(g,0)[0]:undefined);render()},630)
 }else if(g.turn!==0||g.managed){
  timer=setTimeout(()=>{
  if(fiveInRow)gomoku.place(g,gomoku.bestMove(g))
  else if(g.phase==='bid')computerBid()
   else if(g.phase==='play')T.playCards(g,T.findPlay(g.hands[g.turn],g.last?.combo))
   else{
    const option=T.handOptions(g)[0]
    if(option)T.useHandOption(g,option)
    else T.dropTile(g,T.discardIndex(g.players[g.turn].hand))
   }
   render()
  },750)
 }
}
document.querySelector('#restart').onclick=()=>{
 proposedPoint=null
 game=fiveInRow?gomoku.newGame():mahjong?T.newMahjong():T.newLandlord()
 render()
}
if(localMode){
 localControl.onclick=()=>{game.managed=!game.managed;render()}
 document.body.classList.add('playing')
 document.querySelector('#match').hidden=false
 document.querySelector('#lobby').hidden=true
 document.querySelector('#restart').click()
}else document.querySelector('#restart').hidden=true
