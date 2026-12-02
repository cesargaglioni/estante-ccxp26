import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import Fair from './dist/fair-model.js';
const read=(name)=>readFile(new URL('./dist/'+name,import.meta.url),'utf8');
const catalog=JSON.parse(await read('catalog.json')),fair=JSON.parse(await read('feira.json'));
assert.deepEqual(Fair.tables('N08'),['N08']);
assert.deepEqual(Fair.tables('N39–40'),['N39','N40']);
assert.deepEqual(Fair.tables('C00'),[]);
assert.deepEqual(Fair.tables('N40-01'),[]);
assert.deepEqual(Fair.tables('I01-02'),['I01','I02']);
assert.equal(Fair.spDay(new Date('2026-12-05T02:01:00Z')),'2026-12-04');
assert.equal(Fair.priceKind('R$ 47,90 (pré-venda)'), 'Pré-venda · não é preço de feira');
assert.ok(Fair.ordered({date:'2026-12-05',time:''},{date:'2026-12-05',time:'18:00'})>0);
for(const p of catalog.people)if(p.table)assert.ok(Fair.tables(p.table).length,p.table);
assert.equal(new Set(fair.events.map(e=>e.id)).size,fair.events.length);
for(const e of fair.events){assert.match(e.date,/^2026-12-0[2-6]$/);assert.match(e.time,/^(\d{2}:\d{2})?$/);assert.match(e.source,/^https:\/\//);assert.ok(e.access&&e.place);}
const catalogTitles=new Set(catalog.people.flatMap(a=>a.works.map(w=>w.title)));
for(const [title,entries] of Object.entries(fair.locations)){
 assert.ok(catalogTitles.has(title)||fair.events.some(e=>e.work===title),title);
 for(const e of entries){assert.match(e.source,/^https:\/\//);if(e.table)assert.ok(Fair.tables(e.table).length,e.table);}
}
const origin='https://example.test/',callbacks={},entries=new Map();
let disconnected=false, redirected=false;
const caches={open:async name=>{
 if(!entries.has(name))entries.set(name,new Map());
 const items=entries.get(name);
 return {match:async url=>items.get(url)?.clone(),put:async (url,r)=>items.set(url,r.clone())};
},keys:async()=>[...entries.keys()],delete:async name=>entries.delete(name)};
const fetch=async request=>{
 if(disconnected)throw new TypeError('offline');
 if(redirected)return {ok:true,redirected:true};
 const u=new URL(typeof request==='string'?request:request.url);
 assert.equal(u.origin,new URL(origin).origin);
 return new Response(await read(u.pathname.slice(1)||'index.html'));
};
runInNewContext(await read('feira-sw.js'),{URL,fetch,caches,self:{registration:{scope:origin},addEventListener:(k,v)=>callbacks[k]=v}});
async function prepare(){
 let ack,done;
 callbacks.message({data:{kind:'PREPARE'},ports:[{postMessage:x=>ack=x.ok}],waitUntil:p=>done=p});
 await done;return ack;
}
assert.equal(await prepare(),true);
assert.equal([...entries.values()][0].size,10);
redirected=true;assert.equal(await prepare(),false);redirected=false;
disconnected=true;
async function simulateFetch(url,mode='cors'){
 let promise;callbacks.fetch({request:{url,mode,method:'GET'},respondWith:r=>promise=r});return promise&&await promise;
}
assert.match(await (await simulateFetch(origin,'navigate')).text(),/id="fair-stops"/);
assert.equal((await (await simulateFetch(origin+'catalog.json')).json()).people.length,catalog.people.length);
assert.equal(await simulateFetch('https://outside.test/style.css'),undefined);
console.log(`Feira: ${fair.events.length} compromissos; ${Object.keys(fair.locations).length} títulos com evidências; ${Object.keys(Fair.pos).length} códigos de mesa. Cache sem rede verificado.`);
