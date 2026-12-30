'use strict';
const files=[
  'index.html','app.webmanifest',
  'app/brand/combopick.svg','app/brand/icon-192.png','app/brand/icon-512.png','app/brand/touch-180.png',
  'app/type/jakarta.ttf','app/type/instrument/font.css','app/style.css',
  'app/menus.generated.js','app/menu-schema.js','app/menu-sync.js','app/menu-feed.js',
  'app/optimizer.js','app/budget.js','app/icons.js','app/sheet.js','app/pickers.js',
  'app/cart-storage.js','app/install.js','app/ui.js','app/analytics.js'
];
const revision='9bb154cdfff70897';

if(typeof module!=='undefined'){
  module.exports={files};
}else{
  const scope=new URL(self.registration.scope);
  const index=new URL('index.html',scope).href;
  const cachePrefix='goigon-shell:'+scope.pathname+':';
  const name=cachePrefix+revision;
  const assets=new Set(files.map(file=>new URL(file,scope).href));

  self.addEventListener('install',event=>{
    event.waitUntil(caches.open(name).then(cache=>
      cache.addAll([...assets].map(url=>new Request(url,{cache:'reload'})))));
  });

  self.addEventListener('activate',event=>{
    event.waitUntil((async()=>{
      const names=await caches.keys();
      await Promise.all(names.filter(key=>key.startsWith(cachePrefix)&&key!==name).map(key=>caches.delete(key)));
      await self.clients.claim();
    })());
  });

  self.addEventListener('fetch',event=>{
    if(event.request.method!=='GET')return;
    const url=new URL(event.request.url);
    if(url.origin!==scope.origin)return;
    const navigation=event.request.mode==='navigate';
    if(navigation&&url.pathname!==scope.pathname&&url.pathname!==new URL(index).pathname)return;
    if(!navigation&&!assets.has(url.href))return;
    event.respondWith((async()=>{
      const cache=await caches.open(name);
      return await cache.match(navigation?index:url.href)||fetch(event.request);
    })());
  });
}
