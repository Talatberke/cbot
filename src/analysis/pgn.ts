import { Chess } from 'chess.js';
export interface PgnGame { headers:Record<string,string>; positions:string[]; moves:{san:string;uci:string;color:'w'|'b'}[] }
export function parseCompletedPgn(text:string):PgnGame {
  if(!text.trim() || text.length>250000) throw new Error('Geçerli bir PGN girin.');
  const game=new Chess();
  try { game.loadPgn(text); } catch { throw new Error('PGN okunamadı veya hamleler geçersiz.'); }
  const headers=game.getHeaders();
  if(!['1-0','0-1','1/2-1/2'].includes(headers.Result ?? '')) throw new Error('PGN tamamlanmış bir maç sonucu içermeli.');
  const history=game.history({verbose:true});
  if(!history.length || history.length>300) throw new Error('PGN 1–300 yarım hamle içermeli.');
  const initial=history[0].before;
  return {headers,positions:[initial,...history.map(m=>m.after)],moves:history.map(m=>({san:m.san,uci:m.from+m.to+(m.promotion??''),color:m.color}))};
}
