const PREFIX='rts2-2.5-'+self.registration.scope+'|'
const CACHE=PREFIX+'08-score1'
const core=['./','./index.html','./app.js','./selection.js','./progress.js','./rescue.js','./recovery.html','./library.js','./field.js','./manage.js','./data.js','./drills.js','./instructor.js','./availability.js','./engine.js','./sources.js','./vault.js','./transfer.js','./cloud.js','./google.js','./view.js','./style.css','./app.webmanifest','./mark.svg','./icon-192.png','./icon-512.png']
const keys=core.map(x=>new URL(x,self.registration.scope).href)
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(core.map(url=>new Request(url,{cache:'reload'}))))))
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const key of await caches.keys())if(key.startsWith(PREFIX)&&key!==CACHE)await caches.delete(key)
 await self.clients.claim()
})()))
self.addEventListener('fetch',event=>{
 const req=event.request,url=new URL(req.url)
 if(req.method!=='GET'||!url.href.startsWith(self.registration.scope))return
 url.search=''
 if(!keys.includes(url.href))return
 event.respondWith(caches.open(CACHE).then(async c=>(await c.match(url.href))||fetch(req)))
})
