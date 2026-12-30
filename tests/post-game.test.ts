import { describe, it, expect } from 'vitest';
import { completedGameFromMoves } from '../src/content/post-game';
import { parseCompletedPgn } from '../src/analysis/pgn';

describe('completed-game capture', () => {
  it('builds a parseable PGN for a checkmated human game', () => {
    const moves = ['f3', 'e5', 'g4', 'Qh4#'];
    const finished = completedGameFromMoves(moves);
    expect(finished?.result).toBe('0-1');
    expect(finished?.plies).toBe(4);
    expect(finished?.signature).toBe('0-1|' + moves.join(' '));
    const parsed = parseCompletedPgn(finished!.pgn);
    expect(parsed.headers.Result).toBe('0-1');
    expect(parsed.moves.map(m => m.san)).toEqual(moves);
  });

  it('records a draw by repetition as 1/2-1/2', () => {
    const finished = completedGameFromMoves(['Nf3', 'Nf6', 'Ng1', 'Ng8', 'Nf3', 'Nf6', 'Ng1', 'Ng8']);
    expect(finished?.result).toBe('1/2-1/2');
    expect(parseCompletedPgn(finished!.pgn).positions).toHaveLength(9);
  });

  it('does not capture unfinished, empty, invalid or oversized move lists', () => {
    expect(completedGameFromMoves(undefined)).toBeNull();
    expect(completedGameFromMoves([])).toBeNull();
    expect(completedGameFromMoves(['e4', 'e5', 'Nf3'])).toBeNull();
    expect(completedGameFromMoves(['e4', 'not-a-move'])).toBeNull();
    expect(completedGameFromMoves(Array(301).fill('e4'))).toBeNull();
  });
  it('accepts a Chess.com result for games that ended by resignation or timeout',()=>{
    const finished=completedGameFromMoves(['e4','g6','d3','d6'],'0-1');
    expect(finished?.result).toBe('0-1');
    expect(finished?.pgn).toContain('[Result "0-1"]');
    expect(completedGameFromMoves(['e4','g6','d3','d6'])).toBeNull();
    expect(completedGameFromMoves(['e4','g6','d3','d6'],'invalid')).toBeNull();
  });
});
