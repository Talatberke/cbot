import { describe,it,expect } from 'vitest';
import { Chess } from 'chess.js';
import { parseExplorerPosition, positionFromMoves, readExplorerOrientation } from '../src/content/canvas-board';
const moves='e4 e5 Nf3 d6 d4 Nc6 Be2 Nxd4 Bf1 Nc6 a3 Nf6 Bd3 Be6 Bf4 g5 Bd2 b5 Qc1';
function link(list=moves,ply='19',color='black',origin='https://www.chess.com') {
  const u=new URL('/analysis/explorer',origin);
  u.search=new URLSearchParams({moveList:list,ply,color}).toString();
  return u.href;
}
describe('WebGL explorer position',()=>{
  it('reconstructs the observed bot position and orientation',()=>{
    const game=new Chess();
    for(const move of moves.split(' ')) game.move(move);
    expect(parseExplorerPosition(link())).toEqual({fen:game.fen(),flipped:true});
  });
  it('rejects historical, invalid and foreign links',()=>{
    expect(parseExplorerPosition(link(moves,'18'))).toBeNull();
    expect(parseExplorerPosition(link('e5','1'))).toBeNull();
    expect(parseExplorerPosition(link(moves,'19','black','https://example.org'))).toBeNull();
    expect(parseExplorerPosition(link(moves,'19','unknown'))).toBeNull();
  });
  it('reconstructs the current canvas position from the visible move list',()=>{
    const game=new Chess();
    for(const move of moves.split(' ')) game.move(move);
    expect(positionFromMoves(moves.split(' '))).toBe(game.fen());
    expect(positionFromMoves(undefined)).toBeNull();
    expect(positionFromMoves(['e4','not-a-move'])).toBeNull();
  });
  it('prefers orientation from the current ply and rejects conflicts',()=>{
    const doc=(links:string[])=>({querySelectorAll:()=>links.map(href=>({href}))}) as unknown as Document;
    expect(readExplorerOrientation(doc([link(moves,'18','black'),link(moves,'19','white')]))).toBe(false);
    expect(readExplorerOrientation(doc([link(moves,'19','black'),link(moves,'19','white')]))).toBeNull();
    expect(readExplorerOrientation(doc(['https://example.org/analysis/explorer?ply=19&color=black']))).toBeNull();
  });
});
