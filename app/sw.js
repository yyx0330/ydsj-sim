const CACHE='ydsj-sim-v1';
const ASSETS=['./','./index.html','./style.css','./app.js','./manifest.json','./icon.svg','./icon-192.png','./icon-512.png'];
self.addEventListener('install', e=>{ e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)).then(()=>self.skipWaiting())); });
self.addEventListener('activate', e=>{ e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())); });
self.addEventListener('fetch', e=>{
  if(e.request.method!=='GET') return;
  const url=new URL(e.request.url);
  if(url.origin!==location.origin) return; // 地图瓦片/Leaflet 走网络
  e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request).then(res=>{ const cl=res.clone(); caches.open(CACHE).then(c=>c.put(e.request,cl)); return res; }).catch(()=>caches.match('./index.html'))));
});
