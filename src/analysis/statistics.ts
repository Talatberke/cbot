import { Chess } from 'chess.js';
import type { PgnGame } from './pgn';
import type { AnalysisResult, AnalysisOptions } from '../engine/worker';
export interface MoveStat { ply:number; san:string; color:'w'|'b'; bestMatch:boolean; lossCp:number|null }
export interface SideStats { sample:number; matched:number; matchRate:number|null; cpSamples:number; averageLossCp:number|null }
export interface Report {
  date:string; engine:string; settings:{depth:number; multipv:number}; headers:Record<string,string>;
  white:SideStats; black:SideStats; moves:MoveStat[]; limitations:string[];
}
function legalMoves(fen:string):Set<string> {
  try {
    const game=new Chess(fen);
    return new Set(game.moves({verbose:true}).map(m=>m.from+m.to+(m.promotion??'')));
  } catch { throw new Error('Geçersiz konum'); }
}
function validateResult(fen:string,result:AnalysisResult):void {
  if(!result || !Array.isArray(result.lines)) throw new Error('Eksik motor yanıtı');
  const legal=legalMoves(fen);
  if(result.bestmove!==null && !legal.has(result.bestmove)) throw new Error('Motor hamlesi konumla uyuşmuyor');
  for(const line of result.lines) {
    if(line.pv[0]!==undefined && !legal.has(line.pv[0])) throw new Error('Motor varyantı konumla uyuşmuyor');
    const cp=line.score?.cp, mate=line.score?.mate;
    if(cp!==undefined && !Number.isFinite(cp)) throw new Error('Geçersiz değerlendirme');
    if(mate!==undefined && !Number.isFinite(mate)) throw new Error('Geçersiz değerlendirme');
  }
}
function validateGame(game:PgnGame,results:AnalysisResult[]):void {
  if(results.length!==game.positions.length) throw new Error('Eksik analiz sonuçları');
  if(game.positions.length!==game.moves.length+1) throw new Error('Hamle sırası doğrulanamadı');
  for(let i=0;i<game.moves.length;i++) {
    const move=game.moves[i], legal=legalMoves(game.positions[i]);
    if(move.color!==(i%2===0?'w':'b') || !legal.has(move.uci)) throw new Error('Hamle sırası konumla uyuşmuyor');
  }
  for(let i=0;i<results.length;i++) validateResult(game.positions[i],results[i]);
}
export function summarize(game:PgnGame, results:AnalysisResult[], depth:number, date=new Date().toISOString()):Report {
  validateGame(game,results);
  const moves=game.moves.map((m,i)=>{
    const before=results[i].lines[0]?.score, after=results[i+1].lines[0]?.score;
    // UCI scores are relative to the side to move. Mate scores are excluded from centipawn averages.
    const lossCp=before?.cp!==undefined && Number.isFinite(before.cp) && after?.cp!==undefined && Number.isFinite(after.cp)
      ? Math.max(0,before.cp+after.cp) : null;
    return {ply:i+1,san:m.san,color:m.color,bestMatch:results[i].bestmove===m.uci,lossCp};
  });
  const side=(color:'w'|'b'):SideStats=>{
    const selected=moves.filter(m=>m.color===color), cp=selected.flatMap(m=>m.lossCp===null?[]:[m.lossCp]);
    const matched=selected.filter(m=>m.bestMatch).length;
    return {sample:selected.length,matched,matchRate:selected.length?matched/selected.length:null,cpSamples:cp.length,
      averageLossCp:cp.length?cp.reduce((a,b)=>a+b,0)/cp.length:null};
  };
  return {date,engine:results.find(r=>r.engine)?.engine ?? 'Stockfish',settings:{depth,multipv:1},
    headers:game.headers,white:side('w'),black:side('b'),moves,
    limitations:['Motor tercihleri derinliğe ve sürüme bağlıdır.','Mat puanları centipawn ortalamasına dahil edilmez.',
      'Örneklem büyüklüğü ve oyuncu seviyesi yorumda önemlidir.','Benzerlik ve kayıp tek başına hile kanıtı değildir.']};
}
export interface ReportEngine { analyze(fen:string,options:AnalysisOptions):Promise<AnalysisResult>; cancel():void }
export async function analyzeGame(game:PgnGame,engine:ReportEngine,depth:number,signal?:AbortSignal,onProgress?:(done:number,total:number)=>void):Promise<Report> {
  const results:AnalysisResult[]=[];
  for(const fen of game.positions) {
    if(signal?.aborted) throw new DOMException('İptal edildi','AbortError');
    const result=await engine.analyze(fen,{depth,multipv:1,timeoutMs:30000,signal});
    if(signal?.aborted) throw new DOMException('İptal edildi','AbortError');
    validateResult(fen,result);
    results.push(result);
    onProgress?.(results.length,game.positions.length);
  }
  return summarize(game,results,depth);
}
export function reportCsv(report:Report):string {
  const escape=(v:unknown)=>{
    let s=String(v ?? '');
    if(/^[=+\-@\t\r]/.test(s)) s="'"+s;
    return '"'+s.replace(/"/g,'""')+'"';
  };
  const rows:unknown[][]=[['date','engine','depth','multipv','ply','color','san','best_match','loss_cp','side_sample','side_match_rate','side_cp_samples','side_average_loss_cp','limitations'],
    ...report.moves.map(m=>{
      const side=m.color==='w'?report.white:report.black;
      return [report.date,report.engine,report.settings.depth,report.settings.multipv,m.ply,m.color,m.san,m.bestMatch,m.lossCp,
        side.sample,side.matchRate,side.cpSamples,side.averageLossCp,report.limitations.join(' | ')];
    })];
  return rows.map(r=>r.map(escape).join(',')).join('\r\n');
}
