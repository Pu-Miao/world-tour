'use strict';

const gomoku = (() => {
  const size = 15;
  const directions = [[1,0],[0,1],[1,1],[1,-1]];
  const inside = (x,y) => x>=0 && x<size && y>=0 && y<size;
  const names = ['黑方','白方'];

  function newGame() {
    return {board:Array(size*size).fill(null),turn:0,phase:'place',last:null,winLine:[],winner:null,log:'黑方先行'};
  }
  function line(board,index,seat,dx,dy) {
    const x=index%size,y=Math.floor(index/size);
    const before=[],after=[];
    for(let sign of [-1,1]){
      let nx=x+dx*sign,ny=y+dy*sign;
      const points=sign===-1?before:after;
      while(inside(nx,ny)&&board[ny*size+nx]===seat){
        points.push(ny*size+nx);
        nx+=dx*sign;ny+=dy*sign;
      }
    }
    return [...before.reverse(),index,...after];
  }
  function finish(game,winner,reason) {
    game.phase='over';
    game.winner=winner;
    game.score={delta:winner===null?[0,0]:winner===0?[1,-1]:[-1,1]};
    game.log=reason;
  }
  function place(game,index) {
    if(game.phase!=='place'||!Number.isInteger(index)||index<0||index>=size*size||game.board[index]!==null)return false;
    const seat=game.turn;
    game.board[index]=seat;
    game.last=index;
    for(const [dx,dy] of directions){
      const points=line(game.board,index,seat,dx,dy);
      if(points.length>=5){
        game.winLine=points;
        finish(game,seat,names[seat]+'连成五子，获胜');
        return true;
      }
    }
    if(game.board.every(stone=>stone!==null)){
      finish(game,null,'棋盘已满，和棋');
      return true;
    }
    game.turn=1-seat;
    game.log=names[seat]+'落子 '+String.fromCharCode(65+index%size)+(Math.floor(index/size)+1);
    return true;
  }
  function resign(game,seat) {
    if(game.phase!=='place'||(seat!==0&&seat!==1))return false;
    finish(game,1-seat,names[seat]+'认输，'+names[1-seat]+'获胜');
    return true;
  }

  // Score the contiguous line and its open ends at each possible intersection.
  function strength(board,index,seat) {
    let result=0;
    for(const [dx,dy] of directions){
      const points=line(board,index,seat,dx,dy);
      if(points.length>=5)return 1000000;
      const first=points[0],last=points.at(-1);
      const ends=[[first%size-dx,Math.floor(first/size)-dy],[last%size+dx,Math.floor(last/size)+dy]];
      const open=ends.filter(([x,y])=>inside(x,y)&&board[y*size+x]===null).length;
      if(open)result+=(open===2?[0,2,24,450,12000]:[0,1,5,45,700])[points.length];
    }
    return result;
  }
  function bestMove(game) {
    if(game.phase!=='place')return null;
    let best=null,bestScore=-Infinity;
    for(let i=0;i<game.board.length;i++){
      if(game.board[i]!==null)continue;
      const attack=strength(game.board,i,game.turn);
      if(attack===1000000)return i;
      const defense=strength(game.board,i,1-game.turn);
      const distance=Math.abs(i%size-7)+Math.abs(Math.floor(i/size)-7);
      const score=attack+defense*1.1-distance*.15;
      if(score>bestScore){bestScore=score;best=i}
    }
    return best;
  }
  return {size,newGame,place,resign,bestMove};
})();
if(typeof module!=='undefined')module.exports=gomoku;
