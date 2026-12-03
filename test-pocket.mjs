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
// Preserve an old browser's single-table selections, and keep a shared table as one visit.
const legacy={start:'entrada',choices:['N08','B39','N08'],optimized:true};
assert.deepEqual(Pocket.restoreRoute(legacy).choices,['N08','B39']);
assert.deepEqual(Pocket.restoreRoute(legacy).result.stops,Pocket.plan('entrada',['N08','B39']).stops);
const shared={start:'entrada',choices:['M09','M09-10','M10','B39'],optimized:true};
const restored=Pocket.restoreRoute(JSON.parse(JSON.stringify(shared)));
assert.deepEqual(restored.choices,['M09-10','B39']);
assert.deepEqual(new Set(restored.result.stops),new Set(['M09','B39']));
assert.deepEqual(Pocket.plan('M10',restored.choices).stops,['B39']);
assert.deepEqual(Pocket.destinations(['c00','M09-N10','B09-03',' N8 ','C07-10']),['N08']);
assert.deepEqual(Pocket.restoreRoute({start:'U01',choices:[],optimized:true}),{choices:[],start:'entrada',skip:[],result:null});
assert.equal(Pocket.restoreRoute({...shared,optimized:false}).result,null);
// Mesas visitadas quando a rota foi traçada ficam fora ao restaurar.
const skipped=Pocket.restoreRoute({start:'M10',choices:['M09-10','B39','N08'],optimized:true,skip:['N08']});
assert.deepEqual(skipped.skip,['N08']);
assert.deepEqual(skipped.result.stops,['B39']);
assert.deepEqual(Pocket.restoreRoute({start:'entrada',choices:['N08'],optimized:true,skip:['N08']}).result,null);
// Lista compartilhada por link.
const listIds=['obra:astronauta: integral vol. 2|panini / graphic msp','artista:rafael grampa','evento:grampa','obra:a bandoleira|'];
const packed=Pocket.packList([...listIds,'evento:grampa','outro:x']);
assert.ok(!/[ #?&]/.test(packed),'o fragmento não tem espaço, #, ? nem &');
assert.deepEqual(Pocket.unpackList(packed),listIds);
assert.deepEqual(Pocket.unpackList('x:1,o:,%E0%A4%A,e:ok,a:j+o'),['evento:ok','artista:j o']);
assert.deepEqual(Pocket.unpackList(''),[]);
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
// "Meu dia": sessões do dia na hora, mesas pendentes na ordem da rota até a próxima sessão, pulseira em destaque.
{
 const now=Date.parse('2026-12-05T14:00:00-03:00');
 const day=Pocket.dayPlan({now,sessions:[
  {id:'a',date:'2026-12-05',time:'15:00',who:'A'},{id:'b',date:'2026-12-05',time:'13:30',who:'B'},
  {id:'c',date:'2026-12-05',time:'10:00',who:'C'},{id:'u',date:'2026-12-05',time:'',who:'U'},
  {id:'g',date:'2026-12-06',time:'15:00',accessKind:'pulseira',who:'G'},{id:'o',date:'2026-12-04',time:'15:00',accessKind:'pulseira',who:'O'}],
  places:[{id:'x',title:'X',table:'N08'},{id:'y',title:'Y',tables:['A01']},{id:'z',title:'Z',table:''},{id:'w',title:'W',table:'B02',visited:true},{id:'v',title:'V',table:'N39-40'},{id:'t',title:'T',table:'N40'}]});
 assert.deepEqual(day.live.map(s=>s.id),['b']);
 assert.deepEqual(day.past.map(s=>s.id),['c']);
 assert.deepEqual(day.untimed.map(s=>s.id),['u']);
 assert.deepEqual(day.coming.map(c=>[c.session.id,new Date(c.leaveAt).toISOString()]),[['a','2026-12-05T17:45:00.000Z']]);
 assert.equal(day.window.next.id,'a');
 assert.equal(day.window.until,day.coming[0].leaveAt);
 assert.deepEqual(day.window.stops.map(s=>[s.table,s.items.map(i=>i.id)]),[['N39-40',['v','t']],['N08',['x']],['A01',['y']]],'mesa dupla agrupa; da entrada, N antes de A');
 assert.deepEqual(day.unplaced.map(p=>p.id),['z']);
 assert.ok(!day.window.stops.some(s=>s.items.some(i=>i.id==='w')),'visitada sai');
 assert.deepEqual(day.wristbands.map(s=>s.id),['g'],'pulseira de dia passado não aparece');
 assert.equal(day.empty,false);
 const from=Pocket.dayPlan({now,places:[{id:'x',title:'X',table:'N08'},{id:'y',title:'Y',table:'A01'}],start:'A01'});
 assert.deepEqual(from.window.stops.map(s=>s.table),['A01','N08'],'partida na mesa: ela abre a lista');
 assert.equal(from.window.until,null);
 assert.equal(Pocket.dayPlan({now}).empty,true);
 const soon=Pocket.dayPlan({now,sessions:[{id:'s',date:'2026-12-05',time:'14:05',who:'S'}]});
 assert.equal(soon.coming[0].leaveAt,now,'sem folga: saia agora');
}
