import { validateFen } from 'chess.js';
import { parseInfo, moveFromBestmove, type EngineLine } from './uci';
export interface AnalysisResult { bestmove: string | null; lines: EngineLine[]; engine: string }
export interface AnalysisOptions { depth: number; multipv?: number; timeoutMs?: number; signal?: AbortSignal }
export interface WorkerPort {
  postMessage(message: string): void;
  terminate(): void;
  onmessage: ((event: {data: unknown})=>void) | null;
  onerror: ((event: unknown)=>void) | null;
}
export class UciEngine {
  private active: AbortController | null = null;
  constructor(private factory: ()=>WorkerPort) {}
  cancel(): void { this.active?.abort(); this.active=null; }
  async analyze(fen: string, options: AnalysisOptions): Promise<AnalysisResult> {
    if (!validateFen(fen).ok) throw new Error('Geçersiz FEN');
    if (options.signal?.aborted) throw new DOMException('İptal edildi','AbortError');
    this.cancel();
    const controller=new AbortController(); this.active=controller;
    const abort=()=>controller.abort();
    options.signal?.addEventListener('abort',abort,{once:true});
    try {
      return await new Promise<AnalysisResult>((resolve,reject)=>{
        const worker=this.factory();
        let phase: 'uci'|'ready'|'search'='uci', engine='Stockfish', settled=false;
        const lines=new Map<number,EngineLine>();
        const finish=(error?: Error, result?: AnalysisResult)=>{
          if(settled) return; settled=true;
          clearTimeout(timer); controller.signal.removeEventListener('abort',onAbort);
          worker.terminate();
          if(error) reject(error); else resolve(result!);
        };
        const onAbort=()=>finish(new DOMException('İptal edildi','AbortError'));
        const timer=setTimeout(()=>finish(new Error('Motor zaman aşımı')), Math.max(100,options.timeoutMs ?? 15000));
        controller.signal.addEventListener('abort',onAbort,{once:true});
        worker.onerror=()=>finish(new Error('Motor worker hatası'));
        worker.onmessage=({data})=>{
          if(typeof data!=='string') return;
          for(const line of data.split(/\r?\n/)) {
            if(line.startsWith('id name ')) engine=line.slice(8);
            if(line==='uciok' && phase==='uci') {
              phase='ready';
              worker.postMessage('setoption name MultiPV value '+Math.max(1,Math.min(5,Math.floor(options.multipv ?? 3))));
              worker.postMessage('isready');
            } else if(line==='readyok' && phase==='ready') {
              phase='search'; worker.postMessage('position fen '+fen);
              worker.postMessage('go depth '+Math.max(1,Math.min(25,Math.floor(options.depth))));
            } else if(phase==='search') {
              const info=parseInfo(line);
              if(info && (!lines.has(info.multipv) || info.depth>=lines.get(info.multipv)!.depth)) lines.set(info.multipv,info);
              if(line.startsWith('bestmove ')) finish(undefined,{bestmove:moveFromBestmove(line),lines:[...lines.values()].sort((a,b)=>a.multipv-b.multipv),engine});
            }
          }
        };
        if(controller.signal.aborted) onAbort(); else worker.postMessage('uci');
      });
    } finally {
      options.signal?.removeEventListener('abort',abort);
      if(this.active===controller) this.active=null;
    }
  }
}
export function browserEngine(): UciEngine {
  return new UciEngine(()=>new Worker(chrome.runtime.getURL('engine/stockfish-17.1-lite-single-03e3232.js')) as unknown as WorkerPort);
}
