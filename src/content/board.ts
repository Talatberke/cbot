import { Chess, validateFen } from 'chess.js';
import { boardPieces, isCanvasBoard, queryBoardDom } from './dom';
import { positionFromMoves, readExplorerOrientation, readExplorerPosition } from './canvas-board';
import { hasMoveList } from './move-list';
export type Placement = Map<string, string>;
export interface BoardSnapshot { fen: string; flipped: boolean }
export function placementFromClasses(classes: Iterable<string>): [string,string] | null {
  const list = [...classes];
  const piece = list.find(c => /^[wb][prnbqk]$/.test(c));
  const square = list.find(c => /^square-[1-8][1-8]$/.test(c))
    ?? list.find(c => /^square-[a-h][1-8]$/.test(c));
  if (!piece || !square) return null;
  if(square.startsWith('square-') && /^[a-h][1-8]$/.test(square.slice(7))) return [square.slice(7), piece[0] === 'w' ? piece[1].toUpperCase() : piece[1]];
  return [String.fromCharCode(96 + Number(square[7])) + square[8], piece[0] === 'w' ? piece[1].toUpperCase() : piece[1]];
}
function pieceEntry(el:Element):[string,string]|null {
  const entry=placementFromClasses(el.classList);
  if(entry) return entry;
  const piece=el.getAttribute('data-piece')?.toLowerCase();
  let square=el.getAttribute('data-square')?.toLowerCase();
  if(!square) {
    const squareClass=[...el.classList].find(c=>/^square-[a-h][1-8]$/.test(c));
    if(squareClass) square=squareClass.slice(7);
  }
  if(piece && /^[wb][prnbqk]$/.test(piece) && square && /^[a-h][1-8]$/.test(square))
    return [square,piece[0]==='w'?piece[1].toUpperCase():piece[1]];
  if(!square) return null;
  const color=el.getAttribute('data-color')?.toLowerCase();
  const type=el.getAttribute('data-type')?.toLowerCase();
  const classNames=[...el.classList].map(c=>c.toLowerCase());
  const normalizedColor= color==='black'||classNames.includes('black')||classNames.includes('bp')?'b'
    :color==='white'||classNames.includes('white')||classNames.includes('wp')?'w':null;
  const pieceName=type || classNames.find(c=>/^(king|queen|rook|bishop|knight|pawn)$/.test(c));
  const pieceType=pieceName==='king'||classNames.includes('bk')||classNames.includes('wk')?'k'
    :pieceName==='queen'||classNames.includes('bq')||classNames.includes('wq')?'q'
    :pieceName==='rook'||classNames.includes('br')||classNames.includes('wr')?'r'
    :pieceName==='bishop'||classNames.includes('bb')||classNames.includes('wb')?'b'
    :pieceName==='knight'||classNames.includes('bn')||classNames.includes('wn')?'n'
    :pieceName==='pawn'||classNames.includes('bp')||classNames.includes('wp')?'p':null;
  if(!normalizedColor || !pieceType) return null;
  return [square,normalizedColor==='w'?pieceType.toUpperCase():pieceType];
}
export function placementFen(pieces: Placement): string | null {
  if (pieces.size !== 32 && pieces.size > 32 || pieces.size < 2) return null;
  const rows: string[] = [];
  for (let rank=8;rank>=1;rank--) {
    let row='', empty=0;
    for (let file=0;file<8;file++) {
      const p=pieces.get(String.fromCharCode(97+file)+rank);
      if (p) {
        if (!/^[prnbqkPRNBQK]$/.test(p)) return null;
        if (empty) { row+=empty; empty=0; }
        row+=p;
      } else empty++;
    }
    if (empty) row+=empty;
    rows.push(row);
  }
  return rows.join('/');
}
export function recoverFen(placement: string, previous?: string, sanMoves?: string[]): string | null {
  if (sanMoves) {
    try {
      const game = new Chess();
      for (const san of sanMoves) game.move(san);
      if (game.fen().split(' ')[0] === placement) return game.fen();
    } catch { /* Incomplete move lists cannot establish state. */ }
    // Some move lists omit the piece glyph from textContent. For short
    // histories, reconcile all legal interpretations against the visible board.
    if (sanMoves.length <= 12) {
      let states=[new Chess().fen()];
      for (const token of sanMoves) {
        const next=new Set<string>();
        const clean=(s:string)=>s.replace(/[+#]$/,'');
        for (const fen of states) {
          const game=new Chess(fen);
          for (const move of game.moves({verbose:true})) {
            const san=clean(move.san), wanted=clean(token);
            if (san!==wanted && san.replace(/^[KQRBN]/,'')!==wanted) continue;
            next.add(move.after);
            if (next.size>64) return null;
          }
        }
        states=[...next];
        if (!states.length) break;
      }
      const matches=states.filter(fen=>fen.split(' ')[0]===placement);
      if (matches.length===1) return matches[0];
    }
  }
  const start = new Chess();
  if (start.fen().split(' ')[0] === placement) return start.fen();
  if (!previous || !validateFen(previous).ok) return null;
  const game = new Chess(previous);
  if (game.fen().split(' ')[0] === placement) return game.fen();
  const matches = new Set<string>();
  // A DOM update can skip the bot reply. Recover only legal, unambiguous states.
  for (const first of game.moves({verbose:true})) {
    game.move(first);
    if (game.fen().split(' ')[0] === placement) matches.add(game.fen());
    for (const second of game.moves({verbose:true})) {
      game.move(second);
      if (game.fen().split(' ')[0] === placement) matches.add(game.fen());
      game.undo();
    }
    game.undo();
  }
  return matches.size === 1 ? [...matches][0] : null;
}
function orientationMarker(el:Element):boolean|null {
  if(el.classList.contains('flipped')) return true;
  if(el.getAttribute('data-orientation') === 'black') return true;
  if(el.getAttribute('data-orientation') === 'white') return false;
  if(el.getAttribute('data-flipped') === 'true') return true;
  if(el.getAttribute('data-flipped') === 'false') return false;
  if(el.hasAttribute('flipped')) return el.getAttribute('flipped') !== 'false';
  return null;
}
function parentElementOf(el:Element):Element|null {
  if(el.parentElement) return el.parentElement;
  const root=el.getRootNode() as ShadowRoot;
  return root.nodeType===11 && root.host ? root.host : null;
}
function declaredOrientation(element:Element):boolean|null {
  const own=orientationMarker(element);
  if(own!==null) return own;
  for(let parent=parentElementOf(element);parent;parent=parentElementOf(parent)) {
    const value=orientationMarker(parent);
    if(value!==null) return value;
  }
  for(const el of queryBoardDom(element,'.flipped, [flipped], [data-orientation], [data-flipped]')) {
    const value=orientationMarker(el);
    if(value!==null) return value;
  }
  return null;
}
function resolveOrientation(element:Element,inferred:boolean|null,fallback:boolean|null,...external:(boolean|null)[]):boolean|null {
  const values=[declaredOrientation(element),inferred,...external].filter((value):value is boolean=>value!==null);
  if(values.some(value=>value!==values[0])) return null;
  return values[0] ?? fallback;
}
function readCanvasSnapshot(element:Element,sanMoves?:string[],orientationFallback:boolean|null=null):BoardSnapshot|null {
  const doc=element.ownerDocument;
  const listPresent=hasMoveList(doc);
  const fen=positionFromMoves(sanMoves);
  const snapshot=readExplorerPosition(doc);
  const orientation=resolveOrientation(element,null,orientationFallback,snapshot?.flipped ?? null,readExplorerOrientation(doc));
  if(listPresent && !fen) return null;
  if(fen) {
    if(snapshot && snapshot.fen!==fen) return null;
    if(orientation===null) return null;
    return {fen,flipped:orientation};
  }
  if(!snapshot) return null;
  if(orientation===null) return null;
  return {fen:snapshot.fen,flipped:orientation};
}
export function readBoard(element: Element, previous?: string, sanMoves?: string[],orientationFallback:boolean|null=null): BoardSnapshot | null {
  if(isCanvasBoard(element)) return readCanvasSnapshot(element,sanMoves,orientationFallback);
  const pieces: Placement = new Map();
  const elements=boardPieces(element);
  for (const el of elements) {
    const entry=pieceEntry(el);
    if (!entry || pieces.has(entry[0])) return null;
    pieces.set(...entry);
  }
  const placement=placementFen(pieces);
  if (!placement) return null;
  const fen=recoverFen(placement, previous, sanMoves);
  if (!fen || !validateFen(fen).ok) return null;
  const declaredFlipped = declaredOrientation(element);
  // Some board versions put the orientation class on an internal wrapper.
  // Cross-check the rendered piece centers when their boxes are measurable.
  const bounds=element.getBoundingClientRect();
  let normal=0, reverse=0;
  if(bounds.width>0 && bounds.height>0) {
    for(const piece of elements) {
      const entry=pieceEntry(piece), r=piece.getBoundingClientRect();
      if(!entry || !r.width || !r.height) continue;
      const x=(r.left+r.width/2-bounds.left)*8/bounds.width;
      const y=(r.top+r.height/2-bounds.top)*8/bounds.height;
      const [nx,ny]=squareCenter(entry[0],false), [rx,ry]=squareCenter(entry[0],true);
      if(Math.hypot(x-nx,y-ny)<.35) normal++;
      if(Math.hypot(x-rx,y-ry)<.35) reverse++;
    }
  }
  const inferredFlipped=reverse>=2 && reverse>normal ? true : normal>=2 && normal>reverse ? false : null;
  const flipped=resolveOrientation(element,inferredFlipped,orientationFallback);
  if(flipped===null) return null;
  return {fen, flipped};
}
export function squareCenter(square: string, flipped: boolean): [number,number] {
  if (!/^[a-h][1-8]$/.test(square)) throw new Error('Invalid square');
  const x=square.charCodeAt(0)-97, y=8-Number(square[1]);
  return flipped ? [7-x+0.5,7-y+0.5] : [x+0.5,y+0.5];
}
