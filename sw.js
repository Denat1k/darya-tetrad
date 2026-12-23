// Офлайн: приложение целиком в кэше; сначала сеть (чтобы приходили обновления), без сети — из кэша
const V='tetrad-v14';
const FILES=['./','./index.html','./app.js','./stickers.js','./fonts/Caveat.ttf','./orb-gl.js','./vendor/three.module.min.js','./manifest.webmanifest','./icons/icon-192.png','./icons/icon-512.png','./icons/apple-touch-icon.png',
  './fonts/CormorantGaramond-500.ttf','./fonts/CormorantGaramond-500i.ttf','./fonts/CormorantGaramond-600.ttf','./fonts/Montserrat-400.ttf','./fonts/Montserrat-500.ttf','./fonts/Montserrat-600.ttf'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(FILES)));self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==V).map(k=>caches.delete(k)))));self.clients.claim()});
self.addEventListener('fetch',e=>{if(e.request.method!=='GET')return;
  e.respondWith(fetch(e.request,{cache:'no-cache'}).then(r=>{const cp=r.clone();caches.open(V).then(c=>c.put(e.request,cp));return r}).catch(()=>caches.match(e.request,{ignoreSearch:true}).then(r=>r||caches.match('./index.html'))))});
