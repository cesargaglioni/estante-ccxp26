import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import Pocket from './dist/pocket-model.js';
import Fair from './dist/fair-model.js';
const place=['A25','N08','K34','G03','C05'];
const measures=(start,stops)=>stops.reduce((cost,b,i)=>cost+Pocket.leg(i?stops[i-1]:start,b).length,0);
function permutations(a){return a.length?a.flatMap((x,i)=>permutations(a.filter((_,j)=>i!==j)).map(t=>[x,...t])):[[]];}
const p=Pocket.plan('entrada',place);
assert.ok(p.exact&&p.length<=p.baseline);
assert.deepEqual(new Set(p.stops),new Set(place));
assert.equal(p.length,Math.min(...permutations(place).map(stops=>measures(p.start,stops))));
const h=Pocket.plan('N08',Object.keys(Fair.pos).filter((_,i)=>i%9===0).concat('N08','B00'));
assert.ok(!h.exact&&h.length<=h.baseline);
assert.equal(new Set(h.stops).size,h.stops.length);
assert.ok(!h.stops.includes('N08')&&!h.stops.includes('B00'));
assert.deepEqual(Pocket.plan('A25',['A25']).stops,[]);
assert.equal(Pocket.cents('1.234,56'),123456);
assert.equal(Pocket.cents('49,90'),4990);
assert.equal(Pocket.cents(''),null);
assert.equal(Pocket.cents('-2'),undefined);
assert.equal(Pocket.cents('12,345'),undefined);
const src='https://site.example/?code=not-shareable#old';
const link=Pocket.url(src,'obra','obra:catálogo|editora');
assert.equal(new URL(link).search,'');
assert.equal(decodeURIComponent(new URL(link).hash),'#obra=obra:catálogo|editora');
const [a,b,c,d,e]=[
{date:'2026-12-04',time:'17:00'},
{date:'2026-12-04',time:'17:00'},
{date:'2026-12-05',time:'14:00',end:'16:00'},
{date:'2026-12-05',time:'15:00'},
{date:'2026-12-05',time:'16:00'}
];
assert.deepEqual(Pocket.conflicts([a,b,c,d,e,{date:c.date,time:''}]),[[a,b],[c,d]]);
const data=JSON.parse(await readFile(new URL('./dist/feira.json',import.meta.url),'utf8'));
for(const e of [...data.discovery.entries,...data.discovery.commissions,...data.discovery.routes.flatMap(r=>r.stops)]){
 assert.match(e.source,/^https:\/\//);if(e.table)assert.ok(Fair.tables(e.table).length,e.table);
}
console.log(data.discovery.entries.length+' leituras; '+data.discovery.commissions.length+' anúncios de commissions; '+data.discovery.routes.length+' curadorias. Rota exata contra permutação, aproximação, conflitos e valores verificados.');
