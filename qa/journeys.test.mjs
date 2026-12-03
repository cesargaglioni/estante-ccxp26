import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInContext} from 'node:vm';
import {test} from 'node:test';
import {JSDOM,VirtualConsole} from 'jsdom';
import {createRequire} from 'node:module';
const {generation:offlineGeneration} = createRequire(import.meta.url)('../dist/offline-model.js');
const Fair = createRequire(import.meta.url)('../dist/fair-model.js');

const base = new URL('../dist/',import.meta.url);
const read = filename => readFile(new URL(filename,base),'utf8');
const settle = () => new Promise(resolve=>setImmediate(resolve));
const legacy = JSON.parse(await readFile(new URL('./saved-v8.json',import.meta.url),'utf8'));

// Load the shipped entry point and scripts in document order with real JSON and isolated storage.
async function openGuide(t,{route='',host='estante.example',mobile=true,storage={},now='2026-12-02T14:00:00-03:00',noAgenda=false,unavailable=[],editData,cached=[],before}={}) {
  const console = new VirtualConsole();
  const errors = [];
  console.on('jsdomError',error=>errors.push(error.message));
  const dom = new JSDOM(await read('index.html'),{url:'https://'+host+'/'+route,runScripts:'outside-only',virtualConsole:console});
  const {window} = dom;
  const {document} = window;
  t.after(()=>{dom.window.close();assert.deepEqual(errors,[]);});
  window.innerWidth = mobile ? 390 : 1280;
  window.matchMedia = media=>({matches:mobile&&media.includes('max-width'),media,addEventListener(){}});
  window.HTMLElement.prototype.scrollIntoView = ()=>{};
  // The page clock is fixed at `now`; setNow moves it forward inside a test.
  let clock = Date.parse(now);
  window.Date = class extends Date {
    constructor(...args){super(...(args.length?args:[clock]));}
    static now(){return clock;}
  };
  const setNow = iso=>{clock=Date.parse(iso);};
  const requests = [];
  window.fetch = async url=>{
    const name = new URL(url,window.location.href).pathname.split('/').at(-1);
    if((noAgenda&&name==='feira.json')||unavailable.includes(name))throw Error('Simulated network failure');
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
  before?.(window);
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
  return {window,one,many,input,fire,go,nextHash,downloadText,savedStorage,setNow};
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
    const row=app.many('#agenda-items article').find(el=>el.textContent.includes('Eduardo Spohr')&&!el.textContent.includes('Multiversos'));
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
  const exported=await absent.downloadText();
  assert.match(exported,/^# Fora do guia atual$/m);
  assert.equal(exported.match(/Última referência salva/g)?.length,2);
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

// P0 da feira (#11–#15)

// Service worker e Cache Storage de mentira: registram o pedido e respondem como o feira-sw.js.
function fakeOffline(window,{saveData=false,copies=[],fail=false}={}){
  const calls={register:0,prepare:0};
  const generation=offlineGeneration;
  window.caches={keys:async()=>copies.map(c=>c.name),match:async(url,{cacheName})=>copies.some(c=>c.name===cacheName)?{ok:true}:undefined,open:async()=>({keys:async()=>[]})};
  window.MessageChannel=class{constructor(){const a={onmessage:null,close(){}},b={postMessage:data=>setTimeout(()=>a.onmessage?.({data}))};this.port1=a;this.port2=b;}};
  const worker={state:'activated',addEventListener(){},removeEventListener(){},postMessage(message,[port]){calls.prepare++;port.postMessage(fail?{ok:false}:{ok:true,generation,savedAt:window.Date.now()});}};
  Object.defineProperty(window.navigator,'serviceWorker',{value:{register:async url=>{calls.register++;worker.scriptURL=url;return {active:worker};}}});
  if(saveData)Object.defineProperty(window.navigator,'connection',{value:{saveData:true}});
  return calls;
}
const autoDelay=()=>new Promise(resolve=>setTimeout(resolve,1700));

test('o guia offline se prepara sozinho depois do primeiro carregamento com rede',async t=>{
  let calls;
  const app=await openGuide(t,{route:'#hoje',before:w=>{calls=fakeOffline(w);}});
  assert.equal(calls.register,0,'nada é baixado antes de a página terminar de carregar');
  await autoDelay();await settle();
  assert.equal(calls.register,1);assert.equal(calls.prepare,1);
  assert.equal(app.one('#offline-badge').hidden,false);
  assert.match(app.one('#offline-badge').getAttribute('aria-label'),/Pronto para usar sem internet · cópia de \d\dh\d\d/);
  assert.equal(app.one('#offline-promo').hidden,true,'nenhum toque extra é pedido');
  await app.go('#paradas');
  assert.equal(app.one('#offline-save').textContent,'Atualizar cópia agora');
});

test('em economia de dados, sem rede completa ou com cópia recente o guia não baixa sozinho',async t=>{
  let calls;
  const saver=await openGuide(t,{route:'#hoje',before:w=>{calls=fakeOffline(w,{saveData:true});}});
  await autoDelay();await settle();
  assert.equal(calls.register,0);
  assert.equal(saver.one('#offline-promo').hidden,false,'pergunta antes');
  assert.match(saver.one('#offline-promo-text').textContent,/economizando dados/);
  saver.one('#offline-promo-save').click();
  await new Promise(resolve=>setTimeout(resolve,50));await settle();
  assert.equal(calls.register,1);assert.equal(saver.one('#offline-promo').hidden,true);

  let fromCopy;
  await openGuide(t,{route:'#hoje',cached:['catalog.json','feira.json'],before:w=>{fromCopy=fakeOffline(w);}});
  await autoDelay();await settle();
  assert.equal(fromCopy.register,0,'dados vindos da cópia offline não disparam um novo preparo');

  let recent;
  const name='estante26-offline-v'+offlineGeneration+'-'+Date.parse('2026-12-02T13:00:00-03:00')+'@%2F';
  await openGuide(t,{route:'#hoje',before:w=>{recent=fakeOffline(w,{copies:[{name}]});}});
  await autoDelay();await settle();
  assert.equal(recent.register,0,'uma cópia desta versão com menos de seis horas é mantida');
});

test('Android: dica única de instalação depois da primeira parada salva',async t=>{
  const app=await openGuide(t,{route:'#busca-feira'});
  let prompted=0;
  const install=new app.window.Event('beforeinstallprompt');install.prompt=async()=>{prompted++;};
  app.window.dispatchEvent(install);
  app.input('#query','Adriano Di Benedetto');
  const save=()=>app.many('#grid button[data-save-id]')[0];
  save().click();
  assert.equal(app.one('#install-hint').hidden,false);
  app.many('#install-hint button').find(b=>b.textContent==='Instalar').click();
  await settle();
  assert.equal(prompted,1);assert.equal(app.one('#install-hint').hidden,true);
  save().click();save().click();
  assert.equal(app.one('#install-hint').hidden,true,'a dica aparece uma vez só');
  assert.equal(app.window.localStorage.getItem('estante26-instalar-dica'),'1');
});

test('iPhone: a dica explica Compartilhar e Adicionar à Tela de Início; sem suporte não aparece',async t=>{
  const iphone=await openGuide(t,{route:'#busca-feira'});
  Object.defineProperty(iphone.window.navigator,'userAgent',{value:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)'});
  iphone.input('#query','Adriano Di Benedetto');
  iphone.many('#grid button[data-save-id]')[0].click();
  assert.match(iphone.one('#install-hint').textContent,/Compartilhar.+Adicionar à Tela de Início/);
  const other=await openGuide(t,{route:'#busca-feira'});
  other.input('#query','Adriano Di Benedetto');
  other.many('#grid button[data-save-id]')[0].click();
  assert.equal(other.one('#install-hint').hidden,true);
});

test('busca do Modo Feira mostra resultados agrupados logo abaixo do campo, com mesa, Salvar e sessões',async t=>{
  const app=await openGuide(t,{route:'#busca-feira',now:'2026-12-04T15:00:00-03:00'});
  app.one('[data-tab="work"]').click();
  assert.equal(app.one('body').classList.contains('searching'),false);
  app.input('#query','beyruth');
  assert.equal(app.one('body').classList.contains('searching'),true,'o CSS esconde chips, abas e aviso enquanto há texto');
  const titles=app.many('#grid .search-group>h3').map(h=>h.textContent);
  assert.deepEqual(titles.map(t=>t.replace(/ \(\d+\)$/,'')),['Artistas e coletivos','Obras','Sessões'],'agrupa mesmo com outra aba escolhida antes');
  const person=app.one('#grid .search-group .search-hit');
  assert.ok(person.querySelector('a.table-link[href="#mapa=K11-12"]'));
  assert.ok(person.querySelector('button[data-save-id^="artista:"]'));
  const session=app.many('#grid .event-hit').find(card=>/Danilo Beyruth/.test(card.textContent));
  assert.ok(session.querySelector('a[href="#evento=danilo"]'));
  assert.ok(session.querySelector('button[data-save-id="evento:danilo"]'));
  assert.match(app.one('#results').textContent,/1 sessão/);
  assert.doesNotMatch(app.one('#results').textContent,/0 mesas/,'a mesa que repete o cartão do artista não vira outro resultado');
  app.input('#query','N08');
  assert.equal(app.one('#grid .search-group>h3').textContent.replace(/ \(\d+\)$/,''),'Mesas','um código de mesa põe as mesas primeiro');
  app.input('#query','');
  assert.equal(app.one('body').classList.contains('searching'),false);
  const desktop=await openGuide(t,{mobile:false,route:'#busca-feira'});
  desktop.input('#query','beyruth');
  assert.equal(desktop.one('body').classList.contains('searching'),false,'no computador a tela de busca não muda');
});

test('a ficha da mesa abre sobre o mapa, mostra quem está lá e fecha com botão ou Esc devolvendo o foco',async t=>{
  const app=await openGuide(t,{route:'#mapa=N08'});
  const sheet=app.one('#map-info');
  assert.equal(sheet.hidden,false);
  assert.equal(sheet.querySelector('h4').textContent,'Mesa N08');
  assert.match(sheet.querySelector('.sheet-who').textContent,/Clarice França · Izadora Lima/);
  assert.equal(sheet.getAttribute('aria-label'),'Ficha da mesa N08');
  assert.equal(app.one('#map-row').textContent,'Fileira N');
  assert.equal(app.one('#screen-label').textContent,'Mapa · N08');
  for(const person of sheet.querySelectorAll('.map-person'))assert.ok(person.querySelectorAll(':scope > ul > li').length<=3,'até três obras à vista');
  const save=sheet.querySelector('.map-person button[data-save-id]');const id=save.dataset.saveId;
  save.focus();save.click();
  assert.equal(app.window.document.activeElement.dataset.saveId,id,'salvar na ficha mantém o foco no mesmo botão');
  assert.equal(app.window.document.activeElement.getAttribute('aria-pressed'),'true');
  assert.equal(sheet.hidden,false);
  sheet.querySelector('.sheet-close').click();
  assert.equal(sheet.hidden,true);
  const point=app.one('#map-svg a[href="#mapa=N08"]');
  assert.equal(app.window.document.activeElement,point);
  point.dispatchEvent(new app.window.MouseEvent('click',{bubbles:true,cancelable:true}));
  assert.equal(sheet.hidden,false,'tocar de novo na mesa reabre a ficha');
  app.window.document.dispatchEvent(new app.window.KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
  assert.equal(sheet.hidden,true);
  assert.equal(app.window.document.activeElement,point);
  await app.go('#paradas');await app.go('#mapa');
  assert.equal(app.one('#map-info').hidden,true,'voltar ao mapa pela barra não reabre a ficha sozinha');
});

test('Destacar minhas mesas mostra o nome curto de quem está nas mesas salvas',async t=>{
  const app=await openGuide(t,{route:'#busca-feira'});
  app.input('#query','Adriano Di Benedetto');
  app.many('#grid button[data-save-id^="artista:"]')[0].click();
  await app.go('#mapa');
  assert.equal(app.many('#map-svg .map-fav-name').length,0);
  const box=app.one('#only-saved');box.checked=true;app.fire(box,'change');
  assert.deepEqual(app.many('#map-svg .map-fav-name').map(n=>n.textContent),['Adriano']);
});

test('cabeçalho compacto nomeia a tela e a agenda começa pelo que vem a seguir',async t=>{
  const app=await openGuide(t,{route:'#hoje',now:'2026-12-05T15:30:00-03:00'});
  assert.equal(app.one('#screen-label').textContent,'Hoje · Sáb 05/12');
  const items=app.many('#agenda-items > *');
  assert.ok(items[0].matches('.next-up'),'a próxima sessão vem primeiro');
  assert.ok(items[1].matches('.my-day'),'logo abaixo, o roteiro pessoal Meu dia');
  assert.ok(items[2].matches('.hour-group'),'depois, o que está acontecendo e as próximas horas');
  assert.ok(items.at(-1).matches('details.hour-done'),'o que já passou fica recolhido no fim');
  await app.go('#agenda=2026-12-04');
  assert.equal(app.one('#screen-label').textContent,'Agenda · Sex 04/12');
  await app.go('#paradas');
  assert.equal(app.one('#screen-label').textContent,'Minhas paradas');
  assert.ok(app.many('#extra-navigation a').some(a=>a.textContent==='Catálogo completo'),'o catálogo completo continua a um toque, em Mais');
});

test('falha no preparo automático pede um toque e a mensagem de erro não some',async t=>{
  let calls;
  const app=await openGuide(t,{route:'#hoje',before:w=>{calls=fakeOffline(w,{fail:true});}});
  await autoDelay();await settle();await new Promise(resolve=>setTimeout(resolve,20));
  assert.equal(calls.prepare,1);
  assert.equal(app.one('#offline-badge').hidden,true);
  assert.equal(app.one('#offline-promo').hidden,false);
  assert.match(app.one('#offline-promo-text').textContent,/ainda não foi guardado/);
  await app.go('#paradas');
  assert.match(app.one('#offline-note').textContent,/ainda não foi guardado/);
  app.one('#offline-save').click();
  await new Promise(resolve=>setTimeout(resolve,20));await settle();
  assert.equal(calls.prepare,2);
  assert.match(app.one('#offline-note').textContent,/não foi atualizado/);
});

// P1 da feira (#16–#20)
const grampaStop={id:'evento:grampa',type:'Autógrafos',title:'Rafael Grampá',who:'Batman: A Gárgula de Gotham – Edição de Luxo',date:'2026-12-05',time:'13:00',place:'Estande Panini · nº 80 na planta geral',source:'https://www.jwave.com.br/'};

test('Hoje às 15h40 abre pela próxima sessão, com contagem, linha agora e encerradas recolhidas, também offline',async t=>{
  for(const cached of [[],['feira.json','catalog.json']]){
    const app=await openGuide(t,{route:'#hoje',now:'2026-12-05T15:40:00-03:00',cached});
    const first=app.one('#agenda-items > *');
    assert.ok(first.matches('.next-up'),'a primeira coisa é a próxima sessão');
    assert.match(first.textContent,/A seguir hoje · começa em 20 min/);
    assert.match(first.textContent,/16h/);
    const line=app.one('#agenda-items .now-line');
    assert.equal(line.textContent,'Agora · 15h40');
    const after=line.nextElementSibling;
    assert.match(after.querySelector('.hour-head').textContent,/16h/,'a linha agora fica antes das sessões que ainda não começaram');
    const ongoing=app.many('#agenda-items > .hour-group').filter(g=>g.compareDocumentPosition(line)&4);
    assert.ok(ongoing.some(g=>/Chiaroscuro/.test(g.textContent)&&/14h/.test(g.textContent)),'a sessão das 14h às 16h segue visível');
    const done=app.one('#agenda-items details.hour-done');
    assert.match(done.querySelector('summary').textContent,/Já aconteceram hoje \(\d+\)/);
    assert.match(done.textContent,/Rafael Grampá/,'o autógrafo das 13h já terminou');
    assert.doesNotMatch(done.textContent,/14h45/);
  }
});

test('A seguir prefere a sessão salva e mostra o cartão só no dia de hoje',async t=>{
  const universo={id:'evento:pipoca',type:'Painel',title:'Pipoca & Nanquim',date:'2026-12-05',time:'16:00',place:'Palco Omni',source:'https://x'};
  const app=await openGuide(t,{route:'#hoje',now:'2026-12-05T11:00:00-03:00',storage:{'estante26-roteiro-v1':{'evento:pipoca':universo}}});
  const card=app.one('#agenda-items .next-up');
  assert.match(card.textContent,/A seguir nas suas paradas · começa em 5h/);
  assert.match(card.textContent,/Palco Omni/);
  await app.go('#agenda=2026-12-05');
  assert.equal(app.one('#agenda-items .next-up'),null);
  assert.equal(app.one('#agenda-items .now-line'),null);
});

test('Lembrar gera um .ics com alarme 30 min antes; Minhas paradas junta as sessões futuras',async t=>{
  const app=await openGuide(t,{route:'#hoje',now:'2026-12-05T12:00:00-03:00',storage:{'estante26-roteiro-v1':{'evento:grampa':grampaStop}}});
  const remind=app.one('#agenda-items .next-up .remind');
  assert.match(remind.getAttribute('aria-label'),/Rafael Grampá/);
  remind.click();
  let file=await app.downloadText();
  assert.match(file,/DTSTART:20261205T160000Z/);
  assert.match(file,/TRIGGER:-PT30M/);
  assert.match(file.replace(/\r\n /g,''),/confira a fonte/);
  assert.match(app.one('#save-status').textContent,/alarme 30 minutos antes/);
  const past=app.many('#agenda-items article').find(el=>/Chiaroscuro/.test(el.textContent)&&/10h/.test(el.textContent));
  assert.equal(past?.querySelector('.remind')??null,null,'sessão que já começou não oferece lembrete');
  await app.go('#paradas');
  const all=app.one('#calendar-stops');
  assert.equal(all.hidden,false);
  all.click();
  file=await app.downloadText();
  assert.equal(file.match(/BEGIN:VEVENT/g).length,1);
  const later=await openGuide(t,{route:'#paradas',now:'2026-12-05T13:10:00-03:00',storage:{'estante26-roteiro-v1':{'evento:grampa':grampaStop}}});
  assert.equal(later.one('#calendar-stops').hidden,true,'sem sessão futura salva, o botão some');
});

test('Fui marca a parada e a mesa, mostra o progresso, sobrevive à recarga e a rota segue só pelo que falta',async t=>{
  const app=await openGuide(t,{route:'#busca-feira',now:'2026-12-05T15:00:00-03:00'});
  for(const term of ['Adriano Di Benedetto','Clarice']){
    app.input('#query',term);
    app.one('#grid [data-save-id^="artista:"]').click();
  }
  await app.go('#paradas');
  assert.match(app.one('.visit-progress').textContent,/0 de 2 mesas visitadas/);
  const card=app.many('#stops-items .stop-card').find(el=>/Adriano/.test(el.textContent));
  const visit=card.querySelector('.visit-toggle');
  visit.click();
  assert.match(app.one('.visit-progress').textContent,/1 de 2 mesas visitadas/);
  const groups=app.many('#stops-items .stop-group');
  assert.equal(groups.at(-1).querySelector('h4').textContent,'Já visitadas');
  assert.match(groups.at(-1).textContent,/Adriano/);
  assert.ok(groups.at(-1).querySelector('.stop-card.visited'));
  assert.equal(app.one('#stops-items .visit-toggle[aria-pressed="true"]').textContent,'✓ Fui');
  assert.ok(app.savedStorage()['estante26-visitas-v1'].K13);
  await app.go('#mapa=K13');
  assert.ok(app.one('#map-svg a[href="#mapa=K13"]').classList.contains('visited'));
  assert.equal(app.one('#map-info [data-visit-table]').getAttribute('aria-pressed'),'true');
  await app.go('#rota');
  app.one('#route-import').click();
  app.one('#route-optimize').click();
  assert.equal(app.many('#route-result li').length,1,'a mesa visitada fica de fora');
  assert.doesNotMatch(app.one('#route-result ol').textContent,/K13/);
  assert.match(app.one('#route-result').textContent,/Partida: Mesa K13/);
  assert.match(app.one('#route-notice').textContent,/saindo da mesa K13, a última que você visitou/);
  assert.match(app.one('#route-progress').textContent,/1 de 2 mesas da rota visitadas/);
  const again=await openGuide(t,{route:'#paradas',now:'2026-12-05T16:00:00-03:00',storage:app.savedStorage()});
  assert.match(again.one('.visit-progress').textContent,/1 de 2/);
  await again.go('#rota');
  assert.equal(again.many('#route-result li').length,1,'a rota guardada continua sem a mesa visitada');
  await again.go('#paradas');
  again.one('#stops-items .visit-toggle[aria-pressed="true"]').click();
  assert.match(again.one('.visit-progress').textContent,/0 de 2/);
  assert.deepEqual(again.savedStorage()['estante26-visitas-v1'],{});
});

test('Fui na ficha da mesa marca a mesa no mapa e nas paradas',async t=>{
  const app=await openGuide(t,{route:'#busca-feira'});
  app.input('#query','Adriano Di Benedetto');
  app.one('#grid [data-save-id^="artista:"]').click();
  await app.go('#mapa=K13');
  const button=app.one('#map-info [data-visit-table]');
  assert.equal(button.textContent,'Fui nesta mesa');
  button.focus();button.click();
  assert.equal(app.one('#map-info [data-visit-table]').textContent,'✓ Fui nesta mesa');
  assert.equal(app.window.document.activeElement,app.one('#map-info [data-visit-table]'),'o foco fica no botão');
  await app.go('#paradas');
  assert.match(app.one('.visit-progress').textContent,/1 de 1 mesa visitada/);
});

test('compartilhar paradas gera um link; quem abre junta à própria lista sem apagar nada e pode desfazer',async t=>{
  let copied='';
  const app=await openGuide(t,{route:'#hoje',now:'2026-12-04T10:00:00-03:00',before:w=>{
    Object.defineProperty(w.navigator,'clipboard',{value:{writeText:async text=>{copied=text;}},configurable:true});
  }});
  await app.go('#busca-feira');
  for(const term of ['Adriano Di Benedetto','Clarice'])app.input('#query',term),app.one('#grid [data-save-id^="artista:"]').click();
  await app.go('#agenda=2026-12-05');
  app.many('#agenda-items article').find(el=>/Rafael Grampá/.test(el.textContent)).querySelector('[data-save-id]').click();
  await app.go('#paradas');
  assert.equal(app.one('#share-stops').hidden,false);
  app.one('#share-stops').click();
  await settle();
  assert.match(copied,/#lista=/);
  assert.match(app.one('#share-stops-status').textContent,/Link copiado/);
  assert.ok(copied.length<2000);
  const hash=new URL(copied).hash;
  const own={'artista:adriano di benedetto':{id:'artista:adriano di benedetto',type:'Artista',title:'Adriano Di Benedetto',table:'K13'},'evento:pipoca':{id:'evento:pipoca',type:'Painel',title:'Pipoca & Nanquim',date:'2026-12-05',time:'16:00',place:'Palco Omni',source:'https://x'}};
  const friend=await openGuide(t,{route:hash,storage:{'estante26-roteiro-v1':own}});
  assert.equal(friend.one('#fair-list').hidden,false);
  assert.equal(friend.one('#screen-label').textContent,'Lista compartilhada');
  assert.equal(friend.many('#list-items .shared-stop').length,3);
  const join=friend.one('#list-actions .list-join');
  assert.equal(join.textContent,'Juntar à minha lista (2 novas)');
  join.click();
  const merged=friend.savedStorage()['estante26-roteiro-v1'];
  assert.equal(Object.keys(merged).length,4,'as duas novas entram e as duas que já estavam continuam');
  assert.ok(merged['evento:pipoca']&&merged['evento:grampa']);
  assert.match(friend.one('#list-status').textContent,/2 paradas juntadas.*Nada da sua lista foi apagado/);
  friend.one('#list-actions .list-undo').click();
  assert.deepEqual(Object.keys(friend.savedStorage()['estante26-roteiro-v1']).sort(),Object.keys(own).sort());
  assert.ok(friend.one('#list-actions .list-join'),'depois de desfazer, dá para juntar de novo');
  const broken=await openGuide(t,{route:'#lista=zz,%E0%A4'});
  assert.match(broken.one('#list-items').textContent,/não traz paradas/);
});

test('mudança de horário numa sessão salva aparece na abertura com rede e continua offline até ser dispensada',async t=>{
  const moved=(name,data)=>{if(name==='feira.json')data.events.find(e=>e.id==='grampa').time='14:30';};
  const storage={'estante26-roteiro-v1':{'evento:grampa':grampaStop}};
  const online=await openGuide(t,{route:'#hoje',now:'2026-12-05T09:00:00-03:00',storage,editData:moved});
  const banner=online.one('#agenda-items > .changes-banner');
  assert.ok(banner,'o aviso abre a tela Hoje');
  assert.match(banner.querySelector('h4').textContent,/Agenda atualizada às 09h00 · 1 mudança nas suas paradas/);
  assert.equal(banner.querySelector('del').textContent,'13h');
  assert.equal(banner.querySelector('ins').textContent,'14h30');
  assert.ok(banner.querySelector('a[href^="https://"]'));
  assert.match(online.one('#agenda-checked').textContent,/Agenda conferida às 09h00/);
  await online.go('#paradas');
  assert.ok(online.one('#stops-items > .changes-banner'));
  assert.match(online.one('#stops-items .stop-card').textContent,/Mudou/);
  const offline=await openGuide(t,{route:'#hoje',now:'2026-12-05T11:00:00-03:00',storage:online.savedStorage(),editData:moved,cached:['feira.json','catalog.json']});
  assert.match(offline.one('.changes-banner').textContent,/13h.*14h30/);
  assert.match(offline.one('#agenda-checked').textContent,/às 09h00/,'o selo mostra a última conferência com rede');
  offline.one('.changes-banner .changes-ok').click();
  assert.equal(offline.one('.changes-banner'),null);
  const later=await openGuide(t,{route:'#hoje',now:'2026-12-05T12:00:00-03:00',storage:offline.savedStorage(),editData:moved});
  assert.equal(later.one('.changes-banner'),null,'um aviso dispensado não volta');
  const same=await openGuide(t,{route:'#hoje',now:'2026-12-05T09:00:00-03:00',storage});
  assert.equal(same.one('.changes-banner'),null,'sem mudança no JSON, sem aviso');
});

// P2 (#22–#25, #27)
test('primeiro uso oferece três caminhos e some depois da primeira parada',async t=>{
  const app=await openGuide(t,{route:'#hoje'});
  const card=app.one('#first-use');
  assert.equal(card.hidden,false);
  assert.match(card.textContent,/conferidos e funcionando sem internet/);
  card.querySelector('[data-path="lancamentos"]').click();
  await app.nextHash();
  assert.equal(app.window.location.hash,'#busca-feira');
  assert.equal(app.one('[data-tab="launch"]').getAttribute('aria-pressed'),'true');
  await app.go('#hoje');
  app.one('#first-use [data-path="autografos"]').click();
  await app.nextHash();
  assert.equal(app.window.location.hash,'#autografos');
  app.many('#agenda-items [data-save-id]')[0].click();
  await app.go('#hoje');
  assert.equal(app.one('#first-use').hidden,true,'depois da primeira parada não aparece mais');
  const closed=await openGuide(t,{route:'#hoje'});
  closed.one('#first-use-close').click();
  const again=await openGuide(t,{route:'#hoje',storage:{'estante26-primeiro-uso':1}});
  assert.equal(again.one('#first-use').hidden,true);
});

test('sugestões a partir das paradas explicam o motivo e não repetem quem já está salvo',async t=>{
  const app=await openGuide(t,{route:'#busca-feira'});
  for(const term of ['Felipe Pan','Adriano Ferrera','Clarice'])app.input('#query',term),app.one('#grid [data-save-id^="artista:"]').click();
  await app.go('#paradas');
  const cards=app.many('#stops-suggestions .suggestion');
  assert.ok(cards.length>0&&cards.length<=5,String(cards.length));
  const saved=new Set(app.many('#stops-items [data-save-id]').map(b=>b.dataset.saveId));
  for(const card of cards){
    assert.match(card.querySelector('.suggestion-reason').textContent,/^(Coautoria com|Mesma editora de|Mesmo gênero de)/);
    assert.ok(!saved.has(card.querySelector('[data-save-id]').dataset.saveId));
    assert.ok(card.querySelector('a[href^="#mapa="]'));
  }
  assert.match(app.one('#stops-suggestions').textContent,/Venda na feira não confirmada/);
  assert.doesNotMatch(app.one('#stops-suggestions').textContent,/à venda|lançamento/i);
  assert.match(app.one('#stops-suggestions').textContent,/Coautoria com Felipe Pan em Metal Hero|Coautoria com Akíla/);
});

test('ficha da mesa lista a fileira em ordem e Estou aqui vira a partida da rota',async t=>{
  const app=await openGuide(t,{route:'#mapa=K13'});
  const near=app.many('#map-info .neighbor-list li a').map(a=>a.textContent);
  assert.deepEqual(near,['Mesa K10','Mesa K11','Mesa K12','Mesa K14','Mesa K15','Mesa K16']);
  assert.match(app.one('#map-live').textContent,/Mesa K13 localizada: Adriano Di Benedetto/);
  app.one('#map-info .route-here').click();
  assert.equal(app.one('#route-start').value,'K13');
  await app.go('#rota');
  app.one('#route-table').value='N08';app.fire(app.one('#route-add'),'submit');
  app.one('#route-optimize').click();
  assert.match(app.one('#route-notice').textContent,/saindo da mesa K13/);
  assert.match(app.one('#route-result .route-step').textContent,/corredor central e siga até a fileira N, mesa N08/);
});

test('o mapa vira lista navegável por fileiras e volta a ser mapa',async t=>{
  const app=await openGuide(t,{route:'#mapa'});
  const toggle=app.one('#map-list-toggle');
  toggle.click();
  assert.equal(toggle.getAttribute('aria-pressed'),'true');
  assert.equal(app.one('#map-list').hidden,false);
  assert.ok(app.one('#fair-map .map-frame').hidden);
  const rows=app.many('#map-list h4').map(h=>h.textContent[8]);
  assert.deepEqual(rows,[...rows].sort(),'fileiras em ordem');
  assert.ok(app.many('#map-list a').some(a=>a.getAttribute('href')==='#mapa=K13'&&/Adriano Di Benedetto/.test(a.parentElement.textContent)));
  await app.go('#mapa=K13');
  assert.equal(app.one('#map-list a[aria-current="location"]').textContent,'Mesa K13');
  toggle.click();
  assert.equal(app.one('#map-list').hidden,true);
  assert.equal(app.one('#fair-map .map-frame').hidden,false);
});

test('Minha CCXP26 aparece a partir de 6/12 com o gasto só se a pessoa quiser',async t=>{
  const storage={'estante26-roteiro-v1':{'evento:grampa':grampaStop},'estante26-visitas-v1':{K13:Date.parse('2026-12-05T15:00:00-03:00'),N08:Date.parse('2026-12-05T16:00:00-03:00')},'estante26-compras-v1':{'obra:metal hero|taverna do rei':4790}};
  const before=await openGuide(t,{route:'#paradas',now:'2026-12-05T18:00:00-03:00',storage});
  assert.equal(before.one('.summary-card'),null);
  const app=await openGuide(t,{route:'#paradas',now:'2026-12-06T19:00:00-03:00',storage,before:w=>{w.HTMLCanvasElement.prototype.getContext=()=>null;}});
  const card=app.one('.summary-card');
  assert.match(card.textContent,/2 mesas visitadas/);
  assert.match(card.textContent,/1 sessão salva/);
  assert.match(card.textContent,/1 obra comprada/);
  assert.equal(app.one('#summary-spend').checked,false,'o gasto fica de fora por padrão');
  card.querySelector('.summary-make').click();
  assert.match(card.querySelector('.summary-out').textContent,/não gera a imagem/);
});

// Lacunas do relatório de testes de 2/12: analytics, relógio andando, catálogo fora do ar e ficha de artista.

test('analytics em produção só registra telas e ações por nome, uma vez por carga, sem nada do que a pessoa digita',async t=>{
  const calls=[];
  const app=await openGuide(t,{host:'estante26.vercel.app',route:'#hoje',before:w=>{w.va=(...args)=>calls.push(args);}});
  const paths=()=>calls.map(([kind,data])=>{assert.equal(kind,'pageview');assert.equal(data.route,data.path);return data.path;});
  assert.deepEqual(paths(),['/','/uso/tela/hoje'],'a visita vem antes da primeira tela');
  await app.go('#busca-feira');
  for(const term of ['Grampá','Rafael Grampá','N08','K13'])app.input('#query',term);
  await app.go('#mapa=K13');
  await app.go('#hoje');
  await app.go('#artista='+encodeURIComponent(Fair.personId({name:'Adriano Di Benedetto'})));
  const sent=paths();
  assert.deepEqual(sent,['/','/uso/tela/hoje','/uso/tela/busca-feira','/uso/acao/busca-feira','/uso/acao/busca-mesa','/uso/tela/mapa','/uso/tela/link-compartilhado']);
  for(const path of sent)assert.match(path,/^\/(uso\/(tela|acao|contexto)\/[a-z0-9-]{1,40})?$/);
  assert.doesNotMatch(JSON.stringify(calls),/gramp|n08|k13|adriano|benedetto/i,'termos buscados, mesas e pessoas nunca saem do aparelho');
});

test('analytics fica desligado com Do Not Track, Global Privacy Control ou fora do domínio de produção',async t=>{
  for(const [host,flag] of [['estante26.vercel.app','doNotTrack'],['estante26.vercel.app','globalPrivacyControl'],['estante.example','']]){
    const calls=[];
    const app=await openGuide(t,{host,route:'#hoje',before:w=>{
      w.va=(...args)=>calls.push(args);
      if(flag)Object.defineProperty(w.navigator,flag,{value:flag==='doNotTrack'?'1':true});
    }});
    app.input('#query','Grampá');
    await app.go('#paradas');
    assert.deepEqual(calls,[],host+' '+flag);
    assert.equal(app.window.document.querySelector('script[src*="/_vercel/"]'),null,'os scripts da Vercel nem são carregados');
  }
});

test('com o guia aberto, o A seguir conta o tempo e a agenda se reorganiza quando a sessão começa',async t=>{
  const ticks=[];
  const app=await openGuide(t,{route:'#hoje',now:'2026-12-05T15:40:00-03:00',before:w=>{w.setInterval=fn=>{ticks.push(fn);return ticks.length;};}});
  const tick=()=>{for(const fn of ticks)fn();};
  assert.match(app.one('#agenda-items .next-up').textContent,/começa em 20 min/);
  app.setNow('2026-12-05T15:50:00-03:00');tick();await settle();
  assert.match(app.one('#agenda-items .next-up').textContent,/começa em 10 min/);
  assert.equal(app.one('#agenda-items .now-line').textContent,'Agora · 15h40','só a contagem muda antes de a sessão começar');
  app.setNow('2026-12-05T16:01:00-03:00');tick();await settle();
  assert.equal(app.one('#agenda-items .now-line').textContent,'Agora · 16h01');
  assert.doesNotMatch(app.one('#agenda-items .next-up')?.textContent??'',/começa em 20 min|começa em 10 min/);
});

test('com o guia aberto por horas, a agenda é conferida a cada 20 min e avisa quando a programação muda',async t=>{
  let changed=false,checks=0;
  const app=await openGuide(t,{route:'#hoje',now:'2026-12-05T09:00:00-03:00',
    before:w=>{Object.defineProperty(w.document,'hidden',{value:false});},
    editData:(name,data)=>{if(name!=='feira.json')return;checks++;if(changed)data.events.find(e=>e.id==='grampa').time='13:30';}});
  // A consulta lê o arquivo de verdade; espera a leitura terminar antes de conferir.
  const visible=async()=>{app.fire(app.window.document,'visibilitychange');await new Promise(resolve=>setTimeout(resolve,100));await settle();};
  const opened=checks;
  changed=true;
  app.setNow('2026-12-05T09:05:00-03:00');await visible();
  assert.equal(checks,opened,'menos de 20 min depois, não consulta de novo');
  assert.equal(app.one('#data-update').hidden,true);
  app.setNow('2026-12-05T09:25:00-03:00');await visible();
  assert.equal(checks,opened+1);
  assert.equal(app.one('#data-update').hidden,false,'a mudança vira um aviso para recarregar');
});

test('catálogo fora do ar: a busca explica a falha e a agenda do dia continua',async t=>{
  const app=await openGuide(t,{route:'#hoje',now:'2026-12-05T15:40:00-03:00',unavailable:['catalog.json']});
  assert.match(app.one('#results').textContent,/Não foi possível carregar o catálogo/);
  assert.match(app.one('#agenda-items .next-up').textContent,/começa em 20 min/);
});

test('ficha de artista compartilhada mostra a pessoa, a mesa e as obras; um link antigo avisa que saiu do catálogo',async t=>{
  const route=name=>'#artista='+encodeURIComponent(Fair.personId({name}));
  const app=await openGuide(t,{route:route('Adriano Di Benedetto')});
  const card=app.one('#share-item');
  assert.equal(card.querySelector('h3').textContent,'Adriano Di Benedetto');
  assert.match(card.textContent,/K13/);
  assert.match(card.textContent,/Ainda estamos catalogando as obras deste perfil/);
  const gone=await openGuide(t,{route:route('Pessoa que saiu do catálogo')});
  assert.match(gone.one('#share-item').textContent,/Esta ficha não está mais no catálogo/);
});

test('A seguir ignora a sessão sem horário publicado, mesmo salva, e não inventa contagem',async t=>{
  const marcatti={id:'evento:marcatti-06',type:'Autógrafos',title:'Marcatti',date:'2026-12-06',place:'Artists’ Valley',source:'https://x'};
  const storage={'estante26-roteiro-v1':{'evento:marcatti-06':marcatti}};
  const app=await openGuide(t,{route:'#hoje',now:'2026-12-06T17:00:00-03:00',storage});
  const card=app.one('#agenda-items .next-up');
  assert.match(card.textContent,/A seguir hoje · começa em 30 min/,'a próxima sessão com horário, não a salva sem horário');
  assert.doesNotMatch(card.textContent,/Marcatti/);
  const late=await openGuide(t,{route:'#hoje',now:'2026-12-06T18:30:00-03:00',storage});
  assert.equal(late.one('#agenda-items .next-up'),null,'sem sessão com horário pela frente, não há cartão A seguir');
  assert.ok(late.many('#agenda-items article').some(el=>/Marcatti/.test(el.textContent)),'a sessão sem horário continua na agenda');
  assert.doesNotMatch(late.one('#agenda-items').textContent,/começa em/);
});

test('uma lista de 15 obras de títulos longos cabe num link curto e abre offline na casa do amigo',async t=>{
  let copied='';
  const app=await openGuide(t,{before:w=>{
    Object.defineProperty(w.navigator,'clipboard',{value:{writeText:async text=>{copied=text;}},configurable:true});
  }});
  app.one('#tabs [data-tab="work"]').click();
  const found=new Map();
  for(const term of ['tartarugas','ultimo','edicao','vol','integral','colecao','historia']){
    app.input('#query',term);
    for(const button of app.many('#grid [data-save-id^="obra:"]'))if(!found.has(button.dataset.saveId))found.set(button.dataset.saveId,term);
  }
  const saved=()=>Object.keys(app.savedStorage()['estante26-roteiro-v1']??{}).length;
  for(const id of [...found.keys()].sort((a,b)=>b.length-a.length)){
    if(saved()===15)break;
    app.input('#query',found.get(id));
    const button=app.many('#grid [data-save-id]').find(button=>button.dataset.saveId===id);
    if(button.getAttribute('aria-pressed')!=='true')button.click();
  }
  assert.equal(Object.keys(app.savedStorage()['estante26-roteiro-v1']).length,15);
  await app.go('#paradas');
  app.one('#share-stops').click();
  await settle();
  assert.match(copied,/#lista=/);
  assert.ok(copied.length<=2000,'link de '+copied.length+' caracteres');
  const friend=await openGuide(t,{route:new URL(copied).hash,cached:['feira.json','catalog.json']});
  assert.equal(friend.many('#list-items .shared-stop').length,15,'as 15 obras aparecem sem rede, a partir da cópia guardada');
  assert.equal(friend.one('#list-actions .list-join').textContent,'Juntar à minha lista (15 novas)');
});

// Meu dia (#65): o roteiro pessoal do Hoje, calculado no aparelho.
test('Meu dia junta pulseira, mesas na ordem da rota e a próxima sessão, também offline',async t=>{
  const person=(name,table)=>({id:'artista:'+name.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase(),type:'Artista',title:name,table,place:'',source:'https://x'});
  const picolo={id:'evento:picolo',type:'Autógrafos',title:'Gabriel Picolo',date:'2026-12-06',time:'17:30',place:'Estande Panini · nº 80 na planta geral',source:'https://x'};
  const late={...grampaStop,id:'evento:grampa'};
  const stops={[late.id]:late,[picolo.id]:picolo};
  for(const p of [person('Adri A.','B39-40'),person('Adriano Di Benedetto','K13')])stops[p.id]=p;
  for(const cached of [[],['feira.json','catalog.json']]){
    const app=await openGuide(t,{route:'#hoje',now:'2026-12-05T11:00:00-03:00',storage:{'estante26-roteiro-v1':stops},cached});
    const day=app.one('#agenda-items .my-day');
    assert.ok(day,'o bloco aparece no Hoje');
    const steps=app.many('#agenda-items .my-day-steps > li').map(li=>li.textContent);
    assert.match(steps[0],/^AntesPulseira: Rafael Grampá.*50 primeiros/,'pulseira de hoje primeiro');
    assert.match(steps[1],/^Dom 06\/12Pulseira: Gabriel Picolo/,'pulseira de domingo avisada desde já');
    assert.match(steps[2],/^Agora até 12h452 mesas na ordem da rota, antes de Rafael Grampá/);
    assert.ok(steps[2].indexOf('K13')<steps[2].indexOf('B39-40'),'da entrada, K antes de B');
    assert.match(steps[3],/^13h00Rafael Grampá.*Saia para lá até 12h45/);
  }
  // Marcar a mesa como visitada tira ela do roteiro.
  const app=await openGuide(t,{route:'#hoje',now:'2026-12-05T11:00:00-03:00',storage:{'estante26-roteiro-v1':stops,'estante26-visitas-v1':{K13:Date.parse('2026-12-05T10:50:00-03:00')}}});
  const step=app.many('#agenda-items .my-day-steps > li')[2].textContent;
  assert.match(step,/1 mesa/);
  assert.doesNotMatch(step,/K13/);
});

test('Meu dia vazio sugere autógrafos do dia e salvar uma sessão monta o roteiro na hora',async t=>{
  const app=await openGuide(t,{route:'#hoje',now:'2026-12-05T11:00:00-03:00'});
  const day=app.one('#agenda-items .my-day');
  assert.match(day.textContent,/Salve sessões e mesas/);
  const ideas=app.many('.my-day-ideas li');
  assert.ok(ideas.length>0&&ideas.length<=3);
  assert.match(ideas[0].textContent,/Autógrafos/,'autógrafos vêm primeiro');
  ideas[0].querySelector('[data-save-id]').click();
  await settle();
  assert.ok(app.one('#agenda-items .my-day-steps'),'o roteiro aparece sem recarregar');
  assert.equal(app.many('#agenda-items .my-day').length,1);
});
