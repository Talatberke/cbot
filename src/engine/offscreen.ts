import { browserEngine, type UciEngine } from './worker';
const engines=new Map<number,UciEngine>();
chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
  if(msg?.target!=='offscreen' || sender.id!==chrome.runtime.id || sender.tab) return;
  if(!Number.isInteger(msg.tabId)) return;
  if(msg.action==='cancel') { engines.get(msg.tabId)?.cancel(); engines.delete(msg.tabId); reply({ok:true}); return; }
  if(msg.action!=='analyze') return;
  engines.get(msg.tabId)?.cancel();
  const current=browserEngine(); engines.set(msg.tabId,current);
  void current.analyze(msg.fen,{depth:msg.depth,multipv:msg.multipv,timeoutMs:15000})
    .then(result=>reply({ok:true,result}),()=>reply({ok:false,error:'Analiz iptal edildi veya zaman aşımına uğradı'}))
    .finally(()=>{if(engines.get(msg.tabId)===current) engines.delete(msg.tabId);});
  return true;
});
