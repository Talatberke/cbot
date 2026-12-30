import { Chess } from 'chess.js';
import { describe,it,expect } from 'vitest';
import { placementFromClasses, recoverFen, squareCenter, placementFen } from '../src/content/board';
describe('board state', () => {
  it('reads piece classes and orientation', () => {
    expect(placementFromClasses(['piece','wn','square-43'])).toEqual(['d3','N']);
    expect(placementFromClasses(['piece','bp','square-d6'])).toEqual(['d6','p']);
    expect(squareCenter('d4',false)).toEqual([3.5,4.5]);
    expect(squareCenter('d4',true)).toEqual([4.5,3.5]);
    expect(placementFen(new Map())).toBeNull();
  });
  it.each([
    ['e4','a6','e5','d5','exd6'],
    ['e4','e5','Nf3','Nc6','Bc4','Nf6','O-O'],
    ['a4','h5','a5','h4','a6','h3','axb7','hxg2','bxa8=Q'],
  ])('recovers legal special move sequence %s', (...moves) => {
    const game=new Chess();
    for (const move of moves.slice(0,-1)) game.move(move);
    const before=game.fen();
    game.move(moves[moves.length-1]);
    expect(recoverFen(game.fen().split(' ')[0],before)).toBe(game.fen());
    expect(recoverFen(game.fen().split(' ')[0],undefined,moves)).toBe(game.fen());
  });
  it('refuses unverified midgame positions', () => {
    const game=new Chess(); game.move('e4');
    expect(recoverFen(game.fen().split(' ')[0])).toBeNull();
  });
  it('recovers a knight move when the figurine is absent from text',()=>{
    const game=new Chess();
    for(const san of ['Nf3','d6','d4']) game.move(san);
    const placement=game.fen().split(' ')[0];
    expect(recoverFen(placement,undefined,['f3','d6','d4'])).toBe(game.fen());
    expect(recoverFen(placement,undefined,['Nf3','d6','d4'])).toBe(game.fen());
  });
});
