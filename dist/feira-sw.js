"use strict";
const prefix="estante26-offline-", version=prefix+"feira3";
const paths=["./","./style.css?v=feira3","./app.js?v=feira3","./fair-model.js?v=1","./fair-ui.js?v=3","./feira.json?v=3","./catalog.json","./capa-gibi.svg","./pocket-model.js?v=1","./pocket-ui.js?v=1","./edition-model.js?v=1"];
const scope=self.registration.scope;
const urls=paths.map(p=>new URL(p,scope).href), home=urls[0];
self.addEventListener("install",e=>e.waitUntil(self.skipWaiting()));
self.addEventListener("activate",e=>e.waitUntil(self.clients.claim()));
async function prepare(){
 const files=await Promise.all(urls.map(async (url,i)=>{
  const r=await fetch(url,{credentials:"same-origin",cache:"reload"});
  if(!r.ok||r.redirected||r.type==="opaque")throw Error("Asset unavailable");
  const sample=await r.clone().text();
  if((i===0&&!sample.includes('id="fair-stops"'))||(i>0&&sample.trimStart().startsWith("<!DOCTYPE html"))||
    (i===5&&!Array.isArray(JSON.parse(sample).events))||(i===6&&!Array.isArray(JSON.parse(sample).people)))throw Error("Unexpected asset");
  return [url,r];
 }));
 const c=await caches.open(version);
 await Promise.all(files.map(([url,response])=>c.put(url,response)));
 await Promise.all((await caches.keys()).filter(k=>k.startsWith(prefix)&&k!==version).map(k=>caches.delete(k)));
}
self.addEventListener("message",e=>{
 if(e.data?.kind!=="PREPARE"||!e.ports?.[0])return;
 e.waitUntil(prepare().then(()=>e.ports[0].postMessage({ok:true})).catch(()=>e.ports[0].postMessage({ok:false})));
});
self.addEventListener("fetch",e=>{
 if(e.request.method!=="GET")return;
 const u=new URL(e.request.url);
 const navigation=e.request.mode==="navigate"&&new URL(scope).origin===u.origin&&[new URL(scope).pathname,new URL("index.html",scope).pathname].includes(u.pathname);
 if(!navigation&&!urls.includes(u.href))return;
 e.respondWith(fetch(e.request).catch(async err=>{
  const keys=(await caches.keys()).filter(k=>k.startsWith(prefix)).sort(k=>k===version?-1:1);
  for(const k of keys){const hit=await (await caches.open(k)).match(navigation?home:u.href);if(hit)return hit;}
  throw err;
 }));
});
