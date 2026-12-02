import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const load=async n=>JSON.parse(await readFile(new URL('./dist/'+n+'.json',import.meta.url),'utf8'));
const [catalog,fair]=await Promise.all([load('catalog'),load('feira')]);
const p=new Set(catalog.people.map(i=>i.name)), values=Object.entries(fair.instagram);
assert.ok(values.length>=350);
for(const [name,row] of values){
 assert.ok(p.has(name),name);
 assert.match(row.handle,/^[A-Za-z0-9_.]{1,30}$/);
 assert.equal(new URL(row.source).protocol,'https:');
}
const dupes=new Map();
for(const [name,row] of values){const key=row.handle.toLowerCase();if(!dupes.has(key))dupes.set(key,[]);dupes.get(key).push([name,row]);}
for(const [handle,same] of dupes)if(same.length>1)assert.ok(same.every(([,r])=>r.scope),handle);
console.log(values.length+' perfis públicos ligados a fichas do catálogo.');
