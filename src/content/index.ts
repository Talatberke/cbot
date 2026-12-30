import { SessionController } from '../analysis/session-controller';
import { ExtensionEngine } from './extension-engine';
import { classifySession } from './mode-guard';
import { readBoard } from './board';
import { readMoves } from './move-list';
import { discoverBoard, boardPieces, isCanvasBoard, type BoardDiscovery } from './dom';
import { Overlay } from './overlay';
import { loadSettings, normalizeSettings, defaults, type Settings } from '../config/settings';
import { readCompletedGame } from './post-game';
import { emptyModel, readModel, learnedChoice, type LearningModel } from '../analysis/learning';
let learning:LearningModel=emptyModel(), lastCompletedSignature='', lastLearningNotice='', capturingCompleted=false, nextCompletedScan=0;
void chrome.storage.local.get('learning').then(data=>{learning=readModel(data.learning);});
let settings:Settings={...defaults}, overlay:Overlay|null=null, board:Element|null=null;
let lastFen='', lastUrl='', lastKey='', previous:string|undefined;
let state:'waiting'|'analyzing'|'drawing'|'error'='waiting', retryAfter=0;
let reason:'board-missing'|'position-unverified'|'opponent-turn'|null=null;
let discovery:BoardDiscovery={board:null,candidates:0,pieces:0}, nextScan=0;
const controller=new SessionController(new ExtensionEngine());
function orientationFallback():boolean|null {
  return settings.playerColor==='white'?false:settings.playerColor==='black'?true:null;
}
function showLearningToast(status:'success'|'error',signature:string) {
  const noticeKey=signature+'|'+status;
  if(noticeKey===lastLearningNotice) return;
  lastLearningNotice=noticeKey;
  document.getElementById('cbot-learning-toast')?.remove();
  const toast=document.createElement('div');
  toast.id='cbot-learning-toast';
  toast.setAttribute('role',status==='success'?'status':'alert');
  toast.setAttribute('aria-live',status==='success'?'polite':'assertive');
  toast.setAttribute('aria-atomic','true');
  toast.textContent=status==='success'?'Öğrenme başarılı. Sonraki maça geçebilirsin.':'Öğrenme tamamlanamadı; maç modele eklenmedi.';
  Object.assign(toast.style,{position:'fixed',right:'20px',bottom:'20px',zIndex:'2147483647',maxWidth:'min(360px, calc(100vw - 32px))',
    padding:'12px 16px',borderRadius:'8px',border:'1px solid '+(status==='success'?'#6d9d80':'#b87870'),
    background:status==='success'?'#182820':'#301d1b',color:status==='success'?'#dcf2e3':'#ffe6e1',
    boxShadow:'0 8px 24px #0005',font:'600 14px/1.45 system-ui,sans-serif'});
  document.body.append(toast);
  window.setTimeout(()=>toast.remove(),5000);
}
async function saveLearningStatus(status:'success'|'error',result:string) {
  try { await chrome.storage.local.set({learningStatus:{status,result,updatedAt:Date.now()}}); }
  catch(error) { console.error('[CBot] Öğrenme durumu kaydedilemedi',error); }
}
function clear() {
  controller.cancel(); overlay?.destroy(); overlay=null; board=null; lastKey=''; lastFen=''; previous=undefined; state='waiting'; retryAfter=0; reason=null; lastCompletedSignature=''; nextCompletedScan=0;
}
async function captureCompletedGame() {
  if(capturingCompleted || Date.now()<nextCompletedScan) return;
  nextCompletedScan=Date.now()+2000;
  capturingCompleted=true;
  try {
    const finished=readCompletedGame(document);
    if(!finished || finished.signature===lastCompletedSignature) return;
    const kind=classifySession(location.href);
    lastCompletedSignature=finished.signature;
    try {
      await chrome.storage.local.set({completedGame:{...finished,kind,capturedAt:Date.now()}});
      const response=await chrome.runtime.sendMessage({target:'learning',pgn:finished.pgn});
      if(!response?.ok) throw new Error('Öğrenme modeli maçı kabul etmedi');
      lastCompletedSignature=finished.signature;
      showLearningToast('success',finished.signature);
      await saveLearningStatus('success',finished.result);
    } catch(error) {
      lastCompletedSignature='';
      console.error('[CBot] Tamamlanan maç öğrenme modeline aktarılamadı',error);
      showLearningToast('error',finished.signature);
      await saveLearningStatus('error',finished.result);
    }
  } finally { capturingCompleted=false; }
}
function findBoard():Element|null {
  if(board?.isConnected && (boardPieces(board).length>=2 || isCanvasBoard(board))) {
    const r=board.getBoundingClientRect();
    if(r.width>=80 && r.height>=80) return board;
  }
  if(Date.now()<nextScan) return null;
  discovery=discoverBoard(document);
  nextScan=discovery.board?0:Date.now()+2000;
  return discovery.board;
}
async function tick() {
  const url=location.href;
  if(url!==lastUrl) {clear();lastUrl=url;}
  const kind=classifySession(url);
  void captureCompletedGame();
  if(!settings.enabled) {
    if(board || lastKey) clear();
    return;
  }
  const current=findBoard();
  if(!current) {if(board || lastKey) clear(); reason='board-missing'; return;}
  if(board!==current) {clear(); board=current;}
  const snapshot=readBoard(current,previous,readMoves(current.ownerDocument),orientationFallback());
  if(!snapshot) { reason='position-unverified'; if(lastKey) {controller.cancel();overlay?.destroy();overlay=null;lastKey='';state='waiting';} return; }
  // Board orientation normally represents the player side. Wait for that side's turn.
  const turn=snapshot.fen.split(' ')[1];
  const playerTurn=settings.playerColor==='white'?'w':settings.playerColor==='black'?'b':snapshot.flipped?'b':'w';
  if(turn!==playerTurn) {
    reason='opponent-turn';
    previous=snapshot.fen;
    if(lastKey) {controller.cancel();overlay?.destroy();overlay=null;lastKey='';state='waiting';}
    return;
  }
  reason=null;
  previous=snapshot.fen;
  const key=snapshot.fen+'|'+snapshot.flipped+'|'+JSON.stringify(settings);
  if(key===lastKey && (state!=='error' || Date.now()<retryAfter)) return;
  lastKey=key; lastFen=snapshot.fen; state='analyzing';
  if(settings.console) console.debug('[CBot] Konum güncellendi',snapshot.fen);
  controller.cancel(); overlay?.destroy(); overlay=null;
  const result=await controller.analyze(kind,snapshot.fen,settings.depth);
  if(lastKey!==key || lastFen!==snapshot.fen || location.href!==url || !settings.enabled) return;
  if(!result) {state='error';retryAfter=Date.now()+5000;return;}
  if(settings.console) console.debug('[CBot] Analiz tamamlandı');
  const currentSnapshot=readBoard(current,snapshot.fen,readMoves(current.ownerDocument),orientationFallback());
  if(!current.isConnected || currentSnapshot?.fen!==snapshot.fen || currentSnapshot.flipped!==snapshot.flipped) {
    if(lastKey===key) {lastKey='';state='waiting';}
    return;
  }
  overlay=new Overlay(current); overlay.draw(snapshot.fen,snapshot.flipped,learnedChoice(snapshot.fen,result,learning),settings); state='drawing';
  if(settings.console) console.debug('[CBot] Çizim yenilendi');
}
void loadSettings().then(s=>{settings=s;void tick();});
chrome.storage.onChanged.addListener((changes,area)=>{
  if(area==='local' && changes.learning) learning=readModel(changes.learning.newValue);
  if(area==='local' && changes.settings) {settings=normalizeSettings(changes.settings.newValue);clear();void tick();}
});
// Polling also covers SPA navigation and board DOM replacement without touching page code.
setInterval(()=>{void tick();},650);
window.addEventListener('pagehide',clear);


chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
  if(sender.id===chrome.runtime.id && msg?.target==='content' && msg.action==='status') {
    reply({kind:classifySession(location.href),state,reason,discovery:{candidates:discovery.candidates,pieces:discovery.pieces}});
  }
});
const navigation=(window as unknown as {navigation?:EventTarget}).navigation;
navigation?.addEventListener('navigate',clear);
window.addEventListener('popstate',()=>{clear();void tick();});
const navigationObserver=new MutationObserver(()=>{
  if(location.href!==lastUrl) {clear();lastUrl=location.href;void tick();}
});
navigationObserver.observe(document.documentElement,{childList:true,subtree:true});

