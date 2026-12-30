import { classifySession, mayAssist } from './content/mode-guard';
import { parseCompletedPgn } from './analysis/pgn';
import { learnGame } from './analysis/learning';
let learningQueue:Promise<void>=Promise.resolve();
chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
  if(msg?.target!=='learning' || sender.id!==chrome.runtime.id) return;
  if(sender.tab && !mayAssist(classifySession(sender.url ?? ''))) {reply({ok:false});return;}
  if(!sender.tab && !sender.url?.startsWith(chrome.runtime.getURL('analysis.html'))) {reply({ok:false});return;}
  learningQueue=learningQueue.catch(()=>{}).then(async()=>{
    const game=parseCompletedPgn(msg.pgn);
    await learnGame(game,game.headers.Result);
  });
  void learningQueue.then(()=>reply({ok:true}),()=>reply({ok:false}));
  return true;
});
let creating:Promise<void>|null=null;
const generations=new Map<number,number>();
async function ensureOffscreen() {
  if(await chrome.offscreen.hasDocument()) return;
  if(!creating) creating=chrome.offscreen.createDocument({
    url:'offscreen.html',reasons:[chrome.offscreen.Reason.WORKERS],
    justification:'Yerel Stockfish WebAssembly motorunu bir worker içinde çalıştırmak.'
  }).finally(()=>{creating=null;});
  await creating;
}
function cancel(tabId:number) {
  generations.set(tabId,(generations.get(tabId)??0)+1);
  void chrome.runtime.sendMessage({target:'offscreen',action:'cancel',tabId}).catch(()=>{});
}
chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
  if(msg?.target!=='background' || sender.id!==chrome.runtime.id || sender.tab?.id===undefined) return;
  const tabId=sender.tab.id;
  if(msg.action==='cancel') {cancel(tabId);reply({ok:true});return;}
  if(msg.action!=='analyze' || !mayAssist(classifySession(sender.url ?? ''))) {reply({ok:false,error:'İzinli oturum yok'});return;}
  const generation=(generations.get(tabId)??0)+1; generations.set(tabId,generation);
  void (async()=>{
    try {
      await ensureOffscreen();
      if(generations.get(tabId)!==generation) {reply({ok:false,error:'İptal edildi'});return;}
      const result=await chrome.runtime.sendMessage({target:'offscreen',action:'analyze',tabId,fen:msg.fen,depth:msg.depth,multipv:msg.multipv});
      reply(result ?? {ok:false,error:'Motor yanıt vermedi'});
    } catch { reply({ok:false,error:'Motor başlatılamadı'}); }
  })();
  return true;
});
chrome.tabs.onRemoved.addListener(tabId=>{cancel(tabId);generations.delete(tabId);});
chrome.tabs.onUpdated.addListener((tabId,change)=>{if(change.url || change.status==='loading') cancel(tabId);});
