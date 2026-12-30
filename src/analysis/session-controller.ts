import { Chess } from 'chess.js';
import type { AnalysisOptions, AnalysisResult } from '../engine/worker';
import type { SessionKind } from '../content/mode-guard';
import { sessionAccess } from '../content/human-session';
export interface AnalysisService {
  analyze(fen:string, options:AnalysisOptions):Promise<AnalysisResult>;
  cancel():void;
}
export class SessionController {
  private generation=0;
  constructor(private engine:AnalysisService) {}
  cancel() { this.generation++; this.engine.cancel(); }
  async analyze(kind:SessionKind, fen:string, depth:number):Promise<AnalysisResult|null> {
    this.cancel();
    if(!sessionAccess(kind).allowAnalysis) return null;
    let game:Chess;
    try { game=new Chess(fen); } catch { return null; }
    if(game.isGameOver()) return null;
    const generation=this.generation;
    try {
      const result=await this.engine.analyze(fen,{depth,multipv:3,timeoutMs:15000});
      if(generation!==this.generation) return null;
      const legal=new Set(game.moves({verbose:true}).map(m=>m.from+m.to+(m.promotion??'')));
      if(!result.bestmove || !legal.has(result.bestmove)) return null;
      return {...result,lines:result.lines.filter(l=>legal.has(l.pv[0]))};
    } catch { return null; }
  }
}

