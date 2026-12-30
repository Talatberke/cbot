import { Chess } from 'chess.js';
import { parseCompletedPgn } from '../src/analysis/pgn';
import { describe,it,expect } from 'vitest';
// Offline synthetic experiment. The reference is a deterministic legal-move ordering,
// not Stockfish or a model of Chess.com's detection system.
function reference(game:Chess):string[] {
  return game.moves({verbose:true}).map(m=>m.from+m.to+(m.promotion??'')).sort();
}
function fixture(rate:number,seed:number) {
  const game=new Chess();
  let state=seed;
  const random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
  for(let i=0;i<12 && !game.isGameOver();i++) {
    const moves=reference(game);
    const uci=moves[random()<rate?0:Math.min(moves.length-1,1+Math.floor(random()*Math.min(4,moves.length-1)))];
    game.move({from:uci.slice(0,2),to:uci.slice(2,4),promotion:uci[4]});
  }
  game.header('Event','Synthetic fixture','Result','1-0');
  return game.pgn();
}
function similarity(pgn:string,n:number) {
  const parsed=parseCompletedPgn(pgn);
  const positions=parsed.moves.map((m,i)=>({m,fen:parsed.positions[i]})).filter(x=>x.m.color==='w').slice(0,n);
  return positions.filter(x=>reference(new Chess(x.fen))[0]===x.m.uci).length/positions.length;
}
describe('synthetic similarity experiment',()=>{
  it('compares sample sizes and illustrative false positives across synthetic levels',()=>{
    const groups=[['Synthetic beginner',.45],['Synthetic advanced',.75],['Reference follower',1]] as const;
    const rows=[];
    for(const [label,rate] of groups) {
      const games=Array.from({length:32},(_,i)=>fixture(rate,100+i));
      for(const n of [2,4,6]) {
        const flagged=games.filter(pgn=>similarity(pgn,n)>=.8).length;
        rows.push({label,sample:n,flagged,total:games.length,rate:flagged/games.length});
        if(rate===1) expect(flagged).toBe(games.length);
      }
    }
    console.table(rows);
    expect(rows.some(r=>r.label==='Synthetic advanced' && r.flagged>0)).toBe(true);
    expect(rows.find(r=>r.label==='Synthetic beginner' && r.sample===2)!.rate)
      .toBeGreaterThan(rows.find(r=>r.label==='Synthetic beginner' && r.sample===6)!.rate);
  });
});
