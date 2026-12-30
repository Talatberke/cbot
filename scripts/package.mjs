import { mkdir } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
await mkdir('releases',{recursive:true});
const zip=resolve('releases/cbot-1.0.0.zip');
execFileSync('powershell.exe',['-NoProfile','-Command',
  'Compress-Archive -LiteralPath $env:CBOT_DIST -DestinationPath $env:CBOT_ZIP -Force'],
  {stdio:'inherit',env:{...process.env,CBOT_DIST:resolve('dist'),CBOT_ZIP:zip}});
console.log(zip);
