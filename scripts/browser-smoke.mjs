import { chromium } from '@playwright/test';
import { mkdtemp,rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join,resolve } from 'node:path';
const browsers=[
 ['Chrome','C:/Program Files/Google/Chrome/Application/chrome.exe'],
 ['Edge','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe']
];
for(const [name,path] of browsers) {
 const dir=await mkdtemp(join(tmpdir(),'cbot-smoke-')); let context;
 try {
  const ext=resolve('dist');
  context=await chromium.launchPersistentContext(dir,{executablePath:path,headless:true,ignoreDefaultArgs:['--disable-extensions'],args:name==='Chrome'?['--enable-unsafe-extension-debugging']:['--disable-extensions-except='+ext,'--load-extension='+ext]});
  if(name==='Chrome') { const cdp=await context.browser().newBrowserCDPSession(); await cdp.send('Extensions.loadUnpacked',{path:ext}); }
  const sw=context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker',{timeout:10000});
  const page=await context.newPage();await page.goto(new URL('popup.html',sw.url()).href);
  console.log(name,'loaded:',await page.title(),'enabled:',await page.locator('#enabled').isChecked());
 } catch(e) {console.log(name,'smoke unavailable:',String(e).split('\n')[0]);process.exitCode=1;}
 finally {await context?.close();await rm(dir,{recursive:true,force:true});}
}


