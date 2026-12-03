import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createContext,runInContext} from 'node:vm';
import OfflineGuide from './dist/offline-model.js';

const root = new URL('./dist/',import.meta.url);
const scope = 'https://estante.example/guia/';
const url = path => new URL(path,scope).href;
const stores = new Map();
let beforePut = async () => {};
const caches = {
  keys: async () => [...stores.keys()],
  delete: async name => stores.delete(name),
  match: async (address,{cacheName}) => stores.get(cacheName)?.get(address)?.clone(),
  async open(name) {
    if (!stores.has(name)) stores.set(name,new Map());
    const files = stores.get(name);
    return {
      keys: async () => [...files.keys()].map(url=>({url})),
      async put(address,response) {
        await beforePut(address);
        files.set(address,response.clone());
      }
    };
  }
};

const listeners = new Map();
const timers = [];
const lost = TypeError('offline');
let connected = false;
let reply = () => undefined;
const downloads = [];
const fetchOptions = new Map();
async function fetchLocal(request,options) {
  const address = request.url ?? request;
  downloads.push(address);
  if (options) fetchOptions.set(address,options);
  if (!connected) throw lost;
  const override = reply(address);
  if (override) return override;
  const file = new URL(address).pathname.split('/').at(-1) || 'index.html';
  return new Response(await readFile(new URL(file,root)));
}
const workerSource = await readFile(new URL('feira-sw.js',root),'utf8');
const modelSource = await readFile(new URL('offline-model.js',root),'utf8');
const realm = createContext({
  self:{registration:{scope},addEventListener:(name,fn)=>listeners.set(name,fn)},
  importScripts(path) {
    assert.ok(OfflineGuide.inventory(scope).some(entry=>entry.url===url(path)));
    runInContext(modelSource,realm);
  },
  caches,fetch:fetchLocal,URL,Response,Headers,Date,
  // Worker timers run ten times faster here.
  setTimeout:(fn,ms)=>{timers.push(ms);return setTimeout(fn,ms/10);}
});
runInContext(workerSource,realm);

const background = [];
function serve(path,mode='cors',method='GET') {
  let response;
  listeners.get('fetch')({request:{url:url(path),method,mode},respondWith:p=>{response=p;},waitUntil:p=>{background.push(p);}});
  return response;
}
async function prepare() {
  let done, ack;
  listeners.get('message')({
    data:{kind:'PREPARE'},ports:[{postMessage:data=>{ack=data;}}],
    waitUntil:p=>{done=p;}
  });
  await done;
  return ack;
}
async function seed(name,files) {
  const cache = await caches.open(name);
  for (const [path,body] of files) await cache.put(url(path),new Response(body));
}
const home = './';
const history = './changelog.html';
const legacy = 'estante26-offline-feira4';
const v9 = 'estante26-offline-v9-100';
const olderV9 = 'estante26-offline-v9-99';
const incomplete = 'estante26-offline-v10-900';
const otherScope = 'estante26-offline-v9-300';
const index = () => serve('./index.html','navigate');
const unavailable = new Response('Service unavailable',{status:503});

assert.equal(await OfflineGuide.status(caches,scope),undefined);
assert.equal(downloads.length,0,'checking availability never initiates a download');
await assert.rejects(index(),error=>error===lost);
connected=true;reply=()=>unavailable;
assert.equal(await index(),unavailable,'a miss returns the original HTTP response');
assert.equal(await serve(OfflineGuide.dataPaths.catalog),unavailable);
connected=false;
await seed(legacy,[[home,'index v8'],['./app.js?v=feira4','script v8'],['./feira.json?v=4','{"generation":8}']]);
assert.equal(await OfflineGuide.status(caches,scope),undefined,'v8 could write its index before a failed asset write');
await assert.rejects(index(),error=>error===lost);
await seed(legacy,['style.css?v=feira4','fair-model.js?v=1','fair-ui.js?v=4','catalog.json','capa-gibi.svg',
  'pocket-model.js?v=1','pocket-ui.js?v=1','edition-model.js?v=2'].map(path=>[path,'legacy asset']));
assert.equal(await (await index()).text(),'index v8');
assert.equal(await (await serve('./app.js?v=feira4')).text(),'script v8');
assert.equal((await serve('./feira.json?v=4')).headers.get(OfflineGuide.cacheHeader),'8');
await seed(v9,[[home,'index v9'],['./catalog.json','{"generation":9}']]);
await seed(olderV9,[[home,'older v9']]);
await seed(incomplete,[['./catalog.json','unfinished']]);
await seed(otherScope,[['https://estante.example/another/','another guide']]);
assert.equal(await (await index()).text(),'index v9','sort generations and dates numerically; skip incomplete and unrelated copies');
assert.equal((await serve('./catalog.json')).headers.get(OfflineGuide.cacheHeader),'9');
await assert.rejects(serve('./app.js?v=absent'),error=>error===lost,'keep the asset query');
assert.deepEqual(await OfflineGuide.status(caches,scope),{current:false,savedAt:100});
const ready10=OfflineGuide.nameFor(scope,9);
await seed(ready10,[[home,'index v10']]);
assert.equal(await (await index()).text(),'index v10','the newer generation wins even when the old timestamp is larger');
await caches.delete(ready10);

connected=true;
reply=address=>address===url('index.html')?unavailable:new Response('content from the latest deployment');
assert.equal(await (await index()).text(),'index v9');
assert.equal(await (await serve('./catalog.json')).text(),'{"generation":9}','a fallback index loads the data from its own release');
assert.equal(await (await serve('./app.js?v=feira4')).text(),'script v8','legacy cache-busting URL must not receive the current script');
assert.equal(await (await serve('./app.js?v=absent')).text(),'content from the latest deployment','without an exact copy preserve HTTP 200');
const removed=new Response('removed',{status:404});reply=()=>removed;
assert.equal(await serve('./app.js?v=feira4'),removed);
const fairURL = url(OfflineGuide.dataPaths.fair);
const wasSaved = async () => {
  const copy = await OfflineGuide.status(caches,scope);
  assert.deepEqual(copy,{current:false,savedAt:100});
};
for (const bad of [()=>unavailable,()=>new Response('{"events":[]}'),()=>({ok:true,redirected:true})]) {
  reply=address=>address===fairURL?bad():undefined;
  assert.equal((await prepare()).ok,false);
  await wasSaved();
}
reply=address=>address===url(home)?new Response('<html><p id="fair-stops">old release</p></html>'):undefined;
assert.equal((await prepare()).ok,false,'a previous release of the index must not publish a mixed copy');
reply=()=>undefined;
beforePut=async address=>{if(address===fairURL)throw Error('quota exceeded');};
assert.equal((await prepare()).ok,false);
await wasSaved();
assert.deepEqual(new Set(await caches.keys()),new Set([legacy,v9,olderV9,incomplete,otherScope]),'discard staging after a write failure');

// A guide saved before the changelog has a usable home and versioned assets, but no history page.
beforePut=async () => {};
const v10 = 'estante26-offline-v10-200@' + encodeURIComponent(new URL(scope).pathname);
await seed(v10,[[home,'index v10'],['./style.css?v=10','v10 styles']]);
connected=false;
assert.equal(await (await serve('./style.css?v=10')).text(),'v10 styles');
await assert.rejects(serve(history,'navigate'),error=>error===lost);

connected=true;
const homeBody = await readFile(new URL('index.html',root),'utf8');
const historyBody = await readFile(new URL('changelog.html',root),'utf8');
const previousHistory = historyBody.replace('data-guide-generation="' + OfflineGuide.generation + '"','data-guide-generation="10"');
const releaseId = historyBody.match(/\bid="(v\d+-\d+-\d+)"/)?.[1];
assert.ok(releaseId,'the distributed changelog contains a release permalink');
for (const wrongPage of [homeBody,previousHistory]) {
  reply=address=>address===url(history)?new Response(wrongPage):undefined;
  assert.equal((await prepare()).ok,false,'reject home fallback HTML and a changelog from a different generation');
  assert.deepEqual(await OfflineGuide.status(caches,scope),{current:false,savedAt:200});
}
reply=()=>undefined;

// Sem cópia da geração atual, o arquivo versionado vem da rede (uma cópia antiga não serve).
connected=true;reply=()=>new Response('network before publication');
assert.equal(await (await serve(OfflineGuide.inventory(scope).find(entry=>entry.kind==='script').url)).text(),'network before publication');
reply=()=>undefined;

// Stop immediately before publication and check the previous copy during the update.
const writing = Promise.withResolvers(), unblock = Promise.withResolvers();
beforePut=async address=>{
  if(address===url(home)){writing.resolve();await unblock.promise;}
};
downloads.length=0;
const first=prepare(), second=prepare();
await writing.promise;
assert.deepEqual(await OfflineGuide.status(caches,scope),{current:false,savedAt:200});
assert.equal(downloads.length,new Set(downloads).size,'simultaneous requests share the download');
reply=()=>unavailable;
assert.equal(await (await index()).text(),'index v10');
unblock.resolve();
const [one,two]=await Promise.all([first,second]);
assert.equal(one.ok,true);assert.equal(one.generation,OfflineGuide.generation);
assert.equal(one.savedAt,two.savedAt);
assert.deepEqual(await OfflineGuide.status(caches,scope),{current:true,savedAt:one.savedAt});
assert.ok(!stores.has(v10)&&!stores.has(v9)&&!stores.has(legacy),'previous complete copies retire after publication');
assert.ok(stores.has(otherScope),'another guide on the same origin retains its copy');

// #42: a cópia reaproveita o que o navegador já baixou (revalida com o servidor em vez de baixar tudo de novo).
for (const entry of OfflineGuide.inventory(scope)) {
  assert.equal(fetchOptions.get(entry.url)?.cache,'no-cache','o preparo revalida '+entry.url+' sem forçar novo download');
  assert.equal(fetchOptions.get(entry.url)?.credentials,'same-origin');
}

// #41: com a cópia completa da geração atual, os arquivos versionados abrem dela sem esperar a rede.
const versionedEntries = OfflineGuide.inventory(scope).filter(entry=>['script','style','image'].includes(entry.kind));
assert.ok(versionedEntries.some(entry=>entry.url.endsWith('app.js?v='+OfflineGuide.generation)));
connected=true;reply=()=>new Response('network copy');downloads.length=0;
for (const entry of versionedEntries) {
  const response=await serve(entry.url);
  assert.notEqual(await response.text(),'network copy','arquivo versionado da cópia: '+entry.url);
}
assert.equal(downloads.length,0,'nenhum arquivo versionado espera pela rede');
assert.equal(await (await serve('./app.js?v=absent')).text(),'network copy','outra versão do arquivo continua indo à rede');
assert.equal(await (await index()).text(),'network copy','a página continua vindo da rede primeiro');
assert.equal(await (await serve(OfflineGuide.dataPaths.fair)).text(),'network copy','a agenda continua vindo da rede primeiro');
assert.equal(downloads.length,3);

for (const state of ['unavailable','disconnected']) {
  connected=state==='unavailable';reply=()=>unavailable;
  const body=await (await index()).text();
  assert.match(body,/id="fair-stops"/);
  assert.ok(body.includes('href="' + history + '"'),'the home links to the cached changelog');
  const release = await serve(history + '#' + releaseId,'navigate');
  assert.equal(await release.text(),historyBody,'a direct release permalink returns the changelog under the guide scope');
  const assets=Array.from((body+historyBody).matchAll(/<(?:script|link|img)\b[^>]*?\s(?:src|href)="([^"]+)"/g),match=>match[1])
    .filter(path=>new URL(path,scope).origin===new URL(scope).origin);
  assert.ok(assets.some(path=>path.includes('app.js')));
  for (const path of assets) {
    const response=await serve(path);
    assert.ok(response?.ok,'distributed HTML asset '+path);
    assert.ok((await response.text()).length>0,path);
  }
  for (const [kind,path] of Object.entries(OfflineGuide.dataPaths)) {
    const response=await serve(path);
    assert.ok(OfflineGuide.fromCache(response));
    assert.equal(response.headers.get(OfflineGuide.cacheHeader),String(OfflineGuide.generation));
    assert.ok(OfflineGuide.validData(kind,await response.json()));
  }
}
connected=true;
for (const status of [500,502,503,504]) {
  reply=()=>new Response('Unavailable',{status});
  assert.equal((await index()).status,200);
}
for (const status of [302,404,501]) {
  const original=new Response('Origin',{status});reply=()=>original;
  assert.equal(await index(),original);
}
const followed={ok:false,status:503,redirected:true};
reply=()=>followed;assert.equal(await index(),followed);
reply=()=>unavailable;
assert.equal(await serve('./catalog.json?v=absent'),unavailable);
assert.equal(serve('https://external.example/guia/catalog.json'),undefined);
assert.equal(serve('https://estante.example/outside/catalog.json'),undefined);
assert.equal(serve('./other.js'),undefined);
assert.equal(serve(OfflineGuide.dataPaths.catalog,'cors','POST'),undefined);
const restored=new Response('fresh');reply=()=>restored;
assert.equal(await serve(OfflineGuide.dataPaths.catalog),restored);
assert.equal(OfflineGuide.fromCache(restored),false);

// A network that accepts the connection but never answers must not hide a ready copy.
const stalled = Promise.withResolvers();
reply=()=>stalled.promise;background.length=0;
assert.match(await (await index()).text(),/id="fair-stops"/,'a stalled network falls back to the saved home');
const stalledData=await serve(OfflineGuide.dataPaths.catalog);
assert.ok(OfflineGuide.fromCache(stalledData),'stalled data comes from the copy and is marked as cached');
assert.ok(background.length>0,'the network request keeps running in the background');
let settled=false;
const noCopy=serve('./catalog.json?v=absent').then(response=>{settled=true;return response;});
await new Promise(resolve=>setTimeout(resolve,600));
assert.equal(settled,false,'without a matching copy keep waiting for the network');
timers.length=0;
await index();
assert.deepEqual(timers,[2000],'abrir o guia espera a rede por no máximo 2 s');
timers.length=0;
assert.ok(OfflineGuide.fromCache(await serve(OfflineGuide.dataPaths.fair)));
assert.deepEqual(timers,[4000],'os dados esperam a rede por 4 s');
const late=new Response('late but current');stalled.resolve(late);
assert.equal(await noCopy,late);
await Promise.all(background);

// Correção de dados durante a feira: a agenda que chega pela rede substitui a da cópia, sem nova geração.
const fairJSON = JSON.parse(await readFile(new URL('feira.json',root),'utf8'));
fairJSON.events[0].time = '23:45';
connected=true;background.length=0;
reply=address=>address===url(OfflineGuide.dataPaths.fair)?new Response(JSON.stringify(fairJSON)):undefined;
const fresh=await serve(OfflineGuide.dataPaths.fair);
assert.equal((await fresh.json()).events[0].time,'23:45','a página recebe a agenda da rede');
await Promise.all(background);
connected=false;
const kept=await serve(OfflineGuide.dataPaths.fair);
assert.ok(OfflineGuide.fromCache(kept));
assert.equal((await kept.json()).events[0].time,'23:45','sem rede, a cópia já tem a agenda corrigida');
connected=true;background.length=0;
reply=address=>address===url(OfflineGuide.dataPaths.fair)?new Response('{"events":"quebrado"}'):undefined;
await serve(OfflineGuide.dataPaths.fair);await Promise.all(background);
connected=false;
assert.equal((await (await serve(OfflineGuide.dataPaths.fair)).json()).events[0].time,'23:45','dados inválidos não substituem a cópia');
connected=true;reply=()=>undefined;

// O ícone na tela inicial abre o guia sem rede: manifesto, ícones e a página de partida estão na cópia.
const manifest = JSON.parse(await readFile(new URL('manifest.webmanifest',root),'utf8'));
const copied = new Set(OfflineGuide.inventory(scope).map(entry=>entry.url));
assert.ok(copied.has(url('./manifest.webmanifest')));
for (const icon of manifest.icons) assert.ok(copied.has(url(icon.src)),'ícone '+icon.src+' na cópia offline');
assert.ok(manifest.icons.some(icon=>icon.sizes==='192x192')&&manifest.icons.some(icon=>icon.sizes==='512x512'));
assert.equal(new URL(manifest.start_url,scope).href.split('#')[0],url(home),'start_url abre a página guardada');
assert.equal(new URL(manifest.scope,scope).href,scope,'o escopo não muda a origem dos favoritos');
assert.equal(manifest.display,'standalone');

console.log('Guia offline: rede travada, publicação atômica, gerações antigas, atualização concorrente, escopo, dados e recuperação após falhas.');
