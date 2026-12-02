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
async function openGuide(t,{route='',mobile=true,storage={},now='2026-12-02T14:00:00-03:00',noAgenda=false}={}) {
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
    const response = read(name).then(JSON.parse);
    requests.push(response);
    return {ok:true,json:()=>response};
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
  return {window,one,many,input,fire,go,nextHash,downloadText};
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
  assert.ok(app.many('#stops-items [data-save-id]').every(el=>/remover.+minhas paradas/i.test(el.getAttribute('aria-label'))));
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
