import { describe,it,expect } from 'vitest';
import { parseCompletedPgn } from '../src/analysis/pgn';
import { analyzeGame,summarize,reportCsv,type ReportEngine } from '../src/analysis/statistics';
import type { AnalysisResult } from '../src/engine/worker';
const pgn='[Event "Fixture"]\n[Result "1-0"]\n\n1. e4 e5 2. Nf3 Nc6 1-0';
function result(bestmove:string|null,cp:number):AnalysisResult {
  return {bestmove,engine:'Fixture engine',lines:[{depth:8,multipv:1,score:{cp},pv:bestmove?[bestmove]:[]}]};
}
describe('completed PGN analysis',()=>{
  it('rejects unfinished and illegal games',()=>{
    expect(()=>parseCompletedPgn('[Result "*"]\n\n1. e4 *')).toThrow();
    expect(()=>parseCompletedPgn('[Result "1-0"]\n\n1. e5 1-0')).toThrow();
  });
  it('calculates side-relative loss and sample counts reproducibly',async()=>{
    const game=parseCompletedPgn(pgn);
    const answers=[result('e2e4',30),result('e7e5',-10),result('g1f3',20),result('b8c6',-15),result(null,5)];
    let i=0;
    const engine:ReportEngine={cancel(){},async analyze(){return answers[i++];}};
    const report=await analyzeGame(game,engine,8);
    expect(report.white).toMatchObject({sample:2,matched:2,averageLossCp:12.5});
    expect(report.black).toMatchObject({sample:2,matched:2,averageLossCp:5});
    expect(summarize(game,answers,8,'fixed')).toEqual(summarize(game,answers,8,'fixed'));
    expect(reportCsv(report)).toContain('best_match');
    expect(report.limitations.join(' ')).toContain('tek başına');
  });
  it('excludes mate scores from centipawn averages',()=>{
    const game=parseCompletedPgn('[Result "1-0"]\n\n1. e4 1-0');
    const mate=result(null,0);mate.lines[0].score={mate:-2};
    const report=summarize(game,[result('e2e4',20),mate],8,'fixed');
    expect(report.white).toMatchObject({cpSamples:0,averageLossCp:null});
  });
  it('cancels before starting another position',async()=>{
    const c=new AbortController();c.abort();
    const engine:ReportEngine={cancel(){},async analyze(){throw new Error('unexpected');}};
    await expect(analyzeGame(parseCompletedPgn(pgn),engine,8,c.signal)).rejects.toMatchObject({name:'AbortError'});
  });
  it('validates move order and evaluations separately',async()=>{
    const game=parseCompletedPgn(pgn);
    const answers=[result('e2e4',30),result('e7e5',-10),result('g1f3',20),result('b8c6',-15),result(null,5)];
    const reordered={...game,moves:[game.moves[1],game.moves[0],...game.moves.slice(2)]};
    expect(()=>summarize(reordered,answers,8)).toThrow();
    expect(()=>summarize(game,[result('a1a8',20),...answers.slice(1)],8)).toThrow();
    expect(()=>summarize(game,[result('e2e4',Number.NaN),...answers.slice(1)],8)).toThrow();
    const engine:ReportEngine={cancel(){},async analyze(){return result('a1a8',20);}};
    await expect(analyzeGame(game,engine,8)).rejects.toThrow();
  });
  it('discards an engine response after cancellation',async()=>{
    const c=new AbortController(),engine:ReportEngine={cancel(){},async analyze(){c.abort();return result('e2e4',20);}};
    await expect(analyzeGame(parseCompletedPgn(pgn),engine,8,c.signal)).rejects.toMatchObject({name:'AbortError'});
  });
});
