import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';

const root = new URL('./dist/', import.meta.url);
const scope = 'https://estante.example/guia/';
const address = path => new URL(path,scope).href;
const listeners = new Map();
const stores = new Map();
const cacheNameV8 = 'estante26-offline-feira4';
const cacheStorage = {
  keys: async () => [...stores.keys()],
  delete: async name => stores.delete(name),
  async open(name) {
    if (!stores.has(name)) stores.set(name,new Map());
    const files = stores.get(name);
    return {
      put: async (url,response) => files.set(url,response),
      match: async url => files.get(url)?.clone(),
    };
  },
};
const previous = await cacheStorage.open(cacheNameV8);
await previous.put(address('./'),new Response('previous offline index'));
await previous.put(address('./app.js?v=feira4'),new Response('previous offline script'));

let online = false;
let failedPath;
async function fetchLocal(request) {
  if (!online) throw new Error('offline');
  const path = new URL(request.url ?? request).pathname.split('/').at(-1) || 'index.html';
  if (path === failedPath) return new Response('Unavailable',{status:503});
  return new Response(await readFile(new URL(path,root)));
}
runInNewContext(await readFile(new URL('feira-sw.js',root),'utf8'), {
  self: { registration: {scope}, addEventListener: (name,fn) => listeners.set(name,fn) },
  caches: cacheStorage, fetch: fetchLocal, URL, Response, Date,
});

function serve(path,mode='cors') {
  let response;
  listeners.get('fetch')({
    request:{url:address(path),method:'GET',mode},
    respondWith: p => {response=p;},
  });
  return response;
}
async function prepare() {
  let done, message;
  listeners.get('message')({
    data: {kind:'PREPARE'}, ports:[{postMessage:data=>{message=data;}}],
    waitUntil:p=>{done=p;},
  });
  await done;
  return message;
}

assert.equal(await (await serve('./','navigate')).text(),'previous offline index');
assert.equal(await (await serve('./app.js?v=feira4'))?.text(),'previous offline script','existing offline copy works before refresh');
online=true;
failedPath='catalog.json';
assert.equal((await prepare()).ok,false);
assert.ok(stores.has(cacheNameV8),'failed update preserves previous copy');
failedPath=undefined;
assert.equal((await prepare()).ok,true);
failedPath='index.html';
const degraded=await serve('./','navigate');
assert.equal(degraded.status,200,'a prepared guide remains readable when the server returns HTTP 503');
failedPath=undefined;

online=false;
const index=await (await serve('./index.html','navigate')).text();
const assets=[...index.matchAll(/(?:src|href)="([^"#]+\.(?:js|css|svg)(?:\?[^"]*)?)"/g)].map(m=>m[1]);
assert.ok(assets.length>=8);
for (const path of assets) {
  const res=await serve(path);
  assert.ok(res?.ok,'offline asset: '+path);
  assert.ok((await res.text()).length>0,path);
}
const scriptUrl=assets.find(s=>s.startsWith('app.js'));
const script=await (await serve(scriptUrl)).text();
const jsonUrls=[...script.matchAll(/readJSON\(["']([^"']+\.json(?:\?[^"']*)?)["']\)/g)].map(m=>m[1]);
assert.equal(jsonUrls.length,2,'both catalogue data files are checked');
for (const path of jsonUrls) assert.ok(await (await serve(path)).json());
assert.equal(serve('https://example.net/programacao'),undefined,'external links use normal network');
console.log('GUIA OFFLINE: atualização parcial, cópia anterior e navegação com todos os arquivos e dados da edição atual.');
