import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';

function lsaServiceWorkerPlugin(): Plugin {
  return {
    name: 'lsa-service-worker',
    apply: 'build',
    generateBundle(_options, bundle) {
      const hash = crypto.createHash('sha256');
      const assetFiles: string[] = [];

      for (const [fileName, chunk] of Object.entries(bundle).sort(([a], [b]) => a.localeCompare(b))) {
        if (fileName === 'sw.js') continue;
        assetFiles.push(`./${fileName}`);
        hash.update(fileName);
        if (chunk.type === 'chunk') {
          hash.update(chunk.code);
        } else if (typeof chunk.source === 'string') {
          hash.update(chunk.source);
        } else {
          hash.update(chunk.source);
        }
      }

      const publicFiles = [
        'manifest.json',
        'icon-192.png',
        'icon-512.png',
        'apple-touch-icon.png',
        'icon.svg',
        'lunar.js'
      ];
      for (const name of publicFiles) {
        const full = path.resolve(process.cwd(), 'public', name);
        if (fs.existsSync(full)) {
          hash.update(name);
          hash.update(fs.readFileSync(full));
        }
      }

      const version = hash.digest('hex').slice(0, 8);
      const shell = Array.from(
        new Set([
          './',
          './index.html',
          ...publicFiles.map((f) => `./${f}`),
          ...assetFiles
        ])
      );

      const swSource = `const CACHE="lsa-${version}";
const SHELL=${JSON.stringify(shell)};
const isImmutable=(p)=>p.includes("/assets/")||/\\.(png|svg|ico|woff2?)$/i.test(p)||p.endsWith("/lunar.js");
self.addEventListener("install",e=>{
  e.waitUntil(caches.open(CACHE).then(c=>Promise.allSettled(SHELL.map(u=>c.add(u)))));
  self.skipWaiting();
});
self.addEventListener("activate",e=>{
  e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>clients.claim()));
});
self.addEventListener("fetch",e=>{
  if(e.request.method!=="GET") return;
  const url=new URL(e.request.url);
  // Only cache same-origin app shell & static assets. Never cache Supabase API/auth traffic.
  if(url.origin!==self.location.origin) return;
  if(!url.search&&isImmutable(url.pathname)){
    e.respondWith((async()=>{
      const hit=await caches.match(e.request);
      if(hit) return hit;
      const ctrl=new AbortController();
      const timer=setTimeout(()=>ctrl.abort(),5000);
      try{
        const r=await fetch(e.request,{signal:ctrl.signal});
        if(!r.ok) throw new Error("HTTP "+r.status);
        const copy=r.clone();
        caches.open(CACHE).then(c=>c.put(e.request,copy)).catch(()=>{});
        return r;
      }catch(_){
        return Response.error();
      }finally{
        clearTimeout(timer);
      }
    })());
    return;
  }
  e.respondWith((async()=>{
    const ctrl=new AbortController();
    const timer=setTimeout(()=>ctrl.abort(),3500);
    try{
      const r=await fetch(e.request,{signal:ctrl.signal});
      if(!r.ok) throw new Error("HTTP "+r.status);
      if(!url.search){
        const copy=r.clone();
        caches.open(CACHE).then(c=>c.put(e.request,copy)).catch(()=>{});
      }
      return r;
    }catch(_){
      return (await caches.match(e.request,{ignoreSearch:true}))
        || (e.request.mode==="navigate" ? await caches.match("./index.html") : null)
        || Response.error();
    }finally{
      clearTimeout(timer);
    }
  })());
});
`;

      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: swSource
      });
    }
  };
}

export default defineConfig({
  base: './',
  plugins: [svelte(), lsaServiceWorkerPlugin()],
  build: {
    target: 'es2022',
    outDir: 'dist',
    emptyOutDir: true
  }
});
