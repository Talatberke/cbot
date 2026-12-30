import { Chess } from 'chess.js';
import type { PgnGame } from './pgn';
import type { AnalysisResult } from '../engine/worker';
export interface LearnedMove { n:number; reward:number }
export interface LearningModel { version:1; games:string[]; positions:Record<string,Record<string,LearnedMove>> }
export const emptyModel=():LearningModel=>({version:1,games:[],positions:{}});
export function readModel(value:unknown):LearningModel {
  if(!value || typeof value!=='object') return emptyModel();
  const model=value as Partial<LearningModel>;
  return model.version===1 && Array.isArray(model.games) && model.positions && typeof model.positions==='object'
    ? model as LearningModel : emptyModel();
}
const key=(fen:string)=>fen.split(' ').slice(0,4).join(' ');
export function train(model:LearningModel, game:PgnGame, result:string, id:string):LearningModel {
  if(!['1-0','0-1','1/2-1/2'].includes(result) || model.games.includes(id)) return model;
  const next=structuredClone(model);
  for(let i=0;i<game.moves.length;i++) {
    const k=key(game.positions[i]), m=game.moves[i];
    const reward=result==='1/2-1/2'?.5:(result==='1-0')===(m.color==='w')?1:0;
    const moves=next.positions[k] ??= {};
    const stat=moves[m.uci] ??= {n:0,reward:0};
    stat.n++; stat.reward+=reward;
  }
  next.games.push(id);
  // Bound local storage growth.
  if(next.games.length>500) next.games=next.games.slice(-500);
  const keys=Object.keys(next.positions);
  for(const k of keys.slice(0,Math.max(0,keys.length-5000))) delete next.positions[k];
  return next;
}
export async function gameId(game:PgnGame,result:string):Promise<string> {
  const data=new TextEncoder().encode(game.positions[0]+'|'+game.moves.map(m=>m.uci).join(' ')+'|'+result);
  const digest=await crypto.subtle.digest('SHA-256',data);
  return [...new Uint8Array(digest)].map(b=>b.toString(16).padStart(2,'0')).join('');
}
export async function learnGame(game:PgnGame,result:string):Promise<void> {
  const id=await gameId(game,result);
  const data=await chrome.storage.local.get('learning');
  const model=readModel(data.learning);
  await chrome.storage.local.set({learning:train(model,game,result,id)});
}
export function learnedChoice(fen:string,result:AnalysisResult,model:LearningModel):AnalysisResult {
  const stats=model.positions[key(fen)];
  if(!stats || !result.bestmove) return result;
  const best=result.lines.find(l=>l.pv[0]===result.bestmove);
  if(best?.score.cp===undefined) return result;
  let choice=result.bestmove, value=-1;
  for(const line of result.lines) {
    const stat=stats[line.pv[0]];
    if(!stat || stat.n<3 || line.score.cp===undefined || best.score.cp-line.score.cp>15) continue;
    const estimate=(stat.reward+1)/(stat.n+2);
    if(estimate>value) {value=estimate;choice=line.pv[0];}
  }
  if(choice===result.bestmove) return result;
  const chosen=result.lines.find(l=>l.pv[0]===choice)!;
  return {...result,bestmove:choice,lines:[{...chosen,multipv:1},...result.lines.filter(l=>l!==chosen).map((l,i)=>({...l,multipv:i+2}))]};
}
