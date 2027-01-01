// Réseau d'abord ; le cache ne sert qu'en cas de coupure.
const CACHE_NAME="yelogni7-ticket-studio-v4";
const APP_SHELL=["./","./index.html","./badges.js","./badge.html","./badge.js","./app.js","./tableaux.js","./boot1.js","./boot2.js","./manifest.webmanifest","./icon-192.png","./icon-512.png","./apple-touch-icon.png"];
self.addEventListener("install",e=>e.waitUntil((async()=>{const c=await caches.open(CACHE_NAME);await Promise.all(APP_SHELL.map(p=>c.add(p).catch(()=>{})));await self.skipWaiting()})()));
self.addEventListener("activate",e=>e.waitUntil((async()=>{const k=await caches.keys();await Promise.all(k.filter(n=>n.startsWith("yelogni7-ticket-studio-")&&n!==CACHE_NAME).map(n=>caches.delete(n)));await self.clients.claim()})()));
self.addEventListener("fetch",e=>{const r=e.request;if(r.method!=="GET"||new URL(r.url).origin!==self.location.origin)return;
 e.respondWith((async()=>{const c=await caches.open(CACHE_NAME);try{const res=await fetch(r,{cache:"no-cache"});if(res.ok)c.put(r,res.clone());return res}
  catch{return (await c.match(r))||(await c.match(r,{ignoreSearch:true}))||Response.error()}})())});
