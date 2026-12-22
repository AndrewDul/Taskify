const CACHE='taskify-shell-workspace'
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const shell=await caches.open(CACHE)
 const page=await fetch('/',{cache:'reload'})
 const text=await page.clone().text()
  await shell.addAll(['/mark.svg','/tasky.png','/apple.png','/icon192.png','/icon512.png','/manifest.webmanifest',...Array.from(text.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g),m=>m[1])])
 await shell.put('/',page)
 await self.skipWaiting()
})()))
self.addEventListener('activate',ev=>ev.waitUntil((async()=>{
 for(const key of await caches.keys())if(key.startsWith('taskify-shell-')&&key!==CACHE)await caches.delete(key)
 await self.clients.claim()
})()))
self.addEventListener('fetch',ev=>{
 const url=new URL(ev.request.url)
 if(url.origin!==location.origin||url.pathname.startsWith('/api/')||ev.request.method!=='GET')return
 ev.respondWith((async()=>{
  try{
   const fresh=await fetch(ev.request)
   if(fresh.ok&&['script','style','document'].includes(ev.request.destination)){
    const shell=await caches.open(CACHE)
    await shell.put(ev.request,fresh.clone())
   }
   return fresh
  }catch{return (await caches.match(ev.request))||Response.error()}
 })())
})
self.addEventListener('push',ev=>ev.waitUntil((async()=>{
 const info=await fetch('/api/bell',{credentials:'same-origin',cache:'no-store'}).then(r=>r.ok?r.json():{}).catch(()=>({}))
 const messages=info.messages?.length?info.messages:[info]
 await Promise.all(messages.map(message=>self.registration.showNotification('Taskify',{
  body:message.text||'Check your reminders',icon:'/icon192.png',tag:message.tag||'taskify',data:'/'
 })))
})()))
self.addEventListener('notificationclick',event=>{
 event.notification.close()
 event.waitUntil(clients.matchAll({type:'window'}).then(tabs=>tabs.length?tabs[0].focus():clients.openWindow('/')))
})
