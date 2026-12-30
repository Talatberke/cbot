import { describe,it,expect } from 'vitest';
import { Chess } from 'chess.js';
import { SessionController } from '../src/analysis/session-controller';
import type { AnalysisService } from '../src/analysis/session-controller';
describe('session controller',()=>{
  it('runs the engine for every session kind',async()=>{
    let calls=0;
    const engine:AnalysisService={cancel(){},async analyze(){calls++;return {bestmove:'e2e4',lines:[],engine:'test'};}};
    const c=new SessionController(engine);
    for(const kind of ['bot','human','completed','unknown','local-test'] as const)
      expect((await c.analyze(kind,new Chess().fen(),10))?.bestmove).toBe('e2e4');
    expect(calls).toBe(5);
  });
  it('rejects illegal engine output and stale results',async()=>{
    let resolve!: (r:Awaited<ReturnType<AnalysisService['analyze']>>)=>void;
    const engine:AnalysisService={cancel(){},analyze(){return new Promise(r=>{resolve=r;});}};
    const c=new SessionController(engine), pending=c.analyze('bot',new Chess().fen(),10);
    c.cancel(); resolve({bestmove:'e2e4',lines:[],engine:'test'});
    expect(await pending).toBeNull();
    const p=c.analyze('bot',new Chess().fen(),10);
    resolve({bestmove:'a1a8',lines:[],engine:'test'}); expect(await p).toBeNull();
  });
});
