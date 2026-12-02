import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import SavedStops from './dist/saved-stops.js';

const title = 'A Revolução Felino-Brasileira';
const id = 'obra:revolucao|editora', oldId = 'obra:revolucao antiga|editora';
const original = {id,title,type:'Obra',place:'Apresentação',tables:['N39-40'],artistTables:['J06'],price:'R$ 49,90',source:'https://editora.example/'};
const corrected = {...original,place:'',tables:[],price:''};
const session = {id:'evento:sessao',date:'2026-12-05',time:'18:00',accessKind:'pulseira',title:'Sessão'};
const current = new Map([[id,corrected]]);
const canonical = key=>key===oldId?id:key;
let disk = {[oldId]:{...original,id:oldId},[id]:original,[session.id]:session};
let writes=0, refuse=false;
function open() {
  return SavedStops.open({
    read:()=>structuredClone(disk),
    write:items=>{if(refuse)throw Error('storage unavailable');disk=structuredClone(items);writes++;},
    canonicalId:canonical
  });
}
const resolve = key=>current.get(key);
let stops=open();
assert.equal(stops.list().length,2);
assert.ok(stops.has(oldId)&&stops.has(id));
assert.equal(stops.list().find(item=>item.title===title).price,'R$ 49,90');
assert.equal(writes,0);
stops.refresh(false,resolve);
assert.equal(writes,0);
stops.refresh(true,resolve);
assert.equal(writes,1);
assert.deepEqual(stops.list().find(item=>item.title===title),corrected);
assert.ok(stops.list().find(item=>item.id===session.id).outsideGuide);
stops.refresh(true,resolve);
assert.equal(writes,1);
stops=open();
stops.refresh(false,resolve);
assert.equal(stops.list().find(item=>item.title===title).price,'');
assert.ok(stops.list().find(item=>item.id===session.id).outsideGuide);
current.set(session.id,session);
stops.refresh(true,resolve);
assert.ok(!stops.list().find(item=>item.id===session.id).outsideGuide);
assert.equal(writes,2);

// An existing second tab adds a favorite before the removal in this tab.
const second=open();
const artist={id:'artista:janis',type:'Artista',title:'Janis'};
second.set(artist,true);
stops.set({...original,id:oldId},false);
assert.ok(!stops.has(id)&&!stops.has(oldId));
assert.ok(Object.hasOwn(disk,artist.id)&&Object.hasOwn(disk,session.id));
// A failed write keeps the visit usable. Recover without overwriting a change by another tab.
refuse=true;
assert.equal(stops.set(original,true),false);
assert.ok(stops.has(id));
refuse=false;
delete disk[artist.id];
stops.set(session,false);
assert.ok(Object.hasOwn(disk,id)&&!Object.hasOwn(disk,artist.id)&&!Object.hasOwn(disk,session.id));

const legacy=JSON.parse(await readFile(new URL('./qa/saved-v8.json',import.meta.url),'utf8'));
disk=legacy['estante26-roteiro-v1'];
stops=open();
assert.equal(stops.list().length,2);
assert.equal(stops.list().find(item=>item.type==='Obra').table,'M05');
refuse=true;
assert.equal(stops.refresh(true,()=>undefined),false);
assert.ok(stops.list().every(item=>item.outsideGuide));
assert.ok(Object.values(disk).every(item=>!item.outsideGuide));
stops.refresh(false,()=>{throw Error('partial load must not replace a saved stop');});
assert.ok(stops.list().every(item=>item.outsideGuide));

// A damaged entry (null, text, list) is ignored instead of breaking every screen, and the next write drops it.
refuse=false;
disk={broken:null,text:'abc',list:[1],[id]:original};
stops=open();
assert.deepEqual(stops.list().map(item=>item.id),[id]);
assert.ok(stops.refresh(true,resolve));
assert.ok(stops.set(session,true));
assert.deepEqual(Object.keys(disk).sort(),[session.id,id].sort());

console.log('Paradas salvas: entradas danificadas, recuperação parcial, retirada, reativação, aliases e gravações concorrentes verificadas.');
