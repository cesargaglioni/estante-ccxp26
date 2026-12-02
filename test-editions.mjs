import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import Edition from './dist/edition-model.js';
const load=async n=>JSON.parse(await readFile(new URL('./dist/'+n+'.json',import.meta.url),'utf8'));
const [catalog,fair]=await Promise.all([load('catalog'),load('feira')]);
const rows=catalog.people.flatMap(p=>p.works.map(w=>({...w,country:p.country})));
const ed=t=>Edition.profile(rows.find(w=>w.title===t),fair.editions);
const astro=ed('Astronauta: Integral vol. 2');
assert.equal(astro.originLabel,'HQ brasileira');
assert.equal(astro.typeLabel,'Edição integral');
assert.equal(astro.stage,'Em pré-venda');
assert.match(astro.detail,/Eclosão/);
assert.equal(ed('Mirabelem: Escolha').stage,'Edição anunciada');
assert.equal(ed('Batman: A Gárgula de Gotham – Edição de Luxo').origin,'hib');
assert.equal(ed('Absolute Arqueiro Verde #1 (variante CCXP26)').kind,'variante');
assert.equal(ed('Jessica Jones: Alias #1').state,'prevista');
assert.equal(ed('Mujina into the Deep vol. 01').kind,'traducao');
assert.equal(Edition.profile({title:'Obra sem data',status:'inedita',country:'Brasil'}).state,'incerta');
assert.equal(Edition.profile({title:'Work by a Brazilian colorist',status:'publicada',country:'Brasil'}).originLabel,'');
for(const w of rows){
 const f=Edition.profile(w,fair.editions);
 assert.ok(f.stage,w.title);
 assert.ok(!/^Inédita no Brasil|^Edição BR anunciada/.test(f.stage),w.title);
}
assert.ok(Object.keys(fair.editions).every(p=>rows.some(w=>w.title===p)));
console.log(rows.length+' créditos com rótulos de edição; '+Object.keys(fair.editions).length+' notas ou classificações editoriais específicas.');
