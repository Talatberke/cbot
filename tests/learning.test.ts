import { describe,it,expect } from 'vitest';
import { parseCompletedPgn } from '../src/analysis/pgn';
import { emptyModel,train,learnedChoice } from '../src/analysis/learning';
describe('local learning',()=>{
  const game=parseCompletedPgn('[Result "1-0"]\n\n1. e4 e5 1-0');
  it('updates once per completed game',()=>{
    const model=train(emptyModel(),game,'1-0','id');
    expect(model.games).toEqual(['id']);
    expect(train(model,game,'1-0','id')).toEqual(model);
    expect(train(emptyModel(),game,'*','id').games).toHaveLength(0);
  });
  it('keeps engine choices unless enough close-scoring evidence exists',()=>{
    let model=emptyModel();
    for(let i=0;i<3;i++) model=train(model,game,'1-0','id'+i);
    const result={bestmove:'d2d4',engine:'test',lines:[
      {depth:8,multipv:1,score:{cp:30},pv:['d2d4']},
      {depth:8,multipv:2,score:{cp:25},pv:['e2e4']}]};
    expect(learnedChoice(game.positions[0],result,model).bestmove).toBe('e2e4');
    expect(learnedChoice(game.positions[0],result,emptyModel()).bestmove).toBe('d2d4');
  });
});
