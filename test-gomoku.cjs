const assert=require('node:assert/strict')
const {DatabaseSync}=require('node:sqlite')
const G=require('./public/gomoku')
const pos=(x,y)=>15*y+x
for(const [dx,dy] of [[1,0],[0,1],[1,1],[1,-1]]){
 const g=G.newGame()
 for(let i=0;i<4;i++)g.board[pos(5+i*dx,7+i*dy)]=0
 assert.equal(G.place(g,pos(5+4*dx,7+4*dy)),true)
 assert.equal(g.winner,0)
 assert.equal(g.winLine.length,5)
 assert.equal(G.place(g,0),false)
}
const g=G.newGame()
assert.equal(G.bestMove(g),pos(7,7))
assert.equal(G.place(g,-1),false)
assert.equal(G.place(g,1.5),false)
assert.equal(G.place(g,pos(7,7)),true)
assert.equal(G.place(g,pos(7,7)),false)
assert.equal(g.turn,1)
const attack=G.newGame()
for(let i=2;i<6;i++)attack.board[pos(i,0)]=0
assert.ok([pos(1,0),pos(6,0)].includes(G.bestMove(attack)))
attack.turn=1
assert.ok([pos(1,0),pos(6,0)].includes(G.bestMove(attack)))
const edge=G.newGame()
edge.board[pos(13,0)]=edge.board[pos(14,0)]=edge.board[pos(0,1)]=edge.board[pos(1,1)]=0
assert.ok(G.place(edge,pos(2,1)))
assert.equal(edge.phase,'place')
const draw=G.newGame()
draw.board=draw.board.map((_,i)=>(Math.floor(i/15)+Math.floor((i%15)/2))%2)
draw.turn=draw.board[224]
draw.board[224]=null
assert.ok(G.place(draw,224))
assert.equal(draw.phase,'over')
assert.equal(draw.winner,null)
assert.deepEqual(draw.score.delta,[0,0])

const db=new DatabaseSync(':memory:')
db.exec('CREATE TABLE rooms(code TEXT PRIMARY KEY,json TEXT)')
const boardRooms=new Map()
const tables=require('./tables')(db,boardRooms)
const users=[{id:1,name:'小黑'},{id:2,name:'小白'}]
const state=i=>tables.request(users[i],{op:'state'})
const act=(i,op,extra={})=>{
 const room=state(i)
 return tables.request(users[i],{op,code:room.code,rev:room.rev,...extra})
}
const lobby={code:'123456',host:1,kind:'gomoku',rev:0,players:users}
boardRooms.set(lobby.code,lobby)
tables.startFromLobby(lobby)
assert.equal(boardRooms.has(lobby.code),false)
assert.equal(state(0).game.board.length,225)
assert.throws(()=>act(1,'place',{index:0}),/回合/)
for(let col=0;col<4;col++){
 act(0,'place',{index:pos(col,0)})
 assert.throws(()=>act(1,'place',{index:pos(col,0)}),/空白/)
 act(1,'place',{index:pos(col,1)})
}
const recovered=require('./tables')(db,boardRooms)
assert.deepEqual(recovered.request(users[1],{op:'state'}).game.board,state(1).game.board)
act(0,'place',{index:pos(4,0)})
assert.equal(state(1).game.winner,0)
assert.equal(state(0).seats[0].points,1)
assert.equal(state(1).seats[1].points,-1)
assert.equal(state(0).seats[0].points,1)
act(0,'reset')
act(0,'start')
act(1,'resign')
assert.equal(state(0).game.winner,0)
act(0,'reset')
act(1,'leave')
act(0,'bot')
act(0,'start')
act(0,'place',{index:pos(7,7)})
const realNow=Date.now
try{
 Date.now=()=>realNow()+1000
 assert.equal(state(0).game.board.filter(v=>v!==null).length,2)
 assert.equal(state(0).game.turn,0)
}finally{Date.now=realNow}
act(0,'leave')
assert.equal(tables.has(lobby.code),false)
console.log('Five in a row, board edges, AI threats, draw, room handoff, persistence, scoring, rematch and bot passed')
