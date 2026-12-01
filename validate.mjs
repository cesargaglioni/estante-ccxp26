import fs from 'node:fs';import assert from 'node:assert/strict';
const d=JSON.parse(fs.readFileSync('dist/catalog.json','utf8'));
assert(d.people.length>=403);
const names=new Set();
for(const p of d.people){assert(p.name&&p.country);assert(!names.has(p.name),p.name);names.add(p.name);assert(p.works.length<=5,p.name);const works=new Set();for(const w of p.works){assert(w.title&&/^https?:\/\//.test(w.url),p.name);assert(!works.has(w.title),p.name+' '+w.title);works.add(w.title);assert(['publicada','anunciada','incerta','inedita'].includes(w.status),p.name);assert(['','lancamento','destaque','previsto'].includes(w.event),p.name);}}
function w(n,q){return d.people.find(x=>x.name===n)?.works.find(x=>x.title.includes(q))}
assert.equal(w('Ivan Reis','Hyde Street Vol. 1').event,'destaque');
assert.equal(w('Jey Nunes','Tristirinhas').event,'destaque');
assert.equal(w('Rafael Albuquerque','variante CCXP26').price,'');
assert.equal(w('Todd McFarlane','Autor Comentada').event,'lancamento');
assert(!w('Anderson Shon','Koé, Zé!'));
console.log(JSON.stringify({profiles:d.people.length,covered:d.people.filter(p=>p.works.length).length,credits:d.people.flatMap(p=>p.works).length}));
const genresPresent=d.people.flatMap(p=>p.works).some(w=>Object.hasOwn(w,'genres'));
if(genresPresent){
  for(const w of d.people.flatMap(p=>p.works)){
    const gs=w.genres ?? [];
    assert(Array.isArray(gs),w.title);
    assert(gs.every(g=>typeof g==='string'&&g.length>0),w.title);
    assert.equal(new Set(gs).size,gs.length,w.title);
    if(w.genreSource)assert(/^https:\/\//.test(w.genreSource),w.title);
  }
  assert(w('Guilherme de Sousa','Arte Original').genres.includes('Comédia'));
}
