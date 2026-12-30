import { describe,it,expect,vi } from 'vitest';
import { Chess } from 'chess.js';
import { UciEngine, type WorkerPort } from '../src/engine/worker';
import { parseInfo, moveFromBestmove } from '../src/engine/uci';
class FakeWorker implements WorkerPort {
  onmessage: WorkerPort['onmessage']=null; onerror: WorkerPort['onerror']=null;
  messages:string[]=[]; terminated=false;
  postMessage(m:string) {
    this.messages.push(m);
    if(m==='uci') queueMicrotask(()=>this.onmessage?.({data:'id name Test\nuciok'}));
    if(m==='isready') queueMicrotask(()=>this.onmessage?.({data:'readyok'}));
    if(m.startsWith('go ')) queueMicrotask(()=>this.onmessage?.({data:'info depth 8 multipv 1 score cp 24 pv e2e4 e7e5\nbestmove e2e4'}));
  }
  terminate(){this.terminated=true;}
}
describe('UCI',()=>{
  it('parses scores and bestmove',()=>{
    expect(parseInfo('info depth 12 score mate -3 pv e2e4')?.score).toEqual({mate:-3});
    expect(moveFromBestmove('bestmove (none)')).toBeNull();
  });
  it('handshakes and terminates after analysis',async()=>{
    const w=new FakeWorker(), e=new UciEngine(()=>w);
    const r=await e.analyze(new Chess().fen(),{depth:8});
    expect(r.bestmove).toBe('e2e4'); expect(w.terminated).toBe(true);
    expect(w.messages.some(m=>m.startsWith('position fen '))).toBe(true);
  });
  it('cancels and times out',async()=>{
    const w=new FakeWorker(); w.postMessage=vi.fn();
    const e=new UciEngine(()=>w), p=e.analyze(new Chess().fen(),{depth:8});
    e.cancel(); await expect(p).rejects.toMatchObject({name:'AbortError'}); expect(w.terminated).toBe(true);
    await expect(e.analyze(new Chess().fen(),{depth:8,timeoutMs:100})).rejects.toThrow('zaman aşımı');
  });
});
