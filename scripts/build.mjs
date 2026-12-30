import { build } from 'vite';
import { readFile,writeFile } from 'node:fs/promises';
const common={configFile:false,base:'./'};
await build({...common,build:{outDir:'dist',emptyOutDir:true,rollupOptions:{
  input:{popup:'popup.html',offscreen:'offscreen.html',analysis:'analysis.html',background:'src/background.ts'},
  output:{entryFileNames:'[name].js',chunkFileNames:'assets/[name]-[hash].js',assetFileNames:'assets/[name]-[hash][extname]'}
}}});
await build({...common,publicDir:false,build:{outDir:'dist',emptyOutDir:false,lib:{
  entry:'src/content/index.ts',name:'CBotContent',formats:['iife'],fileName:()=> 'content.js'
}}});
const manifest=JSON.parse((await readFile('manifest.json','utf8')).replace(/^\uFEFF/,''));
await writeFile('dist/manifest.json',JSON.stringify(manifest,null,2)+'\n');

