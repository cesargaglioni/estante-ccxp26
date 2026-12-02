"use strict";
const $=id=>document.getElementById(id);
document.querySelector(".skip").addEventListener("click", event => {
 event.preventDefault();
 const main = $("conteudo");
 const target = main.querySelector("#feira:not([hidden]) .fair-area:not([hidden])") || main;
 target.tabIndex = -1;
 target.focus();
 target.scrollIntoView({block:"start"});
});
$("open-visitor-info").addEventListener("click", () => {
 const details = $("visitor-details");
 details.open = true;
 details.querySelector("summary").focus();
 details.scrollIntoView({block:"start"});
});
if (Fair.spDay() > "2026-12-06") $("archive-note").hidden = false;
const text=(tag,value,cls)=>{const n=document.createElement(tag);if(value!==undefined)n.textContent=value;if(cls)n.className=cls;return n};
const events={lancamento:"Lançamento CCXP26",destaque:"Na CCXP26 · sem estreia confirmada",previsto:"Estreia prevista · não confirmada"};
const norm=s=>String(s??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
const link=(t,url)=>{if(!/^https?:\/\//i.test(url??""))return null;const a=text("a",t);a.href=url;a.target="_blank";a.rel="noopener noreferrer";return a};
const add=(el,...items)=>el.append(...items.filter(x=>x!=null));
const badge=(v,type)=>text("span",v,"badge"+(type==="lancamento"?" launch":""));
let data,instagram={},tab="all",limit=24,current=[],all=[];
let editionIndex=Editions.index([]);
const genresOf=w=>Array.isArray(w.genres)?w.genres:[];
const profileType=p=>p.country==="Coletivo / marca"?"Coletivo / marca":"Artista";
const profileCountry=p=>!p.country||p.country==="Coletivo / marca"||p.country==="Origem a confirmar"?"País não informado":p.country;
const filterIds=["query","country","profile-type","status","genre","edition-type","work-origin"];
function otherCredits(w){
 return (w.editorial?.contributors??[]).map(({name,role})=>name+" ("+role+")").join(" · ");
}
function workCredits(w){
 const rows=w.credits||[w];
 const people=new Map(),notes=new Map();
 for(const row of rows){
  const {role,note}=Editions.creditNote(row);
  if(!people.has(row.author))people.set(row.author,new Set());
  if(role)people.get(row.author).add(role);
  if(note){
   if(!notes.has(note))notes.set(note,new Set());
   notes.get(note).add(row.author);
  }
 }
 const creditedProfiles=[...people].map(([name,roles])=>roles.size?name+" ("+[...roles].join(", ")+")":name);
 const byline=[...creditedProfiles,otherCredits(w)].filter(Boolean).join(" · ");
 return {byline,notes:[...notes].map(([note,names])=>names.size===people.size?note:[...names].join(" · ")+" — "+note)};
}
const state=()=>({query:norm($("query").value.trim()),country:$("country").value,profile:$("profile-type").value,status:$("status").value,genre:$("genre").value,editionType:$("edition-type").value,origin:$("work-origin").value});
const matches=(entry,q)=>!q||q.split(/\s+/).every(t=>entry.includes(t));
const igOf=name=>Object.hasOwn(instagram,name)?instagram[name]:null;
function socialRow(names,withSource=false){
 const b=text("div",undefined,"artist-social");
 for(const name of new Set(names)){
  const ig=igOf(name);if(!ig||!/^[a-zA-Z0-9_.]{1,30}$/.test(ig.handle))continue;
  const a=link("@"+ig.handle,"https://www.instagram.com/"+ig.handle+"/");a.setAttribute("aria-label",(ig.scope?ig.scope+" de ":"Instagram de ")+name+": @"+ig.handle);a.className="ig-chip";add(b,a);
  if(withSource&&ig.scope)add(b,text("span",ig.scope,"subtle"));
  if(withSource)add(b,link("Fonte do perfil",ig.source));
 }
 return b.children.length?b:null;
}
function recommendation(entry,showTitle){
 if(!entry)return null;
 const box=text("div",undefined,"reading-tip");
 add(box,text("strong",showTitle?"Por onde começar · "+entry.title:"Por que ler"),text("p",entry.why));
 if(showTitle&&entry.edition)add(box,text("p",entry.edition,"subtle"));
 add(box,link("Consultar a edição recomendada",entry.source));
 return box;
}
function workBlock(w,asCard){
 const box=text(asCard?"article":"div",undefined,asCard?"card "+(w.event==="lancamento"?"launch":w.event):"item");
 const ed=w.editorial??Editions.profile(w), credits=workCredits(w);
 add(box,text(asCard?"h3":"h4",w.title),text("p",credits.byline,"byline"));
 const markers=text("div",undefined,"badges");
 if(w.event)add(markers,badge(events[w.event],w.event));
 add(markers,text("span",ed.stage,"edit-stage"));add(box,markers);
 if(ed.detail)add(box,text("p",ed.detail,"editorial-note"));
 add(box,FairUI.brief(w),recommendation(FairUI.readingFor(w),false));

 const details=text("details",undefined,"details edition-details");
 add(details,text("summary","Edição, créditos e fontes"));
 const row=text("div",undefined,"editorial-line");
 add(row,ed.originLabel?text("span",ed.originLabel,"edit-origin"):null,ed.typeLabel?text("span",ed.typeLabel,"edit-type"):null);
 if(row.childElementCount)add(details,row);
 const metadata=[w.year,w.publisher,w.format].filter(Boolean).join(" · ");
 if(metadata)add(details,text("p",metadata));
 const tags=text("div",undefined,"genres");
 const tagged=genresOf(w);
 for(const genre of tagged){
  const button=text("button",genre,"genre-tag");button.type="button";button.title="Filtrar por "+genre;
  button.addEventListener("click",()=>{
   const filterPanel=$("filter-panel");if(filterPanel)filterPanel.open=true;
   $("genre").value=genre;limit=24;render();$("genre").focus({preventScroll:true});$("genre").scrollIntoView({block:"nearest"});
  });
  add(tags,button);
 }
 if(!tagged.length)add(tags,text("span","Gênero ainda não catalogado","genre-tag unclassified"));
 add(details,tags,socialRow(w.credit??[w.author]));
 for(const note of credits.notes)if(note!==ed.detail)add(details,text("p",note,"subtle"));
 const refs=text("div",undefined,"sources"),seen=new Set();
 function source(label,url){if(url&&!seen.has(url)){seen.add(url);add(refs,link(label,url));}}
 source("Consultar a edição",ed.source);
 source("Conferir os créditos da edição",ed.creditSource);
 for(const credit of w.credits||[w]){
  source("Consultar a obra",credit.url);source("Conferir o anúncio da feira",credit.eventUrl);source("Consultar o gênero",credit.genreSource);
 }
 add(details,refs);add(box,details);
 return box;
}
function personBlock(p,works){
 const box=text("article",undefined,"card");
 add(box,text("h3",p.name));
 const identity=[profileType(p),profileCountry(p)].filter(v=>v&&v!=="País não informado");
 if(identity.length)add(box,text("p",identity.join(" · "),"subtle"));
 const location=p.location;
 if(location)add(box,text("p",location,"subtle"));
 add(box,FairUI.fairPerson(p),socialRow([p.name],true),recommendation(FairUI.readingForArtist(p.name),true));
 if(!works.length)add(box,text("p","Ainda estamos catalogando as obras deste perfil.","subtle"));
 else{
  const d=text("details",undefined,"details");d.open=works.length===1;
  add(d,text("summary",works.length+" "+(works.length===1?"obra catalogada":"obras catalogadas")));
  works.forEach(w=>add(d,workBlock(w,false)));add(box,d);
 }
 const ref=text("div",undefined,"sources");add(ref,link("Conferir participação na CCXP",p.url));if(ref.children.length)add(box,ref);
 return box;
}
const order=(a,b)=>Number(b.event==="lancamento")-Number(a.event==="lancamento")||Number(b.year.match(/^\d+/)?.[0]??0)-Number(a.year.match(/^\d+/)?.[0]??0);
function setTab(t){
 tab=t;limit=24;
 for(const b of $("tabs").querySelectorAll("button"))b.setAttribute("aria-pressed",String(b.dataset.tab===t));
 render();
}
const countLabel=(n,one,many)=>n+" "+(n===1?one:many);
function internalLink(label,hash){
 const a=text("a",label);a.href="#"+hash;return a;
}
function profileHit(p){
 const card=text("article",undefined,"card search-hit");
 add(card,text("h3",p.name),text("p",p.works.length?countLabel(p.works.length,"crédito no catálogo","créditos no catálogo"):"Ainda não há obras catalogadas neste perfil.","subtle"));
 // Mesa, Salvar e perfil na própria linha do resultado.
 if(!p.table&&p.location)add(card,text("p",p.location,"subtle"));
 const row=FairUI.quickPerson(p);
 add(row,internalLink("Ver perfil","artista="+encodeURIComponent(Fair.personId(p))));
 add(card,row);return card;
}
function searchGroup(title,rows,toNode){
 const section=text("section",undefined,"search-group"),grid=text("div",undefined,"cards");
 add(section,text("h3",title+" ("+rows.length+")"));
 let shown=0;
 function appendNext(amount){
  const next=rows.slice(shown,shown+amount);
  for(const row of next)grid.append(toNode(row));
  shown+=next.length;
 }
 appendNext(4);add(section,grid);
 if(shown<rows.length){
  const more=text("button","Mostrar mais · "+title,"group-more");more.type="button";
  more.addEventListener("click",()=>{
   const old=shown;appendNext(12);
   const focus=grid.children[old];
   focus.tabIndex=-1;focus.focus();
   if(shown===rows.length)more.remove();
  });
  add(section,more);
 }
 return section;
}
function render(){
 markSearching();
 if(!data)return;
 const {query,country,profile,status,genre,editionType,origin}=state();
 const filters=filterIds.filter(id=>id!=="query"&&$(id).value);
 // No Modo Feira do celular, enquanto há texto, os resultados vêm agrupados logo abaixo do campo.
 const fairSearching=document.body.classList.contains("fair-search")&&Boolean(query);
 $("filter-label").textContent=filters.length?"Filtrar ("+filters.length+")":"Filtrar";
 $("credit-help").hidden=tab!=="work"||fairSearching;
 const workFacet=w=>(!origin||w.editorial.origin===origin)&&(!status||w.editorial.state===status)&&(!editionType||w.editorial.kind===editionType)&&(!genre||(genre==="__unknown"?!genresOf(w).length:genresOf(w).includes(genre)));
 const profileFacet=p=>(!country||profileCountry(p)===country)&&(!profile||profileType(p)===profile);
 const eligible=data.people.filter(profileFacet);
 const hasWorkFacets=Boolean(status||genre||editionType||origin);
 const codes=Fair.tables(query.replace(/^mesa\s+/,""));
 const queryCodes=new Set(codes);
 const matchesCode=table=>codes.length>0&&Fair.tables(table).some(code=>queryCodes.has(code));
 const workHits=eligible.flatMap(p=>p.works).filter(w=>workFacet(w)&&(matches(w.search,query)||matchesCode(w.table)||(codes.length>0&&FairUI.locations(w).some(place=>matchesCode(place.table))))).sort(order);
 const directPeople=eligible.filter(p=>(!hasWorkFacets||p.works.some(workFacet))&&(matches(p.search,query)||matchesCode(p.table)));
 const names=new Set(workHits.map(w=>w.author));
 const persons=tab==="person"?eligible.filter(p=>directPeople.includes(p)||names.has(p.name))
  .sort((a,b)=>Number(Boolean(b.works.length))-Number(Boolean(a.works.length))||a.name.localeCompare(b.name,"pt-BR")):directPeople;
 const grid=$("grid");
 grid.className="cards "+tab;grid.replaceChildren();
 $("more").hidden=true;
 const grouped=(tab==="all"||fairSearching)&&Boolean(query||filters.length);
 if(grouped){
  const titles=editionIndex.select(workHits);
  const tables=new Map();
  function includeTable(table,type,value){
   if(!table)return;
   if(!tables.has(table))tables.set(table,{people:new Set(),titles:new Set()});
   if(value)tables.get(table)[type].add(value);
  }
  for(const p of directPeople)includeTable(p.table,"people",p.name);
  for(const w of titles){
   for(const location of FairUI.locations(w)){
    if(!codes.length||matchesCode(location.table))includeTable(location.table,"titles",w.title);
   }
  }
  if(!filters.length)for(const code of codes){
   if(![...tables.keys()].some(range=>Fair.tables(range).includes(code)))includeTable(code);
  }
  // Numa busca por nome, a mesa que só repete o cartão do artista não ganha um cartão próprio.
  const shownPeople=new Set(directPeople.map(p=>p.name));
  const tableRows=[...tables].filter(([,info])=>codes.length||info.titles.size||![...info.people].every(name=>shownPeople.has(name))).sort(([a],[b])=>a.localeCompare(b,"pt-BR"));
  const sessions=query&&!filters.length?FairUI.findEvents(entry=>matches(entry,query)):[];
  const peopleGroup=directPeople.length?searchGroup("Artistas e coletivos",directPeople,profileHit):null;
  const tableGroup=tableRows.length?searchGroup("Mesas",tableRows,([table,info])=>{
   const card=text("article",undefined,"card search-hit"),heading=text("h3");
   add(heading,internalLink("Mesa "+table,"mapa="+encodeURIComponent(table)));
   add(card,heading);
   if(info.people.size)add(card,text("p","Na mesa: "+[...info.people].join(" · "),"subtle"));
   if(info.titles.size)add(card,text("p","Local indicado para "+[...info.titles].join(" · "),"subtle"));
   return card;
  }):null;
  // Um código de mesa põe as mesas primeiro; um nome põe primeiro quem tem esse nome (o cartão já traz a mesa).
  add(grid,...(codes.length?[tableGroup,peopleGroup]:[peopleGroup,tableGroup]));
  if(titles.length)grid.append(searchGroup("Obras",titles,w=>workBlock(w,true)));
  if(sessions.length)grid.append(searchGroup("Sessões",sessions,FairUI.eventHit));
  $("results").textContent=[countLabel(directPeople.length,"perfil","perfis"),countLabel(titles.length,"obra","obras"),...(tableRows.length||codes.length?[countLabel(tableRows.length,"mesa","mesas")]:[]),...(sessions.length?[countLabel(sessions.length,"sessão","sessões")]:[])].join(" · ");
 }else{
  const isPerson=tab==="person",isCredit=tab==="work";
  const isAll=tab==="all";
  current=isPerson?persons:isCredit?workHits:editionIndex.select(isAll?workHits:workHits.filter(w=>w.event==="lancamento"));
  const unit=isPerson?["perfil de artista ou coletivo","perfis de artistas e coletivos"]:isCredit?["crédito de obra","créditos de obras"]:isAll?["obra, lançamentos primeiro","obras, lançamentos primeiro"]:["lançamento anunciado","lançamentos anunciados"];
  $("results").textContent=countLabel(current.length,...unit);
  for(const v of current.slice(0,limit))grid.append(isPerson?personBlock(v,v.works.filter(workFacet)):workBlock(v,true));
  $("more").hidden=current.length<=limit;
 }
 if(!grid.childElementCount){
  const empty=text("div",undefined,"empty");
  const target=tab==="launch"?"lançamentos":tab==="work"?"obras":tab==="person"?"perfis":"resultados";
  add(empty,text("p","Não encontramos "+target+(query?" para “"+$("query").value.trim()+"”":"")+"."));
  if(filters.length){
   const labels=filters.map(id=>$(id).selectedOptions[0].textContent).join(" · ");
   add(empty,text("p","Filtros ativos: "+labels+"."));
   const clear=text("button","Remover filtros");clear.type="button";clear.addEventListener("click",clearFacets);add(empty,clear);
  }
  if(query&&tab!=="all"){
   if(!filters.length&&tab!=="person"&&directPeople.length)grid.append(searchGroup("Perfis encontrados",directPeople,profileHit));
   const general=text("button","Buscar em todo o catálogo");general.type="button";general.addEventListener("click",()=>setTab("all"));add(empty,general);
  }else if(!filters.length)add(empty,text("p","Tente o sobrenome, o título ou o código da mesa."));
  grid.prepend(empty);
 }
}
function csv(){
 const rows=[["Artista","Instagram","País do artista","Mesa do artista","Título","Ano","Editora","Formato","Gênero","Preço de referência e condição","Origem da obra","Tipo de edição","Status da edição","O que há de novo","Fonte da edição","CCXP26","Fonte","Fonte CCXP","Notas","Função no crédito","Na feira","Fontes dos locais","Fonte do preço","Demais créditos da edição","Fonte dos demais créditos"],...all.map(w=>{
  const visit=FairUI.itemWork(w),credit=Editions.creditNote(w);
  return [w.author,igOf(w.author)?"@"+igOf(w.author).handle:"",w.country==="Coletivo / marca"||w.country==="Origem a confirmar"?"":w.country,w.table,w.title,w.year,w.publisher,w.format,genresOf(w).join(", ")||"Sem classificação",visit.price,w.editorial.originLabel,w.editorial.typeLabel,w.editorial.stage,w.editorial.detail,w.editorial.source,events[w.event],w.url,w.eventUrl,credit.note,credit.role,visit.placeSummary,visit.places.map(loc=>loc.source).join(" | "),visit.priceSource,otherCredits(w),w.editorial.creditSource];
 })];
 const clean=v=>{let a=String(v??"");if(/^[=+\-@\t\r]/.test(a))a="'"+a;return '"'+a.replaceAll('"','""')+'"'};
 const url=URL.createObjectURL(new Blob(["\ufeff"+rows.map(r=>r.map(clean).join(";")).join("\r\n")],{type:"text/csv;charset=utf-8"}));const a=document.createElement("a");a.href=url;a.download="estante-ccxp26.csv";a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
}
$("tabs").addEventListener("click",e=>{const b=e.target.closest("button[data-tab]");if(b)setTab(b.dataset.tab)});
function clearFacets(){
 for(const id of filterIds)if(id!=="query")$(id).value="";
 limit=24;render();$("query").focus();
}
$("clear").addEventListener("click",clearFacets);
const smallLayout=matchMedia("(max-width: 620px)");
function positionSearch(){
 const searchInFair=smallLayout.matches&&["#busca-feira","#feira"].includes(location.hash);
 document.body.classList.toggle("fair-search",searchInFair);
 markSearching();
 const dest=$(searchInFair?"fair-search-slot":"catalog-search-slot");
 if($("catalog-search").parentNode!==dest)dest.append($("catalog-search"));
}
function markSearching(){
 const was=document.body.classList.contains("searching");
 const now=document.body.classList.contains("fair-search")&&Boolean($("query").value.trim());
 document.body.classList.toggle("searching",now);
 // Ao começar a digitar no celular, o campo sobe para o topo e os resultados aparecem logo abaixo, acima do teclado.
 if(now&&!was&&document.activeElement===$("query"))$("catalog-search").scrollIntoView({block:"start"});
}
function applyMedia(){
 $("filter-panel").open=!smallLayout.matches;
 positionSearch();
}
const navToggle=$("nav-toggle");
function setMore(open){navToggle.setAttribute("aria-expanded",String(open));}
navToggle.addEventListener("click",()=>setMore(navToggle.getAttribute("aria-expanded")!=="true"));
$("extra-navigation").addEventListener("click",e=>{if(e.target.closest("a,button"))setMore(false);});
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&navToggle.getAttribute("aria-expanded")==="true"){setMore(false);navToggle.focus();}});
document.addEventListener("click",e=>{if(!e.target.closest(".fair-nav"))setMore(false);});
window.addEventListener("hashchange",positionSearch);
smallLayout.addEventListener("change",applyMedia);
applyMedia();
for(const id of filterIds)$(id).addEventListener(id==="query"?"input":"change",()=>{limit=24;render()});
$("more").addEventListener("click",()=>{limit+=24;render()});
$("download").addEventListener("click",()=>{if(data)csv()});
// Data edits keep the same ?v=, so always revalidate; give up on a stalled network.
async function readJSON(kind){
 const stop=new AbortController(), timer=setTimeout(()=>stop.abort(),15000);
 try{
  const response=await fetch(OfflineGuide.dataPaths[kind],{cache:"no-cache",signal:stop.signal});
  if(response.ok){
   const json=await response.json();
   if(OfflineGuide.validData(kind,json)){
    // One hand-edited session without a usable date must not break the agenda.
    if(kind==="fair")json.events=json.events.filter(e=>{
     const ok=/^\d{4}-\d{2}-\d{2}$/.test(e.date)&&(!e.time||/^\d{1,2}:\d{2}$/.test(e.time));
     if(!ok)console.error("Sessão ignorada por data ou horário inválido: "+e.id);
     return ok;
    });
    return {json,state:OfflineGuide.fromCache(response)?"cached":"current"};
   }
   console.error("Dados inválidos em "+kind);
  }
 }catch(e){console.error(e)}
 finally{clearTimeout(timer)}
 return {json:null,state:"unavailable"};
}
// Both deferred UI scripts must be available before the catalog is rendered.
document.addEventListener("DOMContentLoaded", () => {
Promise.all([readJSON("catalog"),readJSON("fair")]).then(([catalogResponse,fairResponse])=>{
 const fair=fairResponse.json,sources={catalog:catalogResponse.state,fair:fairResponse.state};
 data=catalogResponse.json;
 if(!data){
  FairUI.init(fair,sources);
  $("results").textContent="Não foi possível carregar o catálogo. Recarregue a página para tentar de novo.";
  return;
 }
 instagram=fair?.instagram??{};
 for(const p of data.people){
  const handle=igOf(p.name)?.handle;
  p.search=norm([p.name,p.table,p.location,profileType(p),profileCountry(p),handle?"@"+handle:""].join(" "));
 }
 for(const p of data.people)for(const w of p.works){
  Object.assign(w,{author:p.name,country:p.country,table:p.table});
  all.push(w);
 }
 all.sort(order);
 editionIndex=Editions.index(all,fair);
 for(const w of all){
  w.editorial=editionIndex.profile(w);
  const handle=igOf(w.author)?.handle;
  w.search=norm([w.author,w.country,w.table,handle,handle&&"@"+handle,w.title,w.publisher,w.note,
   w.editorial.detail,w.editorial.originLabel,w.editorial.typeLabel,otherCredits(w),...editionIndex.locations(w).map(l=>l.place),
   ...editionIndex.appointments(w).map(e=>e.place),...genresOf(w)].join(" "));
 }
 // A broken fair entry must not take the catalog down with it.
 try{FairUI.init(fair,sources)}catch(e){console.error(e);FairUI.init(null,{...sources,fair:"unavailable"})}
 for(const p of data.people)p.works.sort(order);
 const countries=[...new Set(data.people.map(profileCountry))].sort((a,b)=>a.localeCompare(b,"pt-BR"));
 for(const c of countries){const opt=text("option",c);opt.value=c;$("country").append(opt)}
 for(const [kind,title] of Object.entries(Editions.types)){if(!all.some(w=>w.editorial.kind===kind))continue;const o=text("option",title);o.value=kind;$("edition-type").append(o);}
 const categories=[...new Set(all.flatMap(genresOf))].sort((a,b)=>a.localeCompare(b,"pt-BR"));
 for(const g of categories){const opt=text("option",g);opt.value=g;$("genre").append(opt);}
 const withWorks=data.people.filter(p=>p.works.length>0).length, launches=editionIndex.select(all.filter(w=>w.event==="lancamento")).length;
 $("hero-total").textContent=data.people.length;$("hero-works").textContent=withWorks;$("hero-launch").textContent=launches;
 $("catalog-date").textContent="Catálogo de "+data.asOf+(data.review?.date?" · Revisão de "+data.review.date:"");
 $("coverage").textContent="Recorte em "+data.asOf+". "+withWorks+" de "+data.people.length+" perfis têm pelo menos uma obra verificada. A meta é de até cinco registros recentes por autor; quando a cronologia ou o catálogo não são públicos, a seleção é parcial. Perfis sem obra permanecem no índice. Uma obra com coautores pode aparecer mais de uma vez na visão por créditos. Instagram: "+Object.keys(instagram).length+" fichas com perfil identificado. Sem @ não significa ausência de conta.";
 if(data.review?.scope)$("coverage").append(" Revisão de "+data.review.date+": "+data.review.scope);
 render();FairUI.update();
}).catch(e=>{console.error(e);$("results").textContent="Não foi possível carregar o catálogo. Recarregue a página para tentar de novo."});
}, {once:true});

/* Atalhos de busca e buscas recentes (ficam só neste navegador) */
const recentKey="estante26-recentes";
const readRecents=()=>{try{const v=JSON.parse(localStorage.getItem(recentKey));return Array.isArray(v)?v.filter(x=>typeof x==="string").slice(0,5):[]}catch{return []}};
const writeRecents=list=>{try{localStorage.setItem(recentKey,JSON.stringify(list.slice(0,5)))}catch{}};
function paintRecents(){
 const list=readRecents(),box=$("recent-searches");
 box.hidden=!list.length||Boolean($("query").value.trim());
 $("recent-list").replaceChildren(...list.map(q=>{const b=text("button",q);b.type="button";b.className="chip";b.addEventListener("click",()=>{$("query").value=q;limit=24;render();$("query").focus();paintRecents();});return b;}));
}
function rememberQuery(){
 const q=$("query").value.trim();
 if(q.length<2)return;
 writeRecents([q,...readRecents().filter(x=>norm(x)!==norm(q))]);
}
$("query").addEventListener("change",()=>{rememberQuery();paintRecents();});
$("query").addEventListener("input",paintRecents);
$("recent-clear").addEventListener("click",()=>{writeRecents([]);paintRecents();});
document.querySelector('[data-chip="launch"]').addEventListener("click",()=>{setTab("launch");$("tabs").scrollIntoView({block:"nearest"});});
paintRecents();
