import { Chess } from 'chess.js';
import { readMoves } from './move-list';
import { explorerMoves } from './canvas-board';

export interface CompletedGame {
  pgn: string;
  result: string;
  signature: string;
  plies: number;
}

export function completedGameFromMoves(moves: string[] | undefined, declaredResult?:string): CompletedGame | null {
  if (!moves?.length || moves.length > 300) return null;
  const game = new Chess();
  try { for (const san of moves) game.move(san); } catch { return null; }
  if(declaredResult!==undefined && !['1-0','0-1','1/2-1/2'].includes(declaredResult)) return null;
  if (!game.isGameOver() && !declaredResult) return null;
  const result = declaredResult ?? (game.isCheckmate() ? (game.turn() === 'w' ? '0-1' : '1-0') : '1/2-1/2');
  game.header('Result', result);
  return { pgn: game.pgn(), result, signature: result + '|' + moves.join(' '), plies: moves.length };
}

function declaredResult(doc:Document):string|undefined {
  const selectors='.game-over-header-component, [data-cy*="game-over"], [data-testid*="game-over"], [class*="game-over"], h1, h2, [role="heading"]';
  for(const element of doc.querySelectorAll(selectors)) {
    const text=(element.textContent ?? '').replace(/\s+/g,' ').trim();
    if(/^(?:white|beyaz)\s+(?:won|wins|kazandı)(?:\s|$)/i.test(text)) return '1-0';
    if(/^(?:black|siyah)\s+(?:won|wins|kazandı)(?:\s|$)/i.test(text)) return '0-1';
    if(/^(?:draw|drawn|berabere)(?:\s|$)/i.test(text)) return '1/2-1/2';
  }
  return undefined;
}

export function readCompletedGame(doc: Document): CompletedGame | null {
  return completedGameFromMoves(readMoves(doc) ?? explorerMoves(doc),declaredResult(doc));
}
