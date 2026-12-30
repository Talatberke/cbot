// Board discovery stays inside the current page and same-origin frames.
// The extension API can expose a board's closed shadow root when available.
function shadowOf(el:Element):ShadowRoot|null {
  if(el.shadowRoot) return el.shadowRoot;
  if(!el.localName.includes('-')) return null;
  try {
    const api=(globalThis as unknown as {chrome?:{dom?:{openOrClosedShadowRoot?:(e:Element)=>ShadowRoot|null}}}).chrome?.dom;
    return api?.openOrClosedShadowRoot?.(el) ?? null;
  } catch { return null; }
}
export function queryBoardDom(root:ParentNode,selector:string):Element[] {
  const found:Element[]=[], seen=new Set<ParentNode>();
  function walk(scope:ParentNode) {
    if(seen.has(scope)) return;
    seen.add(scope);
    found.push(...scope.querySelectorAll(selector));
    if((scope as Node).nodeType===1) {
      const shadow=shadowOf(scope as Element);
      if(shadow) walk(shadow);
    }
    for(const el of scope.querySelectorAll('*')) {
      const shadow=shadowOf(el);
      if(shadow) walk(shadow);
      if(el.localName==='iframe') {
        try { const doc=(el as HTMLIFrameElement).contentDocument; if(doc) walk(doc); } catch { /* Cross-origin frames are inaccessible. */ }
      }
    }
  }
  walk(root);
  return found;
}
export const PIECE_SELECTOR='.piece, piece, [data-piece], [data-square], [data-testid*="piece" i], [class*="chess-piece" i], [class*="piece-" i]';
export const BOARD_SELECTOR='wc-chess-board, chess-board, #board, #board-single, #board-play-computer, [data-board], [data-testid*="chessboard" i], [data-testid*="chess-board" i], .board-layout-chessboard, .chessboard, .board';
export function isCanvasBoard(el:Element):boolean {
  const hasCanvas=!!el.querySelector('canvas') || queryBoardDom(el,'canvas').length>0;
  if(!hasCanvas) return false;
  return el.matches('.board-webgl-2d, wc-chess-board#board-play-computer') || !boardPieces(el).length;
}
export function boardPieces(board:Element):Element[] {
  const direct=[...board.querySelectorAll(PIECE_SELECTOR)];
  return direct.length ? direct : queryBoardDom(board,PIECE_SELECTOR);
}
export interface BoardDiscovery { board:Element|null; candidates:number; pieces:number }
export function discoverBoard(root:ParentNode):BoardDiscovery {
  const direct=[...root.querySelectorAll(BOARD_SELECTOR)];
  const first=selectBoard(direct);
  if(first.board) return first;
  const candidates=queryBoardDom(root,BOARD_SELECTOR);
  const deep=selectBoard(candidates);
  if(deep.board) return deep;
  return selectBoard([...candidates,...pieceContainers(root)]);
}
function selectBoard(candidates:Element[]):BoardDiscovery {
  // Prefer a square inner board when a custom-element host has no layout box.
  let count=0;
  for(const el of candidates) {
    const pieces=boardPieces(el);
    count=Math.max(count,pieces.length);
    const r=el.getBoundingClientRect();
    const recognizable=pieces.filter(p=>[...p.classList].some(c=>/^[wb][prnbqk]$/.test(c)) || p.hasAttribute('data-piece'));
    if((recognizable.length>=2 || isCanvasBoard(el)) && r.width>=80 && r.height>=80 && Math.abs(r.width/r.height-1)<.12) {
      return {board:el,candidates:candidates.length,pieces:pieces.length};
    }
  }
  return {board:null,candidates:candidates.length,pieces:count};
}

// Some layouts use an unnamed board wrapper. Walk upward from recognizable
// chess pieces to find their square container.
function pieceContainers(root:ParentNode):Element[] {
  const parents=new Set<Element>();
  for(const piece of queryBoardDom(root,PIECE_SELECTOR)) {
    const cls=[...piece.classList];
    if(!cls.some(c=>/^[wb][prnbqk]$/.test(c)) && !piece.hasAttribute('data-piece')) continue;
    let parent:Element|null=piece.parentElement;
    for(let depth=0;parent && depth<6;depth++) {
      const rect=parent.getBoundingClientRect();
      if(rect.width>=80 && rect.height>=80 && Math.abs(rect.width/rect.height-1)<.08) parents.add(parent);
      const rootNode=parent.getRootNode();
      parent=parent.parentElement ?? ((rootNode as ShadowRoot).host || null);
    }
  }
  return [...parents];
}

export function viewportRect(el:Element):DOMRect {
  let r=el.getBoundingClientRect();
  let view=el.ownerDocument.defaultView;
  while(view && view!==window) {
    let frame:Element|null;
    try { frame=view.frameElement; } catch { break; }
    if(!frame) break;
    const f=frame.getBoundingClientRect(), html=frame as HTMLElement;
    const sx=f.width/(html.offsetWidth || f.width || 1), sy=f.height/(html.offsetHeight || f.height || 1);
    r=new DOMRect(f.left+(r.left+html.clientLeft)*sx,f.top+(r.top+html.clientTop)*sy,r.width*sx,r.height*sy);
    view=frame.ownerDocument.defaultView;
  }
  return r;
}
