// Confere a saída de `vercel build` (.vercel/output) sem precisar de conta na Vercel:
// aplica as rotas compiladas aos endereços que o guia pede e exige 200 sem redirect,
// revalidação da página, do service worker e dos dados, e cache de um dia no resto.
// Uso, na raiz, depois de `npx vercel build`: node qa/vercel-output.mjs
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';

const out = new URL('../.vercel/output/',import.meta.url);
const config = JSON.parse(await readFile(new URL('config.json',out),'utf8'));
const shipped = (await readdir(new URL('static/',out))).sort();
const source = (await readdir(new URL('../dist/',import.meta.url))).sort();
assert.deepEqual(shipped,source,'a publicação contém exatamente dist/');

function respond(url) {
  const path = new URL(url,'https://estante.example').pathname;
  const headers = {};
  for (const route of config.routes) {
    if (route.handle) break;
    if (!new RegExp(route.src).test(path)) continue;
    if (route.status) return {status:route.status,headers:route.headers||{}};
    Object.assign(headers,route.headers);
    if (!route.continue) break;
  }
  const file = path === '/' ? 'index.html' : path.slice(1);
  return {status:shipped.includes(file)?200:404,headers};
}

const index = await readFile(new URL('static/index.html',out),'utf8');
const assets = [...index.matchAll(/(?:href|src)="([^"#:]+)"/g)].map(match=>match[1]);
const urls = ['/','/index.html','/feira-sw.js','/catalog.json','/feira.json','/changelog.html','/reportar.html','/manifest.webmanifest','/icon-512.png',...assets.map(asset=>'/'+asset)];
const fresh = /^\/$|\.(html|json|webmanifest)$|^\/feira-sw\.js$/;
for (const url of urls) {
  const {status,headers} = respond(url);
  assert.equal(status,200,`${url} responde 200 sem redirect`);
  assert.equal(headers['X-Content-Type-Options'],'nosniff',url);
  const path = new URL(url,'https://estante.example').pathname;
  assert.equal(headers['Cache-Control'],fresh.test(path)?'no-cache':'public, max-age=86400',url);
}
for (const url of ['/?v=20','/#paradas','/feira-sw.js?v=20']) assert.equal(respond(url).status,200,url);
console.log(`Saída da Vercel: ${urls.length} endereços com status e cache esperados.`);
