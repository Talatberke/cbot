import { test, expect, chromium, type BrowserContext } from '@playwright/test';
import { Chess } from 'chess.js';
import { mkdtemp,rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join,resolve } from 'node:path';
function piecesHtml(fen=new Chess().fen(),flipped=false) {
  const game=new Chess(fen);
  return game.board().flat().filter(p=>p!==null).map(p=>{
    const file=p.square.charCodeAt(0)-97, rank=Number(p.square[1])-1;
    const x=flipped?7-file:file, y=flipped?rank:7-rank;
    return `<div class="piece ${p.color}${p.type} square-${file+1}${rank+1}" style="position:absolute;left:${x*12.5}%;top:${y*12.5}%;width:12.5%;height:12.5%"></div>`;
  }).join('');
}
function moveNodesHtml(moves:string[]) {
  return moves.map((san,i)=>`<span class="node" data-node="0-${i+1}">${san}</span>`).join('');
}
function boardHtml(fen=new Chess().fen(),flipped=false) {
  return `<!doctype html><html><body><div class="bot-name">Computer</div><wc-chess-board style="display:block;position:relative;width:480px;height:480px">${piecesHtml(fen,flipped)}</wc-chess-board></body></html>`;
}
function positionHtml(moves:string[],flipped=false) {
  const game=new Chess();
  for(const san of moves) game.move(san);
  return boardHtml(game.fen(),flipped).replace('</body>',`<wc-simple-move-list>${moveNodesHtml(moves)}</wc-simple-move-list></body>`);
}
function webglHtml(moves:string[],orientation:'white'|'black'|null=null) {
  const marker=orientation?` data-orientation="${orientation}"`:'';
  return `<!doctype html><html><body><wc-chess-board id="board-single" class="board board-webgl-2d"${marker} style="display:block;width:480px;height:480px"><canvas style="width:100%;height:100%"></canvas></wc-chess-board><wc-simple-move-list>${moveNodesHtml(moves)}</wc-simple-move-list></body></html>`;
}
test('extension guards sessions, aligns overlay and analyzes completed PGN locally',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'cbot-e2e-'));
  const extension=resolve('dist');
  let context:BrowserContext|undefined;
  try {
    context=await chromium.launchPersistentContext(dir,{channel:'chromium',headless:true,
      args:[`--disable-extensions-except=${extension}`,`--load-extension=${extension}`]});
    const worker=context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker');
    const id=new URL(worker.url()).host;
    await context.route('https://www.chess.com/**',route=>route.fulfill({contentType:'text/html',body:boardHtml()}));
    const page=await context.newPage();
    await page.goto('https://www.chess.com/play/computer');
    await expect(page.locator('[data-cbot-overlay]')).toHaveCount(0);
    await worker.evaluate(async()=>{await chrome.storage.local.set({settings:{enabled:true,depth:8,arrowStyle:'solid',alternatives:true,console:false}});});
    await expect(page.locator('[data-cbot-overlay]')).toBeVisible({timeout:30000});
    const overlay=page.locator('[data-cbot-overlay]');
    await expect(overlay).toContainText('BEST MOVE');
    expect(await overlay.evaluate(el=>getComputedStyle(el).pointerEvents)).toBe('none');
    const rect=await overlay.boundingBox(), board=await page.locator('wc-chess-board').boundingBox();
    expect(rect?.width).toBeCloseTo(board!.width,0);
    await page.locator('wc-chess-board').evaluate(el=>{(el as HTMLElement).style.width='360px';(el as HTMLElement).style.height='360px';});
    await expect.poll(async()=>(await overlay.boundingBox())?.width).toBe(360);
    const blackPosition=new Chess();
    for(const san of ['Nf3','d6','d4']) blackPosition.move(san);
    const blackHtml=boardHtml(blackPosition.fen(),true).replace('</body>',
      '<wc-simple-move-list><span class="node" data-node="0-1"><i class="icon-font-chess knight"></i>f3</span><span class="node" data-node="0-2">d6</span><span class="node" data-node="0-3">d4</span></wc-simple-move-list></body>');
    await page.unroute('https://www.chess.com/**');
    await context.route('https://www.chess.com/**',route=>route.fulfill({contentType:'text/html',body:blackHtml}));
    await page.goto('https://www.chess.com/play/computer');
    await expect(page.locator('[data-cbot-overlay]')).toBeVisible({timeout:30000});
    const label=await page.locator('[data-cbot-overlay]').innerText();
    const from=label.match(/([a-h][1-8]) →/)![1];
    const highlight=page.locator('[data-cbot-overlay] svg rect[opacity=".30"]');
    const x=7-(from.charCodeAt(0)-97)+.5-.48;
    const y=Number(from[1])-1+.5-.48;
    expect(Number(await highlight.getAttribute('x'))).toBeCloseTo(x,2);
    expect(Number(await highlight.getAttribute('y'))).toBeCloseTo(y,2);
    const moves='e4 e5 Nf3 d6 d4 Nc6 Be2 Nxd4 Bf1 Nc6 a3 Nf6 Bd3 Be6 Bf4 g5 Bd2 b5 Qc1';
    const explorer=new URL('https://www.chess.com/analysis/explorer');
    explorer.search=new URLSearchParams({moveList:moves,ply:'19',color:'black'}).toString();
    const webglPage='<!doctype html><wc-chess-board id="board-play-computer" class="board board-webgl-2d" style="display:block;width:480px;height:480px"><canvas style="width:100%;height:100%"></canvas></wc-chess-board><a href="'+
      explorer.href.replace(/&/g,'&amp;')+'">Gezgin</a>';
    await context.route('https://www.chess.com/**',route=>route.fulfill({contentType:'text/html',body:webglPage}));
    await page.goto('https://www.chess.com/play/computer');
    await expect(page.locator('[data-cbot-overlay]')).toBeVisible({timeout:30000});
    await expect(page.locator('[data-cbot-overlay]')).toContainText('BEST MOVE');
    const unnamedPage=boardHtml().replace(/wc-chess-board/g,'div');
    await context.route('https://www.chess.com/**',route=>route.fulfill({contentType:'text/html',body:unnamedPage}));
    await page.goto('https://www.chess.com/play/computer');
    await expect(page.locator('[data-cbot-overlay]')).toBeVisible({timeout:30000});
    const markup=boardHtml().match(/<wc-chess-board[\s\S]*?<\/wc-chess-board>/)![0];
    const shadowPage='<!doctype html><div id="host"></div><script>document.getElementById("host").attachShadow({mode:"open"}).innerHTML='+JSON.stringify(markup)+'</script>';
    await context.route('https://www.chess.com/**',route=>route.fulfill({contentType:'text/html',body:shadowPage}));
    await page.goto('https://www.chess.com/play/computer');
    await expect(page.locator('[data-cbot-overlay]')).toBeVisible({timeout:30000});
    const framePage='<!doctype html><div style="margin:60px"><iframe style="width:550px;height:550px;border:0" srcdoc="'+
      boardHtml().replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;')+'"></iframe></div>';
    await context.route('https://www.chess.com/**',route=>route.fulfill({contentType:'text/html',body:framePage}));
    await page.goto('https://www.chess.com/play/computer');
    await expect(page.locator('[data-cbot-overlay]')).toBeVisible({timeout:30000});
    const frameOverlay=await page.locator('[data-cbot-overlay]').boundingBox();
    expect(frameOverlay?.width).toBeCloseTo(480,0);
    expect(frameOverlay!.x).toBeGreaterThan(60);
    await context.route('https://www.chess.com/game/live/123',route=>route.fulfill({contentType:'text/html',body:boardHtml()}));
    await page.goto('https://www.chess.com/game/live/123');
    await expect(page.locator('[data-cbot-overlay]')).toBeVisible({timeout:30000});
    await expect(page.locator('[data-cbot-overlay]')).toContainText('BEST MOVE');
    await worker.evaluate(async()=>{await chrome.storage.local.set({settings:{enabled:false,depth:8,arrowStyle:'solid',alternatives:true,console:false}});});
    const finishedHtml='<!doctype html><html><head><meta charset="utf-8"></head><body><div class="game-over-header-component">Siyah Kazandı</div><wc-simple-move-list>'+
      '<span class="node" data-node="0-1">e4</span><span class="node" data-node="0-2">g6</span>'+
      '<span class="node" data-node="0-3">d3</span><span class="node" data-node="0-4">d6</span>'+
      '</wc-simple-move-list></body></html>';
    await context.route('https://www.chess.com/game/live/123',route=>route.fulfill({contentType:'text/html',body:finishedHtml}));
    await page.goto('https://www.chess.com/game/live/123');
    await expect(page.locator('.game-over-header-component')).toHaveText('Siyah Kazandı');
    await expect(page.locator('wc-simple-move-list .node')).toHaveCount(4);
    await expect(page.locator('[data-cbot-overlay]')).toHaveCount(0);
    await expect.poll(async()=>worker.evaluate(async()=>{
      const data=await chrome.storage.local.get('completedGame');
      return (data.completedGame as {pgn?:string}|undefined)?.pgn ?? '';
    }),{timeout:10000}).toContain('d6');
    await expect.poll(async()=>worker.evaluate(async()=>{
      const data=await chrome.storage.local.get('completedGame');
      return (data.completedGame as {result?:string}|undefined)?.result;
    }),{timeout:10000}).toBe('0-1');
    await expect.poll(async()=>worker.evaluate(async()=>{
      const data=await chrome.storage.local.get('learning');
      return (data.learning as {games?:string[]}|undefined)?.games?.length ?? 0;
    }),{timeout:10000}).toBe(1);
    await expect.poll(async()=>worker.evaluate(async()=>{
      const data=await chrome.storage.local.get('learningStatus');
      return (data.learningStatus as {status?:string}|undefined)?.status;
    }),{timeout:10000}).toBe('success');
    await expect(page.locator('#cbot-learning-toast')).toContainText('Sonraki maça geçebilirsin');
    await worker.evaluate(async()=>{await chrome.storage.local.set({settings:{enabled:true,depth:8,arrowStyle:'solid',alternatives:true,console:false}});});
    await page.goto('https://www.chess.com/play');
    await expect(page.locator('[data-cbot-overlay]')).toHaveCount(0);
    const popup=await context.newPage();
    await popup.goto(`chrome-extension://${id}/popup.html`);
    await expect(popup.locator('#enabled')).toBeChecked();
    await expect(popup.locator('#playerColor')).toHaveValue('auto');
    await expect(popup.locator('#learningStatus')).toBeVisible();
    await expect(popup.locator('#learningStatus')).toContainText('Son maç öğrenildi');
    await popup.locator('#playerColor').selectOption('black');
    await expect.poll(async()=>worker.evaluate(async()=>{
      const data=await chrome.storage.local.get('settings');
      return (data.settings as {playerColor?:string}|undefined)?.playerColor;
    })).toBe('black');
    await popup.locator('#ratingLevel').selectOption('beginner');
    await expect.poll(async()=>worker.evaluate(async()=>{
      const data=await chrome.storage.local.get('settings');
      return (data.settings as {depth?:number}|undefined)?.depth;
    })).toBe(8);
    await popup.locator('#enabled').uncheck();
    await expect(popup.locator('#status')).toHaveText('Kapalı');
    await expect(popup.locator('#openLastGame')).toBeEnabled();
    await expect(popup.locator('#openLastGame')).toContainText('İnsan maçı yükle (0-1)');
    await popup.goto(`chrome-extension://${id}/analysis.html?lastGame=1`);
    await expect(popup.locator('#pgn')).toHaveValue(/d6/);
    await expect(popup.locator('#status')).toHaveText('İnsan maçı yüklendi');
    await popup.locator('#depth').selectOption('8');
    await popup.locator('#pgn').fill('[Result "1-0"]\n\n1. e4 1-0');
    await popup.locator('#run').click();
    await expect(popup.locator('#status')).toHaveText('Analiz tamamlandı',{timeout:40000});
    await expect(popup.locator('#report')).toBeVisible();
    await expect(popup.locator('#moves tr')).toHaveCount(1);
  } finally {await context?.close(); await rm(dir,{recursive:true,force:true});}
});
test('keeps human-player turn synchronized for white and black orientations',async()=>{
  test.setTimeout(90000);
  const dir=await mkdtemp(join(tmpdir(),'cbot-sync-'));
  const extension=resolve('dist');
  let context:BrowserContext|undefined;
  try {
    context=await chromium.launchPersistentContext(dir,{channel:'chromium',headless:true,
      args:[`--disable-extensions-except=${extension}`,`--load-extension=${extension}`]});
    const worker=context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker');
    await worker.evaluate(async()=>{await chrome.storage.local.set({settings:{enabled:true,depth:8,arrowStyle:'solid',alternatives:true,console:false}});});
    const fixture=positionHtml(['e4','e5']);
    await context.route('https://www.chess.com/**',route=>{
      const path=new URL(route.request().url()).pathname;
      return route.fulfill({contentType:'text/html',body:path==='/play'?'<!doctype html><html><body><p>lobi</p></body></html>':fixture});
    });
    const page=await context.newPage();
    await page.goto('https://www.chess.com/game/live/123');
    const overlay=page.locator('[data-cbot-overlay]');
    async function setPosition(moves:string[],flipped=false) {
      const game=new Chess();
      for(const san of moves) game.move(san);
      const pieces=piecesHtml(game.fen(),flipped), nodes=moveNodesHtml(moves);
      await page.evaluate(({pieces,nodes,flipped})=>{
        const board=document.querySelector('wc-chess-board')!;
        board.innerHTML=pieces;
        board.classList.toggle('flipped',flipped);
        document.querySelector('wc-simple-move-list')!.innerHTML=nodes;
      },{pieces,nodes,flipped});
    }
    await expect(overlay).toBeVisible({timeout:30000});
    await setPosition(['e4','e5','Nf3']);
    await expect(overlay).toHaveCount(0,{timeout:5000});
    await setPosition(['e4','e5','Nf3','Nc6']);
    await expect(overlay).toBeVisible({timeout:15000});
    await page.evaluate(()=>{document.querySelector('[data-cbot-overlay]')?.setAttribute('data-old','1');});
    await setPosition(['e4','e5']);
    await expect.poll(async()=>page.locator('[data-cbot-overlay][data-old="1"]').count(),{timeout:10000}).toBe(0);
    await expect(overlay).toBeVisible({timeout:15000});
    await setPosition(['e4','e5','Nf3','Nc6']);
    await setPosition(['e4','e5','Nf3','Nc6','Bb5']);
    await expect(overlay).toHaveCount(0,{timeout:5000});
    await page.waitForTimeout(1000);
    await expect(overlay).toHaveCount(0);
    await setPosition(['e4'],true);
    await expect(overlay).toBeVisible({timeout:15000});
    await setPosition(['e4','e5'],true);
    await expect(overlay).toHaveCount(0,{timeout:5000});
    await setPosition(['e4','e5','Nf3'],true);
    await expect(overlay).toBeVisible({timeout:15000});
    await setPosition(['e4','e5'],false);
    await page.locator('wc-chess-board').evaluate(el=>el.classList.add('flipped'));
    await expect(overlay).toHaveCount(0,{timeout:5000});
    await setPosition(['e4'],false);
    await expect(overlay).toHaveCount(0,{timeout:5000});
    await setPosition(['e4','e5','Nf3','Nc6']);
    await page.goto('https://www.chess.com/play');
    await expect(overlay).toHaveCount(0,{timeout:5000});
  } finally {await context?.close(); await rm(dir,{recursive:true,force:true});}
});
test('uses player color separately from canvas orientation and fails closed if orientation is unknown',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'cbot-color-'));
  const extension=resolve('dist');
  let context:BrowserContext|undefined;
  try {
    context=await chromium.launchPersistentContext(dir,{channel:'chromium',headless:true,
      args:[`--disable-extensions-except=${extension}`,`--load-extension=${extension}`]});
    const worker=context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker');
    await worker.evaluate(async()=>{await chrome.storage.local.set({settings:{enabled:true,depth:8,arrowStyle:'solid',alternatives:true,console:false,playerColor:'white'}});});
    await context.route('https://www.chess.com/**',route=>route.fulfill({contentType:'text/html',body:webglHtml(['e4','Nf6'],'black')}));
    const page=await context.newPage();
    await page.goto('https://www.chess.com/game/123456789');
    const overlay=page.locator('[data-cbot-overlay]');
    await expect(overlay).toBeVisible({timeout:30000});
    const flippedLabel=await overlay.innerText();
    const flippedFrom=flippedLabel.match(/([a-h][1-8]) →/)![1];
    const flippedHighlight=page.locator('[data-cbot-overlay] svg rect[opacity=".30"]');
    expect(Number(await flippedHighlight.getAttribute('x'))).toBeCloseTo(7-(flippedFrom.charCodeAt(0)-97)+.5-.48,2);
    expect(Number(await flippedHighlight.getAttribute('y'))).toBeCloseTo(Number(flippedFrom[1])-1+.5-.48,2);
    await page.locator('wc-simple-move-list').evaluate(el=>{el.innerHTML='<span class="node" data-node="0-1">e4</span>';});
    await expect(overlay).toHaveCount(0,{timeout:5000});
    await worker.evaluate(async()=>{await chrome.storage.local.set({settings:{enabled:true,depth:8,arrowStyle:'solid',alternatives:true,console:false,playerColor:'black'}});});
    await expect(overlay).toBeVisible({timeout:15000});
    await page.locator('wc-simple-move-list').evaluate(el=>{el.innerHTML='<span class="node" data-node="0-1">e4</span><span class="node" data-node="0-2">Nf6</span>';});
    await expect(overlay).toHaveCount(0,{timeout:5000});
    await worker.evaluate(async()=>{await chrome.storage.local.set({settings:{enabled:true,depth:8,arrowStyle:'solid',alternatives:true,console:false,playerColor:'white'}});});
    await page.locator('wc-chess-board').evaluate(el=>el.removeAttribute('data-orientation'));
    await page.locator('wc-simple-move-list').evaluate(el=>{el.innerHTML='<span class="node" data-node="0-1">e4</span><span class="node" data-node="0-2">g6</span>';});
    await worker.evaluate(async()=>{await chrome.storage.local.set({settings:{enabled:true,depth:8,arrowStyle:'solid',alternatives:true,console:false,playerColor:'auto'}});});
    await expect(overlay).toHaveCount(0,{timeout:5000});
    await worker.evaluate(async()=>{await chrome.storage.local.set({settings:{enabled:true,depth:8,arrowStyle:'solid',alternatives:true,console:false,playerColor:'white'}});});
    await expect(overlay).toBeVisible({timeout:15000});
    const whiteLabel=await overlay.innerText();
    const whiteFrom=whiteLabel.match(/([a-h][1-8]) →/)![1];
    const whiteHighlight=page.locator('[data-cbot-overlay] svg rect[opacity=".30"]');
    expect(Number(await whiteHighlight.getAttribute('x'))).toBeCloseTo(whiteFrom.charCodeAt(0)-97+.5-.48,2);
    expect(Number(await whiteHighlight.getAttribute('y'))).toBeCloseTo(8-Number(whiteFrom[1])+.5-.48,2);
    await page.locator('wc-simple-move-list').evaluate(el=>{el.innerHTML='<span class="node" data-node="0-1">e4</span>';});
    await worker.evaluate(async()=>{await chrome.storage.local.set({settings:{enabled:true,depth:8,arrowStyle:'solid',alternatives:true,console:false,playerColor:'black'}});});
    await expect(overlay).toBeVisible({timeout:15000});
    const blackLabel=await overlay.innerText();
    const blackFrom=blackLabel.match(/([a-h][1-8]) →/)![1];
    const blackHighlight=page.locator('[data-cbot-overlay] svg rect[opacity=".30"]');
    expect(Number(await blackHighlight.getAttribute('x'))).toBeCloseTo(7-(blackFrom.charCodeAt(0)-97)+.5-.48,2);
    expect(Number(await blackHighlight.getAttribute('y'))).toBeCloseTo(Number(blackFrom[1])-1+.5-.48,2);
  } finally {await context?.close(); await rm(dir,{recursive:true,force:true});}
});

