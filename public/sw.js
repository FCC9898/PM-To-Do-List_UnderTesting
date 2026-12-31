const cacheName='daylist-1230'
self.addEventListener('install',e=>e.waitUntil(caches.open(cacheName).then(c=>c.addAll(['/','/app.js','/language.js','/english.js','/pm.js','/adventure.js','/room.js','/results.js','/portfolio.js','/task-view.js','/avatar.js','/importer.js','/center.js','/office.js','/office-worker.js','/workflow.js','/icons.js','/style.css','/lake.svg','/moonlake.svg','/theme.js','/192.png','/512.png','/app.webmanifest'])).then(()=>self.skipWaiting())))
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('daylist-')&&k!==cacheName).map(k=>caches.delete(k)))).then(()=>clients.claim())))
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url)
 if(u.origin===location.origin && e.request.method==='GET'&&u.pathname!=='/key')
  e.respondWith(fetch(e.request).catch(()=>caches.match(e.request)))
})
self.addEventListener('push',e=>{
 let payload
 try{payload=e.data?.json()}catch{return}
 if(!payload?.body)return
 const {tag,body}=payload
 e.waitUntil(self.registration.showNotification('Daylist',{body,tag,icon:'/192.png'}))
})
self.addEventListener('notificationclick',e=>{
 e.notification.close()
 const task=e.notification.tag.replace(/-\d+$/,'')
 e.waitUntil(clients.matchAll({type:'window',includeUncontrolled:true}).then(w=>{
  if(!w.length)return clients.openWindow('/#'+task)
  w[0].postMessage({task})
  return w[0].focus()
 }))
})
