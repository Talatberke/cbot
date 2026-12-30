const symbols:Record<string,string>={
  '♔':'K','♚':'K','♕':'Q','♛':'Q','♖':'R','♜':'R',
  '♗':'B','♝':'B','♘':'N','♞':'N','♙':'','♟':''
};
const letters:Record<string,string>={king:'K',queen:'Q',rook:'R',bishop:'B',knight:'N',pawn:''};

export function normalizeSan(text:string):string|null {
  const san=text.replace(/[♔-♟]/g,c=>symbols[c] ?? '')
    .replace(/^\s*\d+\.+\s*/,'').replace(/\s*e\.p\.?\s*$/i,'')
    .replace(/\$\d+|[!?]/g,'').replace(/[–—]/g,'-')
    .replace(/0/g,'O').replace(/\s/g,'');
  return /^(?:O-O(?:-O)?|[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](?:=[QRBN])?)[+#]?$/.test(san)?san:null;
}

export function moveNodeSan(node:Element):string|null {
  const explicit=node.getAttribute('data-san');
  if(explicit) return normalizeSan(explicit);
  let text='';
  function visit(part:Node) {
    if(part.nodeType===3) {text+=part.textContent ?? '';return;}
    if(part.nodeType!==1) return;
    const el=part as Element, cls=el.getAttribute('class') ?? '';
    if(/icon-font-chess|figurine|move-piece/i.test(cls)) {
      const name=Object.keys(letters).find(k=>new RegExp('\\b'+k+'\\b','i').test(cls));
      if(name) {text+=letters[name];return;}
      // An unrecognised piece icon must not silently become a pawn move.
      text+='~';return;
    }
    for(const child of el.childNodes) visit(child);
  }
  visit(node);
  return normalizeSan(text);
}

const MOVE_LIST_SELECTOR='wc-simple-move-list, wc-move-list, wc-vertical-move-list, wc-horizontal-move-list, [data-testid*="move-list" i], [class*="move-list" i], [class*="moveList" i], #move-list';
function findMoveList(root:ParentNode):Element|undefined {
  return root.querySelector(MOVE_LIST_SELECTOR) ?? queryBoardDom(root,MOVE_LIST_SELECTOR)[0];
}
export function hasMoveList(root:ParentNode):boolean {
  return !!findMoveList(root);
}
export function readMoves(root:ParentNode):string[]|undefined {
  const list=findMoveList(root);
  if(!list) return undefined;
  const direct=[...list.querySelectorAll('.node')];
  let nodes=(direct.length?direct:queryBoardDom(list,'.node')).filter(el=>{
    const data=el.getAttribute('data-node');
    return !data || !/^\d+-\d+$/.test(data) || data.startsWith('0-');
  });
  if(!nodes.length) return undefined;
  const indices=nodes.map(el=>{
    const ply=el.getAttribute('data-ply'), node=el.getAttribute('data-node');
    return ply && /^\d+$/.test(ply)?Number(ply):node && /^0-\d+$/.test(node)?Number(node.slice(2)):null;
  });
  if(indices.every((n):n is number=>n!==null)) {
    if(new Set(indices).size!==indices.length) return undefined;
    nodes=nodes.map((el,i)=>({el,index:indices[i]})).sort((a,b)=>a.index-b.index).map(x=>x.el);
  }
  const moves=nodes.map(moveNodeSan);
  return moves.every((m):m is string=>m!==null)?moves:undefined;
}
import { queryBoardDom } from './dom';
