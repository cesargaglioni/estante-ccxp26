import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInContext} from 'node:vm';
import {test} from 'node:test';
import {JSDOM,VirtualConsole} from 'jsdom';

const base = new URL('../dist/',import.meta.url);
const read = filename => readFile(new URL(filename,base),'utf8');
const settle = () => new Promise(resolve=>setImmediate(resolve));
const legacy = JSON.parse(await readFile(new URL('./saved-v8.json',import.meta.url),'utf8'));

// Load the shipped entry point and scripts in document order with real JSON and isolated storage.
async function openGuide(t,{route='',mobile=true,storage={},now='2026-12-02T14:00:00-03:00',noAgenda=false,editData,cached=[]}={}) {
  const console = new VirtualConsole();
  const errors = [];
  console.on('jsdomError',error=>errors.push(error.message));
  const dom = new JSDOM(await read('index.html'),{url:'https://estante.example/'+route,runScripts:'outside-only',virtualConsole:console});
  const {window} = dom;
  const {document} = window;
  t.after(()=>{dom.window.close();assert.deepEqual(errors,[]);});
  window.innerWidth = mobile ? 390 : 1280;
  window.matchMedia = media=>({matches:mobile&&media.includes('max-width'),media,addEventListener(){}});
  window.HTMLElement.prototype.scrollIntoView = ()=>{};
  window.Date = class extends Date {
    constructor(...args){super(...(args.length?args:[Date.parse(now)]));}
    static now(){return Date.parse(now);}
  };
  const requests = [];
  window.fetch = async url=>{
    const name = new URL(url,window.location.href).pathname.split('/').at(-1);
    if(noAgenda&&name==='feira.json')throw Error('Simulated network failure');
    const response = read(name).then(JSON.parse).then(data=>{
      editData?.(name,data);
      return data;
    });
    requests.push(response);
    const headers=new Headers(cached.includes(name)?{'X-Estante-Offline-Generation':'9'}:{});
    return {ok:true,headers,json:()=>response};
  };
  let download;
  window.URL.createObjectURL = blob=>{download=blob;return 'blob:test';};
  window.URL.revokeObjectURL = ()=>{};
  const regularClick = window.HTMLAnchorElement.prototype.click;
  window.HTMLAnchorElement.prototype.click = function () {
    if(!this.download)return regularClick.call(this);
  };
  for(const [key,value] of Object.entries(storage))window.localStorage.setItem(key,JSON.stringify(value));
  for(const script of document.querySelectorAll('script[src]')){
    const filename = new URL(script.src).pathname.split('/').at(-1);
    runInContext(await read(filename),dom.getInternalVMContext(),{filename});
  }
  // Outside-only execution emulates deferred scripts; readiness follows the final script.
  document.dispatchEvent(new window.Event('DOMContentLoaded',{bubbles:true}));
  await Promise.all(requests);
  await settle();
  const one = selector=>document.querySelector(selector);
  const many = selector=>Array.from(document.querySelectorAll(selector));
  const fire = (node,event)=>node.dispatchEvent(new window.Event(event,{bubbles:true,cancelable:true}));
  const input = (selector,value,event='input')=>{const el=one(selector);el.value=value;fire(el,event);};
  const nextHash = ()=>new Promise(resolve=>window.addEventListener('hashchange',resolve,{once:true}));
  async function go(hash) {
    if(window.location.hash===hash)return;
    const changed=nextHash();
    window.location.hash=hash;
    await changed;
  }
  async function downloadText() {
    assert.ok(download,'expected a download');
    const reader=new window.FileReader();
    return new Promise((resolve,reject)=>{
      reader.onload=()=>resolve(reader.result);
      reader.onerror=()=>reject(reader.error);
      reader.readAsText(download);
    });
  }
  const savedStorage=()=>Object.fromEntries(Object.keys(window.localStorage).map(key=>[key,JSON.parse(window.localStorage.getItem(key))]));
  return {window,one,many,input,fire,go,nextHash,downloadText,savedStorage};
}

test('busca por artista sem obra ou pelo código leva à mesma mesa',async t=>{
  for(const [mobile,term] of [[true,'Adriano Di Benedetto'],[false,'K13']]){
    const app=await openGuide(t,{mobile});
    app.input('#query',term);
    const hit=app.one('#grid a[href="#mapa=K13"]');
    assert.ok(hit);
    assert.match(app.one('#grid').textContent,/Adriano Di Benedetto/);
    const changed=app.nextHash();hit.click();await changed;
    assert.match(app.one('#map-info').textContent,/Adriano Di Benedetto/);
  }
});

test('aba de obras oferece o perfil quando o artista ainda não tem títulos',async t=>{
  const app=await openGuide(t);
  app.one('[data-tab="work"]').click();
  app.input('#query','Adriano Di Benedetto');
  assert.match(app.one('#grid').textContent,/K13/);
  assert.ok(app.one('#grid a[href^="#artista="]'));
});

test('ficha compartilhada de Metal Hero mantém os dois créditos e o preço único',async t=>{
  const app=await openGuide(t,{route:'#obra='+encodeURIComponent('obra:metal hero|taverna do rei')});
  const card=app.one('#share-item');
  assert.match(card.textContent,/Akíla Gabriel/);
  assert.match(card.textContent,/Felipe Pan/);
  assert.match(card.textContent,/roteiro/i);
  assert.match(card.textContent,/arte/i);
  assert.equal(card.textContent.match(/47,90/g)?.length,1);
});

test('a correção do título de Minski conserva o link, a parada e o gasto informado',async t=>{
  const oldId='obra:minski: role no shopping|';
  const title='Minski - Um rolê no shopping';
  const route='#obra='+encodeURIComponent(oldId);
  const storage={
    'estante26-roteiro-v1':{[oldId]:{id:oldId,type:'Obra',title:'Minski: Rolê no shopping'}},
    'estante26-compras-v1':{[oldId]:1750}
  };
  const app=await openGuide(t,{route,storage});
  assert.equal(app.one('#share-item h3').textContent,title);
  assert.equal(app.one('#share-item [data-save-id]').getAttribute('aria-pressed'),'true');
  assert.match(app.one('#share-item').textContent,/M09-10/);
  await app.go('#paradas');
  assert.match(app.one('#stops-items').textContent,/Minski - Um rolê no shopping/);
  assert.match(app.one('.spend-total').textContent,/17,50/);
});

test('Torto arado identifica os créditos da edição e a oferta da Todavia na busca e no CSV',async t=>{
  const app=await openGuide(t);
  app.input('#query','Elisa v. Randow');
  const card=app.one('#grid .card');
  const credits=card.querySelector('.byline').textContent;
  for(const text of ['Bennê Oliveira (arte)','Rafael Calça (roteiro)','Itamar Vieira Junior (autor do romance)','Elisa v. Randow (capa)'])assert.ok(credits.includes(text),text);
  assert.match(card.textContent,/179,90 \(impresso na loja da Todavia\)/);
  const url='https://todavialivros.com.br/livros/torto-arado-romance-em-quadrinhos-vol-1';
  assert.equal(card.querySelector('.price a').href,url);
  assert.ok(card.querySelector('.sources a[href="'+url+'"]'));
  card.querySelector('[data-save-id]').click();
  await app.go('#paradas');
  app.one('#export-stops').click();
  assert.match(await app.downloadText(),/Elisa v\. Randow \(capa\)/);
  app.one('#download').click();
  const rows=(await app.downloadText()).split(/\r?\n/).filter(line=>line.includes('"Torto arado:'));
  assert.equal(rows.length,2);
  assert.ok(rows.every(line=>line.includes('Itamar Vieira Junior (autor do romance)')&&line.includes('Elisa v. Randow (capa)')&&line.includes(url)));
});

test('gênero encontra Asaprata e retirada de Contos da Noite aparece com instruções',async t=>{
  const app=await openGuide(t);
  app.input('#query','Asaprata');
  app.input('#genre','Faroeste','change');
  assert.ok(app.many('#grid article').some(el=>el.textContent.includes('Asaprata')));
  app.one('#clear').click();
  app.input('#query','Contos da Noite');
  assert.match(app.one('#grid').textContent,/retirada|a retirar/i);
  assert.match(app.one('#grid').textContent,/comentários/i);
});

test('Tenmei preserva o vínculo de cada preço com sua fonte no cartão, nas paradas e nas exportações',async t=>{
  const app=await openGuide(t,{route:'#busca-feira'});
  app.input('#query','Tenmei');
  const card=app.one('#grid .card');
  const references=[[/50,00/,/guiadosquadrinhos\.com/],[/37,00/,/loja\.talessak\.com/]];
  const prices=[...card.querySelectorAll('.price')];
  assert.equal(prices.length,references.length);
  for(const [amount,source] of references){
    const price=prices.find(node=>amount.test(node.textContent));
    assert.match(price.querySelector('a').href,source);
  }
  card.querySelector('[data-save-id]').click();
  await app.go('#paradas');
  const saved=app.one('#stops-items');
  for(const [amount,source] of references){
    const link=[...saved.querySelectorAll('a')].find(a=>source.test(a.href)&&amount.test(a.parentNode.textContent));
    assert.ok(link);
  }
  app.one('#export-stops').click();
  const txt=await app.downloadText();
  app.one('#download').click();
  const csv=(await app.downloadText()).split(/\r?\n/).find(row=>row.includes('Ira dos Ventos – Tenmei'));
  for(const output of [txt,csv])for(const [amount,source] of references){
    assert.match(output,amount);
    assert.match(output,source);
  }
});

test('os autógrafos de Spohr de quinta e sexta podem ser guardados separadamente',async t=>{
  const app=await openGuide(t,{route:'#agenda'});
  for(const [day,time] of [['2026-12-03','17h'],['2026-12-04','15h']]){
    const changed=app.nextHash();
    app.input('#agenda-day',day,'change');
    await changed;
    const row=app.many('#agenda-items article').find(el=>el.textContent.includes('Eduardo Spohr'));
    assert.ok(row,day);
    assert.match(row.textContent,new RegExp(time));
    row.querySelector('[data-save-id]').click();
  }
  await app.go('#paradas');
  assert.equal(app.many('#stops-items [data-save-id]').length,2);
});

test('detalhe de Heróis DC informa as duas etapas e volta ao sábado',async t=>{
  const app=await openGuide(t,{route:'#evento=heroisdc'});
  assert.ok(app.one('#agenda-day').closest('[hidden]'));
  const card=app.one('#agenda-items article').textContent;
  assert.match(card,/80/);assert.match(card,/50/);
  assert.ok(card.indexOf('Panini')<card.indexOf('Artists’ Valley'));
  const day=app.many('#fair-agenda a').find(el=>/agenda.+s[áa]bado/i.test(el.textContent));
  const changed=app.nextHash();day.click();await changed;
  assert.equal(app.one('#agenda-day').value,'2026-12-05');
});

test('Hoje distingue um dia sem sessão, o arquivo pós-evento e falha de carregamento',async t=>{
  const before=await openGuide(t,{route:'#hoje'});
  assert.match(before.one('#agenda-items a').textContent,/quinta-feira, 3\/12/i);
  const after=await openGuide(t,{route:'#hoje',now:'2026-12-08T14:00:00-03:00'});
  assert.match(after.one('#agenda-items').textContent,/terminou|encerrada/i);
  const broken=await openGuide(t,{route:'#hoje',noAgenda:true});
  assert.match(broken.one('#agenda-items').textContent,/disponível|disponíveis|carregar/i);
  assert.doesNotMatch(broken.one('#agenda-items').textContent,/atividades cadastradas/);
});

test('carrega compras, alerta de pulseira e rota guardados pela versão 8',async t=>{
  const app=await openGuide(t,{route:'#paradas',storage:legacy});
  const stops=app.one('#stops-items').textContent;
  assert.match(stops,/45,90/);assert.match(stops,/Metal Hero/);assert.match(stops,/Heróis DC/);
  assert.match(app.one('.route-alerts').textContent,/pulseira/i);
  assert.ok(app.many('#stops-items [data-save-id]').every(el=>/remover parada/i.test(el.getAttribute('aria-label'))));
  await app.go('#rota');
  const route=app.one('#route-result').textContent;
  assert.match(route,/N08/);assert.match(route,/B39/);
});

test('rota sem favoritos exporta a sequência de visita e aparece em Minhas paradas',async t=>{
  const app=await openGuide(t,{route:'#rota'});
  for(const code of ['B39','N08']){
    app.one('#route-table').value=code;
    app.fire(app.one('#route-add'),'submit');
  }
  app.one('#route-optimize').click();
  const codes=app.many('#route-result li').map(el=>el.textContent.match(/[A-N]\d{2}/)[0]);
  assert.equal(codes.length,2);
  const download=app.many('#fair-map button').find(el=>/baixar rota/i.test(el.textContent));
  download.click();
  const file=await app.downloadText();
  assert.match(file,/Clarice|Izadora/);assert.match(file,/Adri/i);
  assert.ok(codes.every(code=>file.includes(code)));
  assert.ok(file.indexOf(codes[0])<file.indexOf(codes[1]));
  await app.go('#paradas');
  assert.ok(app.one('#fair-stops a[href="#rota"]'));
});

test('as duas mesas de Talessak são uma visita',async t=>{
  const app=await openGuide(t,{route:'#rota'});
  app.one('#route-table').value='M09-10';app.fire(app.one('#route-add'),'submit');
  app.one('#route-optimize').click();
  assert.equal(app.many('#route-result li').length,1);
  assert.match(app.one('#route-result').textContent,/Talessak/);
});

test('encomendas de arte e aviso de acesso após copiar link',async t=>{
  const app=await openGuide(t,{route:'#descobrir'});
  assert.match(app.one('#discovery-items nav').textContent,/encomendas de arte/i);
  await app.go('#mapa=N08');
  Object.defineProperty(app.window.navigator,'clipboard',{value:{writeText:async()=>{}}});
  app.one('#map-info .share-btn').click();
  await settle();
  assert.match(app.one('#map-info').textContent,/acesso/i);
});

test('cartão com dois locais conserva suas finalidades no arquivo pessoal',async t=>{
  const app=await openGuide(t);
  app.input('#query','A Revolução Felino-Brasileira');
  const work=app.many('#grid button[data-save-id]').find(el=>el.dataset.saveId.startsWith('obra:'));
  work.click();
  await app.go('#paradas');
  assert.match(app.one('#stops-items').textContent,/N39-40/);
  assert.match(app.one('#stops-items').textContent,/J06/);
  app.one('#export-stops').click();
  const file=await app.downloadText();
  assert.match(file,/N39-40/);assert.match(file,/J06/);assert.match(file,/apresentação/i);
  assert.equal(file.match(/49,90/g)?.length,1);
});

test('exportação CSV preserva os créditos individuais da obra',async t=>{
  const app=await openGuide(t);
  app.one('#download').click();
  const csv=await app.downloadText();
  const rows=csv.split(/\r?\n/).filter(line=>line.includes('"Metal Hero"'));
  assert.equal(rows.length,2);
  assert.ok(rows.some(line=>line.includes('Akíla Gabriel')&&line.includes('"arte"')));
  assert.ok(rows.some(line=>line.includes('Felipe Pan')&&line.includes('"roteiro"')));
  assert.ok(rows.every(line=>line.includes('47,90')));
});

test('Hoje usa o fuso de São Paulo e exibe entrada e duração da Chiaroscuro',async t=>{
  // 01h UTC em 4/12 ainda é quinta-feira, 3/12 no pavilhão.
  const app=await openGuide(t,{route:'#hoje',now:'2026-12-04T01:00:00Z'});
  const block=app.many('#agenda-items article').find(el=>el.textContent.includes('Chiaroscuro')&&el.textContent.includes('entrada geral'));
  assert.ok(block);
  for(const hour of ['11h','12h','13h'])assert.match(block.textContent,new RegExp(hour));
});

test('filtros vazios identificam o país e retornam à busca sem perder o nome',async t=>{
  const app=await openGuide(t);
  assert.ok(!app.one('#filter-panel').open);
  assert.ok(!app.one('#country').textContent.includes('Coletivo'));
  app.input('#query','Adriano Di Benedetto');
  app.input('#country','Japão','change');
  assert.match(app.one('#grid').textContent,/Japão/);
  assert.match(app.one('#filter-label').textContent,/1/);
  app.many('#grid button').find(el=>el.textContent.includes('Remover filtros')).click();
  assert.equal(app.one('#query').value,'Adriano Di Benedetto');
  assert.match(app.one('#grid').textContent,/K13/);
});

test('a mesma mesa é aceita ou rejeitada na busca, no mapa e na rota',async t=>{
  const app=await openGuide(t);
  app.input('#query',' N8 ');
  assert.ok(app.one('#grid a[href="#mapa=N08"]'));
  app.input('#query','M09-N10');
  assert.equal(app.one('#grid a[href^="#mapa="]'),null);
  await app.go('#mapa=N8');
  assert.equal(app.one('#map-info h4').textContent,'Mesa N08');
  app.input('#map-code','M09-N10');
  app.fire(app.one('#map-form'),'submit');
  assert.match(app.one('#map-message').textContent,/não encontrada/i);
  assert.equal(app.one('#map-info h4').textContent,'Mesa N08');
  app.input('#route-table','M09-N10');
  app.fire(app.one('#route-add'),'submit');
  assert.equal(app.one('#route-selection button'),null);
  await app.go('#mapa=C07-10');
  assert.match(app.one('#map-message').textContent,/não encontrada/i);
  assert.equal(app.one('#map-svg .selected'),null);
  assert.equal(app.one('#map-info button'),null);
  await app.go('#mapa=M09-M10');
  app.many('#map-info button').find(b=>b.textContent==='Adicionar à rota').click();
  app.one('#route-optimize').click();
  assert.equal(app.many('#map-svg .selected').length,2);
  assert.equal(app.many('#route-result li').length,1);
});

test('a parada conserva sua evidência na falha parcial e aceita uma correção confirmada',async t=>{
  const title='A Revolução Felino-Brasileira';
  const online=await openGuide(t);
  online.input('#query',title);
  online.one('#grid [data-save-id^="obra:"]').click();
  const stored=online.savedStorage();
  const partial=await openGuide(t,{route:'#paradas',storage:stored,noAgenda:true});
  assert.match(partial.one('#stops-items').textContent,/apresentação.*editora/i);
  assert.match(partial.one('#stops-items').textContent,/49,90/);
  partial.one('#export-stops').click();
  const file=await partial.downloadText();
  for(const re of [/N39-40/,/J06/,/apresentação/i,/49,90/,/mistiforio\.com/i])assert.match(file,re);
  await partial.go('#rota');
  partial.one('#route-import').click();
  assert.deepEqual(partial.many('#route-selection button').map(b=>b.textContent),['N39-40 ×']);
  const corrected=await openGuide(t,{route:'#paradas',storage:partial.savedStorage(),editData(name,data){
    if(name==='feira.json'){
      const loc=data.locations[title][0];
      loc.status='Retirada confirmada pela editora';
      delete loc.price;
      delete loc.priceSource;
    }
  }});
  assert.match(corrected.one('#stops-items').textContent,/Retirada confirmada pela editora/);
  const mixed=await openGuide(t,{route:'#paradas',storage:corrected.savedStorage(),cached:['feira.json']});
  assert.match(mixed.one('#stops-items').textContent,/Retirada confirmada pela editora/);
  assert.doesNotMatch(mixed.one('#stops-items').textContent,/49,90/);
});

test('uma atualização completa arquiva a obra e a sessão até sua volta ao guia',async t=>{
  function remove(name,data){
    if(name==='feira.json')data.events=data.events.filter(e=>e.id!=='heroisdc');
    if(name==='catalog.json')for(const p of data.people)p.works=p.works.filter(w=>w.title!=='Metal Hero');
  }
  const absent=await openGuide(t,{route:'#paradas',storage:legacy,editData:remove});
  for(const card of absent.many('#stops-items .stop-card'))assert.match(card.textContent,/fora do guia atual/i);
  assert.equal(absent.many('#stops-items .stop-card').length,2);
  assert.equal(absent.one('.route-alerts'),null);
  assert.match(absent.one('#stops-items').textContent,/45,90/);
  absent.one('#export-stops').click();
  assert.equal((await absent.downloadText()).match(/fora do guia atual/gi)?.length,2);
  await absent.go('#rota');
  absent.one('#route-import').click();
  assert.match(absent.one('#route-notice').textContent,/nenhuma parada.*mesa/i);
  const oldData=await openGuide(t,{route:'#paradas',storage:absent.savedStorage(),cached:['catalog.json']});
  assert.match(oldData.one('#stops-items').textContent,/fora do guia atual/i);
  const restored=await openGuide(t,{route:'#paradas',storage:oldData.savedStorage()});
  assert.doesNotMatch(restored.one('#stops-items').textContent,/fora do guia atual/i);
  assert.match(restored.one('.route-alerts').textContent,/pulseira/i);
  await absent.go('#paradas');
  absent.one('#stops-items [data-save-id^="obra:"]').click();
  assert.equal(absent.many('#stops-items .stop-card').length,1);
  assert.match(absent.one('#stops-items').textContent,/45,90/);
});

test('os dois links de Braba recuperam os coautores, a mesma estrela e os créditos no CSV',async t=>{
  const ids=['obra:braba – antologia brasileira de quadrinhos|mino','obra:braba: antologia brasileira de quadrinhos|mino'];
  const link=id=>'#obra='+encodeURIComponent(id);
  const app=await openGuide(t,{route:link(ids[0])});
  for(const id of ids){
    await app.go(link(id));
    assert.match(app.one('#share-item .byline').textContent,/Grampá/);
    assert.match(app.one('#share-item .byline').textContent,/Willian/);
  }
  app.one('#share-item [data-save-id]').click();
  await app.go(link(ids[0]));
  assert.equal(app.one('#share-item [data-save-id]').getAttribute('aria-pressed'),'true');
  await app.go('#paradas');
  assert.match(app.one('.stop-card').textContent,/Grampá/);
  assert.match(app.one('.stop-card').textContent,/Willian/);
  await app.go('#busca-feira');
  app.input('#query','Braba');
  assert.ok(app.many('#grid .byline').some(el=>/Grampá/.test(el.textContent)&&/Willian/.test(el.textContent)));
  app.one('#download').click();
  const rows=(await app.downloadText()).split(/\r?\n/).filter(row=>/Braba.{1,4}Antologia Brasileira de Quadrinhos/i.test(row));
  assert.equal(rows.length,2);
  assert.ok(rows.some(row=>row.includes('Grampá'))&&rows.some(row=>row.includes('Willian')));
  await app.go(link(ids[0]));
  app.one('#share-item [data-save-id]').click();
  await app.go(link(ids[1]));
  assert.equal(app.one('#share-item [data-save-id]').getAttribute('aria-pressed'),'false');
});

test('salvar pelo crédito individual guarda a edição completa, inclusive na visita seguinte',async t=>{
  const app=await openGuide(t);
  app.one('[data-tab="work"]').click();
  app.input('#query','Wagner Willian Braba');
  const credit=app.many('#grid article').find(card=>card.querySelector('.byline')?.textContent.startsWith('Wagner Willian (participação na antologia)'));
  assert.ok(credit);
  credit.querySelector('[data-save-id]').click();
  await app.go('#paradas');
  assert.match(app.one('.stop-card').textContent,/Grampá/);
  const partial=await openGuide(t,{route:'#paradas',storage:app.savedStorage(),noAgenda:true});
  assert.match(partial.one('.stop-card').textContent,/Grampá/);
  assert.match(partial.one('.stop-card').textContent,/Willian/);
});

test('compras sob dois links antigos preservam seus valores individuais após duas recargas',async t=>{
  const [first,second]=['obra:braba – antologia brasileira de quadrinhos|mino','obra:braba: antologia brasileira de quadrinhos|mino'];
  const key='estante26-compras-v1';
  const storage={'estante26-roteiro-v1':{[second]:{type:'Obra',id:second,title:'Braba'}},[key]:{[second]:null,[first]:0}};
  let app=await openGuide(t,{route:'#paradas',storage});
  assert.equal(app.many('.stop-card').length,1);
  assert.deepEqual(app.many('.purchase-entry input').map(i=>i.value),['','0,00']);
  const row=app.one('.purchase-entry');
  row.querySelector('input').value='45,90';
  [...row.querySelectorAll('button')].find(b=>b.textContent.includes('Salvar valor')).click();
  for(let i=0;i<2;i++){
    app=await openGuide(t,{route:'#paradas',storage:app.savedStorage()});
    assert.deepEqual(app.savedStorage()[key],{[second]:4590,[first]:0});
    assert.match(app.one('.purchase-panel').textContent,/2 compras registradas/);
    assert.match(app.one('.spend-total').textContent,/45,90/);
  }
  app.one('.purchase-entry > button').click();
  assert.deepEqual(app.savedStorage()[key],{[first]:0});
});


test('lista pessoal danificada não derruba o guia nem bloqueia novas paradas',async t=>{
  for(const damaged of ['{texto quebrado',[1],{'obra:x|y':null}]){
    const app=await openGuide(t,{storage:{'estante26-roteiro-v1':damaged}});
    assert.doesNotMatch(app.one('#results').textContent,/Não foi possível/);
    app.one('[data-tab="work"]').click();
    app.input('#query','Metal Hero');
    app.one('#grid article [data-save-id]').click();
    assert.doesNotMatch(app.one('#fair-notice').textContent,/não guarda/);
    const stored=app.savedStorage()['estante26-roteiro-v1'];
    assert.equal(Object.values(stored).filter(item=>item&&typeof item==='object'&&!Array.isArray(item)).length,1);
    if(!Array.isArray(damaged)&&typeof damaged==='object')continue;
    assert.deepEqual(app.savedStorage()['estante26-roteiro-v1-recuperacao'],damaged,'keep the unreadable list for recovery');
  }
});

test('uma sessão sem data é ignorada e o catálogo e a agenda continuam',async t=>{
  let dropped;
  const app=await openGuide(t,{route:'#agenda',editData:(name,data)=>{
    if(name!=='feira.json')return;
    dropped=data.events[0].id;
    delete data.events[0].date;
  }});
  assert.doesNotMatch(app.one('#results').textContent,/Não foi possível/);
  assert.ok(app.many('#grid article').length>0);
  assert.ok(app.many('#agenda-items > *').length>0);
  assert.ok(dropped);
});

test('mapa só avisa falha depois que o carregamento termina sem as mesas',async t=>{
  const app=await openGuide(t,{route:'#mapa',noAgenda:true});
  assert.match(app.one('#map-message').textContent,/As mesas não carregaram/);
  const ok=await openGuide(t,{route:'#mapa'});
  assert.doesNotMatch(ok.one('#map-message').textContent,/não carregaram|Carregando/);
});
