import { loadSettings, normalizeSettings, ratingDepth, type Settings } from '../config/settings';
import './style.css';
const input=(id:string)=>document.getElementById(id) as HTMLInputElement;
const select=(id:string)=>document.getElementById(id) as HTMLSelectElement;
let settings:Settings;
function render() {
  input('enabled').checked=settings.enabled; select('ratingLevel').value=settings.ratingLevel;
  document.getElementById('levelHint')!.textContent='Analiz derinliği: '+ratingDepth[settings.ratingLevel];
  select('arrowStyle').value=settings.arrowStyle;
  select('playerColor').value=settings.playerColor;
  input('alternatives').checked=settings.alternatives; input('console').checked=settings.console;
  const status=document.getElementById('status')!;
  status.textContent=settings.enabled?'Açık · Tahta bekleniyor':'Kapalı';
  status.classList.toggle('active',settings.enabled);
}
void loadSettings().then(s=>{settings=s;render();void refreshStatus();});
document.querySelectorAll('input,select').forEach(el=>el.addEventListener('change',()=>{
  settings=normalizeSettings({enabled:input('enabled').checked,ratingLevel:select('ratingLevel').value as Settings['ratingLevel'],
    arrowStyle:select('arrowStyle').value as Settings['arrowStyle'],alternatives:input('alternatives').checked,
    console:input('console').checked,playerColor:select('playerColor').value as Settings['playerColor']});
  void chrome.storage.local.set({settings}); render(); void refreshStatus();
}));
document.getElementById('openAnalysis')!.addEventListener('click',()=>{void chrome.tabs.create({url:chrome.runtime.getURL('analysis.html')});});
document.getElementById('openLastGame')!.addEventListener('click',()=>{void chrome.tabs.create({url:chrome.runtime.getURL('analysis.html')+'?lastGame=1'});});

async function refreshLastGame() {
  const button=document.getElementById('openLastGame') as HTMLButtonElement;
  try {
    const data=await chrome.storage.local.get('completedGame');
    const saved=data.completedGame as {kind?:string;result?:string}|undefined;
    if(!saved?.result) {button.disabled=true;button.textContent='Son tamamlanan maçı yükle';return;}
    const source=saved.kind==='human'?'İnsan maçı':saved.kind==='bot'?'Bot maçı':'Tamamlanan maç';
    button.disabled=false;button.textContent=source+' yükle ('+saved.result+')';
  } catch {button.disabled=true;}
}
void refreshLastGame();
chrome.storage.onChanged.addListener((changes,area)=>{if(area==='local' && changes.completedGame) void refreshLastGame();});

async function refreshLearningStatus() {
  const status=document.getElementById('learningStatus')!;
  try {
    const data=await chrome.storage.local.get('learningStatus');
    const saved=data.learningStatus as {status?:string;result?:string}|undefined;
    if(saved?.status!=='success' && saved?.status!=='error') {status.hidden=true;return;}
    const result=saved.result==='1-0'?'Beyaz kazandı':saved.result==='0-1'?'Siyah kazandı':'Berabere';
    status.textContent=saved.status==='success'
      ?'Son maç öğrenildi ('+result+') · sonraki maça geçebilirsin.'
      :'Son maç modele eklenemedi ('+result+').';
    status.classList.toggle('error',saved.status==='error');
    status.hidden=false;
  } catch(error) {
    status.hidden=true;
    console.error('[CBot] Öğrenme durumu okunamadı',error);
  }
}
void refreshLearningStatus();
chrome.storage.onChanged.addListener((changes,area)=>{if(area==='local' && changes.learningStatus) void refreshLearningStatus();});

async function refreshStatus() {
  if(!settings?.enabled) return;
  const status=document.getElementById('status')!;
  try {
    const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
    if(tab?.id===undefined) return;
    const response=await chrome.tabs.sendMessage(tab.id,{target:'content',action:'status'});
    if(!settings.enabled) return;
    status.textContent=response.state==='drawing'?'Açık · Öneri gösteriliyor':response.state==='analyzing'?'Açık · Analiz sürüyor':response.state==='error'?'Motor yanıt vermedi · Yeniden deneniyor':
      response.reason==='position-unverified'?'Konum doğrulanamadı':response.reason==='opponent-turn'?'Rakibin sırası':
      response.reason==='board-missing'?'Tahta bulunamadı · Aday '+(response.discovery?.candidates ?? 0)+' / Taş '+(response.discovery?.pieces ?? 0):'Açık · Tahta bekleniyor';
  } catch {if(settings.enabled) status.textContent='Açık · Chess.com sayfası bekleniyor';}
}
const timer=setInterval(()=>{void refreshStatus();},1000);
window.addEventListener('pagehide',()=>clearInterval(timer));

