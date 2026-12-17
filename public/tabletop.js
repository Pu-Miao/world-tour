'use strict';
const tabletop = (() => {
  function shuffle(cards) {
    const result = cards.slice();
    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  }
  const byNumber = (a, b) => a - b;
  const tileName = tile => tile >= 27 ? '东南西北中发白'[tile - 27] :
    (tile % 9 + 1) + ['万', '筒', '条'][Math.floor(tile / 9)];

  function tileCounts(tiles) {
    const counts = Array(34).fill(0);
    for (const tile of tiles) counts[tile]++;
    return counts;
  }
  function canHu(tiles, melds = 0) {
    if (tiles.length !== 14 - melds * 3) return false;
    const counts = tileCounts(tiles);
    if (!melds && counts.reduce((n, v) => n + Math.floor(v / 2), 0) === 7) return true;
    function sets() {
      const i = counts.findIndex(Boolean);
      if (i < 0) return true;
      if (counts[i] >= 3) {
        counts[i] -= 3;
        const ok = sets();
        counts[i] += 3;
        if (ok) return true;
      }
      if (i < 27 && i % 9 < 7 && counts[i + 1] && counts[i + 2]) {
        counts[i]--; counts[i + 1]--; counts[i + 2]--;
        const ok = sets();
        counts[i]++; counts[i + 1]++; counts[i + 2]++;
        if (ok) return true;
      }
      return false;
    }
    return counts.some((n, i) => {
      if (n < 2) return false;
      counts[i] -= 2;
      const ok = sets();
      counts[i] += 2;
      return ok;
    });
  }
  function scoreMahjong(game, winner, from) {
    const delta = [0, 0, 0, 0];
    const items = [];
    if (winner == null) return {delta, items, fan:0, unit:0};
    const {hand, melds} = game.players[winner];
    const counts = tileCounts(hand);
    const all = hand.concat(melds.flatMap(m => m.tiles));
    const suits = new Set(all.filter(t => t < 27).map(t => Math.floor(t/9)));
    const honors = all.some(t => t >= 27);
    const add = (label, value) => items.push({label, value});
    add('基础胡', 1);
    if (from == null) add('自摸', 1);
    if (melds.every(m => m.hidden)) add('门前清', 1);
    const seven = !melds.length && counts.every(n => n % 2 === 0);
    if (seven) add('七对', 2);
    else if (!melds.some(m => m.type === 'chow') && counts.every(n => [0,2,3].includes(n)) && counts.filter(n => n===2).length===1) add('碰碰胡', 2);
    if (!suits.size) add('字一色', 5);
    else if (suits.size===1) add(honors?'混一色':'清一色', honors?2:3);
    const kongs = melds.filter(m => m.type==='kong').length;
    if (kongs) add('杠 × '+kongs, kongs);
    const fan = items.reduce((sum,item)=>sum+item.value,0);
    const unit = 2 ** (fan-1);
    for (let i=0;i<4;i++){
      if (i===winner || (from!=null && i!==from)) continue;
      delta[i] -= unit;
      delta[winner] += unit;
    }
    return {delta,items,fan,unit,from};
  }
  function newMahjong() {
    const wall = shuffle(Array.from({length: 136}, (_, i) => Math.floor(i / 4)));
    const players = Array.from({length: 4}, () => ({
      hand: wall.splice(0, 13).sort(byNumber), melds: [], river: [],
    }));
    const game = {players, wall, turn: 0, phase: 'draw', log: '东家先摸牌'};
    drawTile(game);
    return game;
  }
  function drawTile(game) {
    if (!game.wall.length) {
      game.phase = 'over'; game.score = scoreMahjong(game,null); game.log = '牌墙摸完，流局'; return;
    }
    const player = game.players[game.turn];
    game.drawn = game.wall.pop();
    player.hand.push(game.drawn);
    player.hand.sort(byNumber);
    game.phase = 'discard';
  }
  function handOptions(game) {
    const p = game.players[game.turn];
    const options = [];
    if (game.drawn!=null && canHu(p.hand, p.melds.length)) options.push({type: 'hu'});
    if (game.wall.length) tileCounts(p.hand).forEach((n, tile) => {
      if (n === 4) options.push({type: 'kong', take: Array(4).fill(tile)});
      if (n && p.melds.some(m => m.type === 'pung' && m.tiles[0] === tile)) {
        options.push({type: 'addKong', take: [tile]});
      }
    });
    return options;
  }
  function claimOptions(game, seat) {
    const {tile, from} = game.pending;
    if (seat === from) return [];
    const p = game.players[seat], counts = tileCounts(p.hand);
    const result = [];
    if (canHu([...p.hand, tile], p.melds.length)) result.push({type: 'hu', seat});
    if (counts[tile] >= 3 && game.wall.length) result.push({type: 'kong', seat, take: [tile,tile,tile]});
    if (counts[tile] >= 2) result.push({type: 'pung', seat, take: [tile,tile]});
    if (seat === (from + 1) % 4 && tile < 27) {
      for (let first = tile - 2; first <= tile; first++) {
        if (first < 0 || first % 9 > 6 || Math.floor(first / 9) !== Math.floor(tile / 9)) continue;
        const take = [first, first + 1, first + 2].filter(n => n !== tile);
        if (take.every(n => counts[n])) result.push({type: 'chow', seat, take});
      }
    }
    return result;
  }
  function dropTile(game, index) {
    const player = game.players[game.turn];
    const [tile] = player.hand.splice(index, 1);
    delete game.drawn;
    player.river.push(tile);
    game.pending = {tile, from: game.turn};
    game.phase = 'claim';
    game.log = seatName(game.turn) + ' 打出 ' + tileName(tile);
  }
  function seatName(seat) {
    return seat === 0 ? '你' : ['东家','南家','西家','北家'][seat];
  }
  const mahNames = {hu:'胡',pung:'碰',chow:'吃',kong:'杠',addKong:'补杠'};
  function mahWin(game, seat, from = null) {
    game.phase = 'over';
    game.winner = seat;
    game.score = scoreMahjong(game,seat,from);
    game.log = seatName(seat) + (from === null ? '自摸胡牌' : '胡牌 · '+seatName(from)+'点炮');
  }
  function claim(game, chosen, responses) {
    const {tile, from} = game.pending;
    const priorities = {hu: 3, kong: 2, pung: 2, chow: 1};
    const options = (responses || [chosen, ...[1,2,3].map(seat => claimOptions(game, seat)[0])]).filter(Boolean);
    options.sort((a,b) => priorities[b.type] - priorities[a.type] || (a.seat - from + 4) % 4 - (b.seat - from + 4) % 4);
    const action = options[0];
    delete game.pending;
    if (!action) {
      game.turn = (from + 1) % 4;
      drawTile(game);
      return;
    }
    game.players[from].river.pop();
    game.turn = action.seat;
    const p = game.players[game.turn];
    if (action.type === 'hu') {
      p.hand.push(tile); p.hand.sort(byNumber); mahWin(game, game.turn, from); return;
    }
    removeTiles(p.hand, action.take);
    p.melds.push({type: action.type, tiles: [...action.take, tile].sort(byNumber)});
    game.log = seatName(game.turn) + mahNames[action.type] + ' ' + tileName(tile);
    game.phase = 'discard';
    if (action.type === 'kong') drawTile(game);
  }
  function removeTiles(hand, tiles) {
    for (const tile of tiles) hand.splice(hand.indexOf(tile), 1);
  }
  function useHandOption(game, action) {
    if (action.type === 'hu') return mahWin(game, game.turn);
    const p = game.players[game.turn];
    removeTiles(p.hand, action.take);
    if (action.type === 'addKong') {
      const meld = p.melds.find(m => m.type === 'pung' && m.tiles[0] === action.take[0]);
      meld.type = 'kong'; meld.tiles.push(action.take[0]);
    } else p.melds.push({type: 'kong', tiles: action.take, hidden: true});
    game.log = seatName(game.turn) + (action.type==='kong'?' 暗杠':mahNames[action.type] + ' ' + tileName(action.take[0]));
    drawTile(game);
  }
  function discardIndex(hand) {
    const counts = tileCounts(hand);
    let best = 0, lowest = Infinity;
    hand.forEach((tile, index) => {
      let value = counts[tile] * 4;
      if (tile < 27) for (const d of [-2,-1,1,2]) {
        if (Math.floor((tile + d) / 9) === Math.floor(tile / 9) && counts[tile + d]) value += 3 - Math.abs(d);
      }
      if (value < lowest) {best = index; lowest = value;}
    });
    return best;
  }

  const rankOf = card => card >= 52 ? card - 36 : Math.floor(card / 4) + 3;
  const ranks = {11:'J',12:'Q',13:'K',14:'A',15:'2',16:'小王',17:'大王'};
  const rankName = rank => ranks[rank] || String(rank);
  const cardName = card => card >= 52 ? rankName(rankOf(card)) : rankName(rankOf(card)) + ['♠','♥','♣','♦'][card % 4];
  const typeNames = {
    one:'单张',pair:'对子',triple:'三张',tripleOne:'三带一',triplePair:'三带二',
    straight:'顺子',pairs:'连对',plane:'飞机',planeOne:'飞机带单',planePair:'飞机带对',
    fourOne:'四带二',fourPair:'四带两对',bomb:'炸弹',rocket:'王炸',
  };
  function groups(cards) {
    const result = new Map();
    for (const card of cards) {
      const rank = rankOf(card);
      if (!result.has(rank)) result.set(rank, []);
      result.get(rank).push(card);
    }
    return new Map([...result].sort(([a],[b]) => a-b));
  }
  function combos(cards) {
    if (!cards.length) return [];
    const entries = [...groups(cards)].map(([rank, values]) => [rank, values.length]);
    const n = cards.length;
    const result = [];
    const add = (type, rank, span = 1) => result.push({type, rank, span});
    const consecutive = seq => seq.at(-1) < 15 && seq.every((r, i) => r === seq[0] + i);
    const all = size => entries.every(([, amount]) => amount === size);
    const seq = entries.map(([rank]) => rank);
    if (n === 2 && seq[0] === 16 && seq[1] === 17) add('rocket',17);
    if (entries.length === 1) add(['','one','pair','triple','bomb'][n],seq[0]);
    const triple = entries.find(([, amount]) => amount === 3);
    const quad = entries.find(([, amount]) => amount === 4);
    if (triple && n === 4) add('tripleOne',triple[0]);
    if (triple && n === 5 && entries.some(([, amount]) => amount === 2)) add('triplePair',triple[0]);
    if (quad && n === 6) add('fourOne',quad[0]);
    if (quad && n === 8 && entries.filter(([, amount]) => amount === 2).length === 2) add('fourPair',quad[0]);
    if (n >= 5 && all(1) && consecutive(seq)) add('straight',seq.at(-1),seq.length);
    if (entries.length >= 3 && all(2) && consecutive(seq)) add('pairs',seq.at(-1),seq.length);
    for (const [type, size] of [['plane',3],['planeOne',4],['planePair',5]]) {
      const span = n / size;
      if (!Number.isInteger(span) || span < 2) continue;
      for (let first = 3; first + span - 1 < 15; first++) {
        const rest = entries.filter(([rank]) => rank < first || rank >= first + span);
        const body = entries.filter(([rank]) => rank >= first && rank < first + span);
        if (body.length !== span || body.some(([, amount]) => amount !== 3)) continue;
        if (type === 'planePair' && (rest.length !== span || rest.some(([, amount]) => amount !== 2))) continue;
        add(type,first+span-1,span);
      }
    }
    return result.filter(c => c.type);
  }
  function beats(play, previous) {
    if (!previous) return true;
    if (previous.type === 'rocket') return false;
    if (play.type === 'rocket') return true;
    if (play.type === 'bomb' && previous.type !== 'bomb') return true;
    return play.type === previous.type && play.span === previous.span && play.rank > previous.rank;
  }
  function suggestions(hand, previous) {
    const cards = groups(hand), pool = [];
    const add = candidate => {if (candidate.length) pool.push(candidate);};
    const combinations = (items, size, start = 0, chosen = []) => {
      if (size === 0) return [chosen];
      const result = [];
      for (let i = start; i <= items.length - size; i++) result.push(...combinations(items,size-1,i+1,[...chosen,items[i]]));
      return result;
    };
    const withWings = (body, ranks, count, pairs) => {
      const rest = [...cards].filter(([rank]) => !ranks.includes(rank));
      const wings = pairs ? rest.filter(([,cs]) => cs.length >= 2).map(([,cs]) => cs.slice(0,2)) :
        rest.flatMap(([,cs]) => cs.slice(0,2).map(c => [c]));
      for (const extra of combinations(wings, count)) add([...body,...extra.flat()]);
    };
    for (const [rank, cs] of cards) {
      for (let i = 1; i <= cs.length; i++) add(cs.slice(0,i));
      if (cs.length >= 3) {
        withWings(cs.slice(0,3),[rank],1,false);
        withWings(cs.slice(0,3),[rank],1,true);
      }
      if (cs.length === 4 && (!previous || previous.type === 'fourOne')) withWings(cs,[rank],2,false);
      if (cs.length === 4 && (!previous || previous.type === 'fourPair')) withWings(cs,[rank],2,true);
      if (rank >= 15) continue;
      for (const size of [1,2,3]) {
        const body = [], ranks = [];
        for (let next = rank; next < 15 && (cards.get(next)?.length || 0) >= size; next++) {
          ranks.push(next); body.push(...cards.get(next).slice(0,size));
          if (ranks.length < [0,5,3,2][size]) continue;
          add([...body]);
          if (size !== 3 || ranks.length > 5) continue;
          if (!previous || (previous.type === 'planeOne' && previous.span === ranks.length)) withWings(body,ranks,ranks.length,false);
          if (!previous || (previous.type === 'planePair' && previous.span === ranks.length)) withWings(body,ranks,ranks.length,true);
        }
      }
    }
    if (cards.has(16) && cards.has(17)) add([52,53]);
    add(hand.slice());
    const choices = pool.flatMap(cs => combos(cs).filter(c => beats(c,previous)).map(c => ({cs,c})))
      .sort((a,b) => {
        if (a.cs.length === hand.length) return b.cs.length === hand.length ? 0 : -1;
        if (b.cs.length === hand.length) return 1;
        const power = x => x.c.type === 'rocket' ? 2 : x.c.type === 'bomb' ? 1 : 0;
        return power(a)-power(b) || (previous ? 0 : b.cs.length-a.cs.length) || a.c.rank-b.c.rank;
      });
    const unique = new Map();
    for (const {cs} of choices) {
      const key = cs.map(rankOf).sort(byNumber).join(',');
      if (!unique.has(key)) unique.set(key, cs);
    }
    return [...unique.values()];
  }
  function findPlay(hand, previous) {
    return suggestions(hand, previous)[0] || [];
  }
  function newLandlord() {
    const deck = shuffle(Array.from({length:54}, (_,i) => i));
    return {hands:Array.from({length:3},() => deck.splice(0,17).sort(byNumber)),bottom:deck,
      phase:'bid',turn:Math.floor(Math.random()*3),bid:0,bidder:null,passes:0,multiplier:1,log:'竞叫地主'};
  }
  function bid(game, points) {
    if (points) {game.bid = points; game.bidder = game.turn; game.passes = 0;}
    else game.passes++;
    game.log = seatName(game.turn) + (points ? '叫 '+points+' 分' : '不叫');
    if (game.bid === 3 || (game.bid && game.passes === 2)) {
      game.turn = game.landlord = game.bidder;
      game.hands[game.turn].push(...game.bottom);
      game.hands[game.turn].sort(byNumber);
      game.multiplier = game.bid;
      game.phase = 'play';
      game.passes = 0;
      game.log = seatName(game.turn) + '成为地主，先出牌';
    } else if (!game.bid && game.passes === 3) {
      Object.assign(game,newLandlord());
      game.log = '无人叫分，已重新发牌';
    } else game.turn = (game.turn+1)%3;
  }
  function playCards(game, cards) {
    const hand = game.hands[game.turn];
    if (!cards.length) {
      if (!game.last) return false;
      game.log = seatName(game.turn) + ' 不出';
      if (++game.passes === 2) {delete game.last; game.passes = 0;}
    } else {
      if (new Set(cards).size !== cards.length || cards.some(c => !hand.includes(c))) return false;
      const combo = combos(cards).find(c => beats(c,game.last?.combo));
      if (!combo) return false;
      removeTiles(hand,cards);
      game.last = {seat:game.turn,cards,combo};
      game.passes = 0;
      if (combo.type === 'bomb' || combo.type === 'rocket') game.multiplier *= 2;
      game.log = seatName(game.turn) + ' 出 ' + typeNames[combo.type];
      if (!hand.length) {
        game.winner = game.turn;
        const unit = game.multiplier;
        const sign = game.winner===game.landlord ? 1 : -1;
        const delta = game.hands.map((_,i)=>sign*unit*(i===game.landlord?2:-1));
        game.score = {delta,unit,bid:game.bid,doubles:Math.log2(unit/game.bid)};
        game.phase = 'over';
        game.log = (game.winner === game.landlord ? '地主' : '农民') + '获胜 · ' + game.multiplier + ' 倍';
        return true;
      }
    }
    game.turn = (game.turn+1)%3;
    return true;
  }
  return {tileName,canHu,newMahjong,drawTile,handOptions,claimOptions,dropTile,claim,seatName,mahNames,useHandOption,discardIndex,
    rankOf,cardName,typeNames,combos,beats,findPlay,suggestions,newLandlord,bid,playCards};
})();
if (typeof module !== 'undefined') module.exports = tabletop;
