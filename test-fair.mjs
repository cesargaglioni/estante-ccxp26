import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import Fair from './dist/fair-model.js';
const read=(name)=>readFile(new URL('./dist/'+name,import.meta.url),'utf8');
const catalog=JSON.parse(await read('catalog.json')),fair=JSON.parse(await read('feira.json'));
assert.deepEqual(Fair.tables('N08'),['N08']);
assert.deepEqual(Fair.tables('N39–40'),['N39','N40']);
assert.deepEqual(Fair.tables('C00'),[]);
assert.deepEqual(Fair.tables('N40-01'),[]);
assert.deepEqual(Fair.tables('I01-02'),['I01','I02']);
assert.deepEqual(Fair.tables(' N8 '),['N08']);
assert.deepEqual(Fair.tables('M09-M10'),['M09','M10']);
for(const invalid of ['M09-N10','C07-10','N00-02'])assert.deepEqual(Fair.tables(invalid),[],invalid);
assert.equal(Fair.spDay(new Date('2026-12-05T02:01:00Z')),'2026-12-04');
assert.equal(Fair.priceKind('R$ 47,90 (pré-venda)'), 'Pré-venda · não é preço de feira');
assert.ok(Fair.ordered({date:'2026-12-05',time:''},{date:'2026-12-05',time:'18:00'})>0);
for(const p of catalog.people)if(p.table)assert.ok(Fair.tables(p.table).length,p.table);
assert.equal(new Set(fair.events.map(e=>e.id)).size,fair.events.length);
for(const e of fair.events){assert.match(e.date,/^2026-12-0[2-6]$/);assert.match(e.time,/^(\d{2}:\d{2})?$/);assert.match(e.source,/^https:\/\//);assert.ok(e.access&&e.place);}
const wristbands=fair.events.filter(e=>e.accessKind==='pulseira').map(e=>e.id).sort();
assert.deepEqual(wristbands,['grampa','heroisdc','matere','picolo','taropanini']);
const doubleVenue=fair.events.find(e=>e.id==='heroisdc');
assert.match(doubleVenue.accessSteps[0],/50 primeiros.*nota fiscal/);
assert.match(doubleVenue.accessSteps[1],/18h.*Artists’ Valley.*ponto exato/);
const spohr=fair.events.filter(e=>e.who.includes('Eduardo Spohr')&&e.kind!=='Painel').sort(Fair.ordered);
assert.deepEqual(spohr.map(e=>[e.date,e.time]),[['2026-12-03','17:00'],['2026-12-04','15:00']]);
assert.match(spohr[1].who,/Róger Goulart/);
const early=fair.events.filter(e=>e.accessKind==='entrada-antecipada');
assert.equal(early.length,4);
for(const e of early){assert.match(e.access,/Epic Pass/);assert.match(e.gateSource,/^https:\/\/ccxp\.com\.br\//);}
const catalogTitles=new Set(catalog.people.flatMap(a=>a.works.map(w=>w.title)));
for(const [title,entries] of Object.entries(fair.locations)){
 assert.ok(catalogTitles.has(title)||fair.events.some(e=>e.work===title),title);
 for(const e of entries){assert.match(e.source,/^https:\/\//);if(e.table)assert.ok(Fair.tables(e.table).length,e.table);}
}
console.log(`Feira: ${fair.events.length} compromissos; ${Object.keys(fair.locations).length} títulos com evidências; ${Object.keys(Fair.pos).length} códigos de mesa.`);
