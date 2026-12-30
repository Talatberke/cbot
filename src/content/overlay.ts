import { Chess } from 'chess.js';
import { squareCenter } from './board';
import { viewportRect } from './dom';
import type { AnalysisResult } from '../engine/worker';
const NS='http://www.w3.org/2000/svg';
function svgEl<K extends keyof SVGElementTagNameMap>(tag:K, attrs:Record<string,string>):SVGElementTagNameMap[K] {
  const el=document.createElementNS(NS,tag);
  for(const [k,v] of Object.entries(attrs)) el.setAttribute(k,v);
  return el;
}
export interface OverlayOptions { alternatives:boolean; arrowStyle:'solid'|'thin'; console:boolean }
export class Overlay {
  private root:HTMLDivElement;
  private svg:SVGSVGElement;
  private info:HTMLDivElement;
  private observer:ResizeObserver;
  private update=()=>this.align();
  constructor(private board:Element) {
    this.root=document.createElement('div');
    this.root.setAttribute('data-cbot-overlay','');
    Object.assign(this.root.style,{position:'fixed',pointerEvents:'none',zIndex:'2147483646',boxSizing:'border-box',border:'2px solid #35E4ED',boxShadow:'0 0 8px #35E4ED88'});
    this.svg=svgEl('svg',{viewBox:'0 0 8 8',preserveAspectRatio:'none','aria-hidden':'true'});
    Object.assign(this.svg.style,{position:'absolute',inset:'0',width:'100%',height:'100%',overflow:'visible'});
    this.info=document.createElement('div');
    Object.assign(this.info.style,{position:'absolute',left:'8px',top:'8px',background:'#101820df',color:'#fff',font:'600 12px/1.5 system-ui',padding:'6px 10px',borderRadius:'5px',border:'1px solid #35E4ED77',whiteSpace:'pre-line'});
    this.root.append(this.svg,this.info); document.body.append(this.root);
    this.observer=new ResizeObserver(this.update); this.observer.observe(board);
    window.addEventListener('scroll',this.update,true); window.addEventListener('resize',this.update);
    this.align();
  }
  private align() {
    const r=viewportRect(this.board);
    Object.assign(this.root.style,{left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px',display:r.width&&r.height?'block':'none'});
  }
  draw(fen:string, flipped:boolean, result:AnalysisResult, options:OverlayOptions) {
    this.svg.replaceChildren();
    const best=result.bestmove; if(!best) return;
    const game=new Chess(fen);
    const drawArrow=(uci:string,color:string,opacity:number,width:number)=>{
      const [x1,y1]=squareCenter(uci.slice(0,2),flipped), [x2,y2]=squareCenter(uci.slice(2,4),flipped);
      const dx=x2-x1,dy=y2-y1,len=Math.hypot(dx,dy); if(!len) return;
      const ux=dx/len,uy=dy/len,ex=x2-ux*.18,ey=y2-uy*.18;
      this.svg.append(svgEl('line',{x1:String(x1),y1:String(y1),x2:String(ex-ux*.23),y2:String(ey-uy*.23),stroke:color,'stroke-width':String(width),'stroke-linecap':'round',opacity:String(opacity)}));
      const bx=ex-ux*.40,by=ey-uy*.40;
      this.svg.append(svgEl('polygon',{points:`${ex},${ey} ${bx-uy*.23},${by+ux*.23} ${bx+uy*.23},${by-ux*.23}`,fill:color,opacity:String(opacity)}));
    };
    if(options.alternatives) for(const line of [...result.lines].reverse()) {
      if(line.multipv>1 && line.pv[0]!==best) drawArrow(line.pv[0],'#35E4ED',.65,.10);
    }
    const [fx,fy]=squareCenter(best.slice(0,2),flipped),[tx,ty]=squareCenter(best.slice(2,4),flipped);
    this.svg.append(svgEl('rect',{x:String(fx-.48),y:String(fy-.48),width:'.96',height:'.96',fill:'#00FF52',opacity:'.30'}));
    this.svg.append(svgEl('rect',{x:String(tx-.46),y:String(ty-.46),width:'.92',height:'.92',fill:'none',stroke:'#00FF52','stroke-width':'.07'}));
    drawArrow(best,'#00FF52',.88,options.arrowStyle==='thin'?.11:.19);
    const piece=game.get(best.slice(0,2) as Parameters<Chess['get']>[0]);
    const names:Record<string,string>={p:'PAWN',n:'KNIGHT',b:'BISHOP',r:'ROOK',q:'QUEEN',k:'KING'};
    const score=result.lines[0]?.score;
    const evaluation=score?.mate!==undefined?'M'+score.mate:score?.cp!==undefined?(score.cp>=0?'+':'')+(score.cp/100).toFixed(2):'—';
    this.info.textContent=`BEST MOVE\n${names[piece?.type ?? ''] ?? 'MOVE'} ${best.slice(0,2)} → ${best.slice(2,4)}\nDeğerlendirme ${evaluation}`;
    if(options.console) this.info.textContent+='\nAnaliz tamamlandı · Çizim yenilendi';
    const cp=score?.cp ?? (score?.mate ? Math.sign(score.mate)*1000 : 0);
    const whiteCp=game.turn()==='w'?cp:-cp;
    const fraction=1/(1+Math.exp(-whiteCp/180));
    this.svg.append(svgEl('rect',{x:'0',y:'7.90',width:'8',height:'.10',fill:'#17212b'}));
    this.svg.append(svgEl('rect',{x:'0',y:'7.90',width:String(8*fraction),height:'.10',fill:'#fff'}));
    this.align();
  }
  destroy() {
    this.observer.disconnect(); window.removeEventListener('scroll',this.update,true); window.removeEventListener('resize',this.update); this.root.remove();
  }
}
