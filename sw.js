const CACHE="lsa-v77";
const SHELL=["./","./index.html","./manifest.json","./icon-192.png","./icon-512.png","./apple-touch-icon.png","./icon.svg","./lunar.js","https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.1"];
self.addEventListener("install",e=>{e.waitUntil(caches.open(CACHE).then(c=>Promise.allSettled(SHELL.map(u=>c.add(u)))));self.skipWaiting();});
self.addEventListener("activate",e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>clients.claim()));});
self.addEventListener("fetch",e=>{
  if(e.request.method!=="GET") return;
  const url=new URL(e.request.url);
  // Only cache the app shell and the Supabase library. Never cache API/auth
  // responses: they carry personal data and must not survive logout.
  const cacheable=url.origin===self.location.origin||SHELL.includes(e.request.url);
  if(!cacheable) return;
  e.respondWith((async()=>{
    const ctrl=new AbortController();
    const timer=setTimeout(()=>ctrl.abort(),5000);
    try{
      const r=await fetch(e.request,{signal:ctrl.signal});
      if(!r.ok) throw new Error("HTTP "+r.status);
      if(!url.search){ const copy=r.clone(); caches.open(CACHE).then(c=>c.put(e.request,copy)); }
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
