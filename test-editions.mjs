import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import Edition from './dist/edition-model.js';
const load=async n=>JSON.parse(await readFile(new URL('./dist/'+n+'.json',import.meta.url),'utf8'));
const [catalog,fair]=await Promise.all([load('catalog'),load('feira')]);
const rows=catalog.people.flatMap(p=>p.works.map(w=>({...w,author:p.name,country:p.country,table:p.table})));
const catalogIndex=Edition.index(rows,fair);
const canonical='obra:braba – antologia brasileira de quadrinhos|mino';
const oldId='obra:braba: antologia brasileira de quadrinhos|mino';
for(const index of [catalogIndex,Edition.index([...rows].reverse())]){
 for(const key of [oldId,canonical]){
  const book=index.find(key);
  assert.equal(Edition.id(book),canonical);
  assert.deepEqual(new Set(book.credit),new Set(['Rafael Grampá','Wagner Willian']));
 }
 const hits=rows.filter(w=>w.title.startsWith('Braba'));
 assert.equal(index.select(hits).length,2);
 assert.equal(index.select(hits.filter(w=>w.author==='Wagner Willian'))[0].credits.length,2);
}
assert.equal(Edition.id('evento:heroisdc'),'evento:heroisdc');
for(const number of [10,11]){
 const publicId='obra:o espetacular homem-aranha (2025) '+number+'|panini / marvel';
 const formerId='obra:o espetacular homem-aranha (2025) #'+number+'|panini brasil';
 const book=catalogIndex.find(publicId);
 assert.deepEqual(catalogIndex.find(formerId),book);
 assert.equal(book.credits.find(row=>row.author==='Marcio Menyz').role,'cores');
 assert.equal(book.credits.find(row=>row.author==='Scott Hanna').role,'arte-final');
}
const zapZombie=rows.filter(row=>row.title==='Tê Rex: ZapZombie');
assert.deepEqual(Object.fromEntries(zapZombie.map(row=>[row.author,row.role])),{
 'Marcel Ibaldo':'roteiro','Marcelli Ibaldo':'desenho'
});
assert.equal(catalogIndex.find('obra:retirada|'),undefined);
const ed=t=>catalogIndex.profile(rows.find(w=>w.title===t));
const astro=ed('Astronauta: Integral vol. 2');
assert.equal(astro.originLabel,'HQ brasileira');
assert.equal(astro.typeLabel,'Edição integral');
assert.equal(astro.stage,'Em pré-venda');
assert.match(astro.detail,/Eclosão/);
assert.equal(ed('Crônicas de Mirabelem: Escolha').stage,'Edição anunciada');
assert.equal(ed('Batman: A Gárgula de Gotham – Edição de Luxo').origin,'hib');
assert.equal(ed('Absolute Arqueiro Verde #1 (variante CCXP26)').kind,'variante');
assert.equal(ed('Jessica Jones: Alias #1').state,'prevista');
assert.equal(ed('Mujina into the Deep vol. 01').kind,'traducao');
assert.equal(Edition.profile({title:'Obra sem data',status:'inedita',country:'Brasil'}).state,'incerta');
assert.equal(Edition.profile({title:'Work by a Brazilian colorist',status:'publicada',country:'Brasil'}).originLabel,'');
assert.deepEqual(Edition.creditNote({note:"Arte. Preço da variante não divulgado."}),{role:"arte",note:"Preço da variante não divulgado."});
assert.deepEqual(Edition.creditNote({note:"Arte de Miguel e roteiro de Luis."}),{role:"",note:"Arte de Miguel e roteiro de Luis."});
assert.equal(Edition.priceLabel("R$ 47,90 (pré-venda, não preço de feira)"),"Preço de referência · R$ 47,90 (pré-venda)");
assert.equal(Edition.priceLabel("R$ 131,90 (tabela); R$ 105,52 online"),"Preço de referência · R$ 131,90 (tabela); R$ 105,52 online");
assert.equal(Edition.priceLabel(""),"");
for(const w of rows){
 const f=catalogIndex.profile(w);
 assert.ok(f.stage,w.title);
 assert.ok(!/^Inédita no Brasil|^Edição BR anunciada/.test(f.stage),w.title);
}
const notes=Object.values(fair.editions);
assert.equal(new Set(notes.map(note=>Edition.id(note.editionId))).size,notes.length);
for(const [title,note] of Object.entries(fair.editions)){
 assert.equal(catalogIndex.find(note.editionId)?.title,title);
 assert.equal(catalogIndex.profile(catalogIndex.find(note.editionId)).source,note.source);
}
for(const [title,places] of Object.entries(fair.locations)){
 for(const place of places){
  const work=catalogIndex.find(place.editionId);
  assert.equal(work?.title,title);
  assert.ok(catalogIndex.locations(work).includes(place));
 }
}
for(const e of fair.events.filter(e=>e.editionId)){
 const work=catalogIndex.find(e.editionId);
 assert.ok(work&&catalogIndex.appointments(work).includes(e),e.id);
}
for(const [title,publisher] of [['Labirinto','Mino (2017); DarkSide (2022)'],['MSP 90','Panini']]){
 const ambiguous=rows.find(w=>w.title===title&&!w.publisher);
 const confirmed=rows.find(w=>w.title===title&&w.publisher===publisher);
 assert.ok(catalogIndex.profile(confirmed).detail);
 assert.equal(catalogIndex.profile(ambiguous).detail,undefined);
 const oldFair={editions:{[title]:{detail:'Antiga nota por título'}},locations:{[title]:[{place:'Antigo local'}]},events:[{work:title}]};
 const oldIndex=Edition.index(rows,oldFair);
 assert.equal(oldIndex.profile(ambiguous).detail,undefined);
 assert.deepEqual(oldIndex.locations(ambiguous),[]);
 assert.deepEqual(oldIndex.appointments(confirmed),[]);
 // Loading a newer catalog with only the homonym must not revive the ambiguous v9 annotation.
 assert.equal(Edition.index([ambiguous],oldFair).profile(ambiguous).detail,undefined);
}
const other={title:'Metal Hero',publisher:'Outra editora'};
const metal=rows.find(w=>w.title==='Metal Hero');
const stop={editionId:Edition.id(metal),place:'Estande'};
const signing={editionId:Edition.id(metal),work:'Metal Hero'};
const eventOnly={work:'Metal Hero',id:'avulsa'};
const linked=Edition.index([...rows,other],{editionLinks:1,locations:{'Metal Hero':[stop]},events:[signing,eventOnly]});
assert.deepEqual(linked.locations(metal),[stop]);
assert.deepEqual(linked.locations(other),[]);
assert.deepEqual(linked.appointments(metal),[signing]);
assert.deepEqual(linked.appointments(other),[]);
const previous=Edition.index(rows,{locations:{'Metal Hero':[{place:'Mesa'}]},events:[{work:'Metal Hero'}]});
assert.equal(previous.locations(metal)[0].place,'Mesa');
assert.equal(previous.appointments(metal).length,1);
console.log(rows.length+' créditos com rótulos de edição; '+Object.keys(fair.editions).length+' notas ou classificações editoriais específicas.');
