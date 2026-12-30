import { Chess } from 'chess.js';
import type { BoardSnapshot } from './board';

// Chess.com's WebGL board draws pieces into a canvas. Its visible Opening
// Explorer link carries the current move sequence and orientation.
export function parseExplorerPosition(href:string):BoardSnapshot|null {
  try {
    const url=new URL(href,'https://www.chess.com');
    if(url.origin!=='https://www.chess.com' || url.pathname.replace(/\/$/,'')!=='/analysis/explorer') return null;
    const raw=url.searchParams.get('moveList'), plyText=url.searchParams.get('ply'), color=url.searchParams.get('color');
    if(!raw || !plyText || !/^\d+$/.test(plyText) || (color!=='white' && color!=='black')) return null;
    const moves=raw.trim().split(/\s+/);
    const ply=Number(plyText);
    if(ply!==moves.length || ply<1 || ply>300) return null;
    const game=new Chess();
    for(const move of moves) {
      if(!/^(?:O-O(?:-O)?|[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](?:=[QRBN])?)[+#]?$/.test(move)) return null;
      game.move(move);
    }
    return {fen:game.fen(),flipped:color==='black'};
  } catch { return null; }
}

export function positionFromMoves(moves:string[]|undefined):string|null {
  if(!moves?.length || moves.length>300) return null;
  const game=new Chess();
  try { for(const move of moves) game.move(move); } catch { return null; }
  return game.fen();
}

export function readExplorerOrientation(doc:Document):boolean|null {
  const values:{ply:number;flipped:boolean}[]=[];
  for(const link of doc.querySelectorAll<HTMLAnchorElement>('a[href*="moveList"]')) {
    try {
      const url=new URL(link.href,'https://www.chess.com');
      if(url.origin!=='https://www.chess.com' || url.pathname.replace(/\/$/,'')!=='/analysis/explorer') continue;
      const color=url.searchParams.get('color');
      if(color!=='white' && color!=='black') continue;
      const ply=Number(url.searchParams.get('ply'));
      values.push({ply:Number.isFinite(ply)?ply:0,flipped:color==='black'});
    } catch { continue; }
  }
  if(!values.length) return null;
  const maxPly=Math.max(...values.map(v=>v.ply));
  const flipped=new Set(values.filter(v=>v.ply===maxPly).map(v=>v.flipped));
  return flipped.size===1?[...flipped][0]:null;
}

export function readExplorerPosition(doc:Document):BoardSnapshot|null {
  const matches=new Map<string,BoardSnapshot>();
  for(const link of doc.querySelectorAll<HTMLAnchorElement>('a[href*="moveList"]')) {
    const snapshot=parseExplorerPosition(link.href);
    if(snapshot) matches.set(snapshot.fen+'|'+snapshot.flipped,snapshot);
  }
  return matches.size===1?[...matches.values()][0]:null;
}
export function explorerMoves(doc:Document):string[]|undefined {
  const snapshot=readExplorerPosition(doc);
  if(!snapshot) return undefined;
  for(const link of doc.querySelectorAll<HTMLAnchorElement>('a[href*="moveList"]')) {
    const parsed=parseExplorerPosition(link.href);
    if(parsed?.fen===snapshot.fen && parsed.flipped===snapshot.flipped)
      return new URL(link.href).searchParams.get('moveList')!.trim().split(/\s+/);
  }
  return undefined;
}
