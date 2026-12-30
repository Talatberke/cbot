import { chromium } from '@playwright/test';
const browser=await chromium.launch({channel:'chromium',headless:true});
try {
  const page=await browser.newPage();
  const response=await page.goto('https://www.chess.com/play/computer',{waitUntil:'domcontentloaded',timeout:45000});
  await page.waitForTimeout(5000);
  console.log('status',response?.status(),'url',page.url(),'title',await page.title());
  console.log(await page.evaluate(()=>({
    boards:[...document.querySelectorAll('wc-chess-board, chess-board, .chessboard, .board')].map(e=>({tag:e.tagName,cls:e.className,attrs:[...e.attributes].map(a=>[a.name,a.value]),pieces:e.querySelectorAll('.piece').length})).slice(0,5),
    bots:[...document.querySelectorAll('[data-bot-id], [data-testid="bot-name"], [data-test-element="bot-name"], .bot-name, .bot-info, .bot-profile, .computer-persona')].map(e=>e.outerHTML.slice(0,350)).slice(0,8),
    text:document.body.innerText.slice(0,1200)
  })));
} finally {await browser.close();}
