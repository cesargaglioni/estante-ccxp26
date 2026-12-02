"use strict";
const prefix="estante26-offline-",current=prefix+"v9-";
const paths=["./","./style.css?v=9","./app.js?v=9","./fair-model.js?v=9","./fair-ui.js?v=9","./feira.json?v=9","./catalog.json","./capa-gibi.svg","./pocket-model.js?v=9","./pocket-ui.js?v=9","./edition-model.js?v=9"];
const scope=self.registration.scope,urls=paths.map(p=>new URL(p,scope).href),home=urls[0];
const assetPaths=new Set(urls.slice(1).map(url=>new URL(url).pathname));
self.addEventListener("install",e=>e.waitUntil(self.skipWaiting()));
self.addEventListener("activate",e=>e.waitUntil(self.clients.claim()));
async function prepare(){
 const files=await Promise.all(urls.map(async (url,i)=>{
  const r=await fetch(url,{credentials:"same-origin",cache:"reload"});
  if(!r.ok||r.redirected||r.type==="opaque")throw Error("Recurso indisponível");
  const sample=await r.clone().text();
  if((i===0&&!sample.includes('id="fair-stops"'))||(i>0&&/^\s*<!doctype html/i.test(sample))||
    (i===5&&!Array.isArray(JSON.parse(sample).events))||(i===6&&!Array.isArray(JSON.parse(sample).people)))throw Error("Conteúdo inesperado");
  return [url,r];
 }));
 const savedAt=Date.now(),name=current+savedAt,c=await caches.open(name);
 try{
  // The home entry marks a complete copy and is written last.
  await Promise.all(files.slice(1).map(([url,response])=>c.put(url,response)));
  await c.put(...files[0]);
 }catch(error){await caches.delete(name);throw error;}
 await Promise.all((await caches.keys()).filter(k=>k.startsWith(prefix)&&k!==name).map(k=>caches.delete(k)));
 return savedAt;
}
let pending;
self.addEventListener("message",e=>{
 if(e.data?.kind!=="PREPARE"||!e.ports?.[0])return;
 pending??=prepare().finally(()=>{pending=null;});
 e.waitUntil(pending.then(savedAt=>e.ports[0].postMessage({ok:true,savedAt})).catch(()=>e.ports[0].postMessage({ok:false})));
});
self.addEventListener("fetch",e=>{
 if(e.request.method!=="GET")return;
 const u=new URL(e.request.url);
 if(u.origin!==new URL(scope).origin)return;
 const navigation=e.request.mode==="navigate"&&[new URL(scope).pathname,new URL("index.html",scope).pathname].includes(u.pathname);
 if(!navigation&&!assetPaths.has(u.pathname))return;
 e.respondWith(fetch(e.request).catch(async err=>{
  const keys=(await caches.keys()).filter(k=>k.startsWith(prefix)).sort().reverse();
  for(const k of keys){
   const c=await caches.open(k),index=await c.match(home);
   if(!index)continue;
   const hit=navigation?index:await c.match(u.href);if(hit)return hit;
  }
  throw err;
 }));
});
