const assert=require('node:assert/strict')
const T=require('./public/tabletop')
assert.ok(T.canHu([0,1,2,9,10,11,18,19,20,27,27,27,28,28]))
assert.ok(T.canHu([0,0,1,1,2,2,9,9,18,18,27,27,28,28]))
assert.equal(T.canHu([0,1,2,9,10,11,18,19,20,27,27,27,28,30]),false)
assert.equal(T.combos([0,1,2,3])[0].type,'bomb')
assert.ok(T.beats(T.combos([52,53])[0],T.combos([0,1,2,3])[0]))
assert.equal(T.combos([0,1,2,4,5,6,8,12])[0].type,'planeOne')
for(let i=0;i<100;i++){
 const g=T.newMahjong()
 let n=0
 while(g.phase!=='over'&&n++<400){
  if(g.phase==='claim')T.claim(g,T.claimOptions(g,0)[0]);
  else {
   const option=T.handOptions(g)[0]
   if(option)T.useHandOption(g,option)
   else T.dropTile(g,T.discardIndex(g.players[g.turn].hand))
  }
 }
 assert.equal(g.phase,'over')
 const count=g.wall.length+g.players.reduce((a,p)=>a+p.hand.length+p.river.length+p.melds.flatMap(m=>m.tiles).length,0)
 assert.equal(count,136)
 const c=T.newLandlord()
 T.bid(c,3)
 let turns=0
 while(c.phase!=='over'&&turns++<200)assert.ok(T.playCards(c,T.findPlay(c.hands[c.turn],c.last?.combo)))
 assert.equal(c.phase,'over')
 assert.equal(c.hands[c.winner].length,0)
}
console.log('100 Mahjong games, 100 Dou Dizhu games, tile counts and hand rules passed')
const win=T.newMahjong()
win.players[0].hand=[0,0,1,1,2,2,3,3,4,4,5,5,6,6]
T.useHandOption(win,{type:'hu'})
assert.equal(win.score.fan,8)
assert.deepEqual(win.score.delta,[384,-128,-128,-128])
const ron=T.newMahjong()
ron.players[0].hand=[0,1,2,9,10,11,18,19,20,27,27,27,28]
ron.pending={tile:28,from:3}
T.claim(ron,null,[{type:'hu',seat:0}])
assert.deepEqual(ron.score.delta,[2,0,0,-2])
const draw=T.newMahjong()
draw.wall=[]
T.drawTile(draw)
assert.deepEqual(draw.score.delta,[0,0,0,0])
const game=T.newLandlord()
game.turn=0
T.bid(game,3)
game.hands=[[0,1,2,3,8],[52,53],[9]]
assert.ok(T.playCards(game,[0,1,2,3]))
assert.ok(T.playCards(game,[52,53]))
assert.deepEqual(game.score.delta,[-24,12,12])
console.log('Self-draw, discard win, draw, bomb and rocket settlement passed')
