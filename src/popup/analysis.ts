import { parseCompletedPgn } from '../analysis/pgn';
import { analyzeGame,reportCsv,type Report } from '../analysis/statistics';
import { browserEngine } from '../engine/worker';
import './analysis.css';
const el=<T extends HTMLElement>(id:string)=>document.getElementById(id) as T;
const run=el<HTMLButtonElement>('run'), cancel=el<HTMLButtonElement>('cancel'), status=el('status');
const engine=browserEngine();
let controller:AbortController|null=null, report:Report|null=null;
if(new URLSearchParams(location.search).get('lastGame')==='1') {
  void chrome.storage.local.get('completedGame').then(data=>{
    const saved=data.completedGame as {pgn?:string;kind?:string}|undefined;
    try {
      if(saved?.pgn) {
        parseCompletedPgn(saved.pgn);
        el<HTMLTextAreaElement>('pgn').value=saved.pgn;
        const source=saved.kind==='human'?'İnsan maçı':saved.kind==='bot'?'Bot maçı':'Tamamlanan maç';
        status.textContent=source+' yüklendi';
      } else status.textContent='Kayıtlı tamamlanmış maç bulunamadı';
    } catch {status.textContent='Kayıtlı maç okunamadı';}
  });
}
function download(name:string,content:string,type:string) {
  const url=URL.createObjectURL(new Blob([content],{type}));
  const a=document.createElement('a'); a.href=url; a.download=name; a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function show(r:Report) {
  const summary=el('summary'); summary.replaceChildren();
  for(const [name,s] of [['Beyaz',r.white],['Siyah',r.black]] as const) {
    const card=document.createElement('article');
    card.textContent=name+' · '+s.sample+' hamle · İlk tercih '+s.matched+'/'+s.sample+
      ' · Ortalama kayıp '+(s.averageLossCp===null?'—':s.averageLossCp.toFixed(1)+' cp')+' ('+s.cpSamples+' örnek)';
    summary.append(card);
  }
  const meta=document.createElement('p'); meta.textContent=r.engine+' · Derinlik '+r.settings.depth+' · '+r.date; summary.append(meta);
  const rows=el('moves'); rows.replaceChildren();
  for(const m of r.moves) {
    const tr=document.createElement('tr');
    for(const v of [m.ply,m.san,m.bestMatch?'Evet':'Hayır',m.lossCp ?? '—']) {
      const td=document.createElement('td'); td.textContent=String(v); tr.append(td);
    } rows.append(tr);
  }
  el('limits').replaceChildren(...r.limitations.map(l=>{const li=document.createElement('li');li.textContent=l;return li;}));
  el('report').hidden=false;
}
run.addEventListener('click',async()=>{
  try {
    const game=parseCompletedPgn(el<HTMLTextAreaElement>('pgn').value);
    controller=new AbortController(); run.disabled=true; cancel.disabled=false; el('report').hidden=true; report=null;
    const depth=Number(el<HTMLSelectElement>('depth').value);
    report=await analyzeGame(game,engine,depth,controller.signal,(n,total)=>{status.textContent='Analiz '+n+' / '+total;});
    void chrome.runtime.sendMessage({target:'learning',pgn:el<HTMLTextAreaElement>('pgn').value}).catch(()=>{});
    show(report); status.textContent='Analiz tamamlandı';
  } catch(e) {status.textContent=e instanceof DOMException && e.name==='AbortError'?'Analiz iptal edildi':e instanceof Error?e.message:'Analiz başarısız';}
  finally {controller=null;run.disabled=false;cancel.disabled=true;}
});
cancel.addEventListener('click',()=>{controller?.abort();engine.cancel();});
el('json').addEventListener('click',()=>{if(report) download('cbot-rapor.json',JSON.stringify(report,null,2),'application/json');});
el('csv').addEventListener('click',()=>{if(report) download('cbot-hamleler.csv',reportCsv(report),'text/csv;charset=utf-8');});
window.addEventListener('pagehide',()=>{controller?.abort();engine.cancel();});
