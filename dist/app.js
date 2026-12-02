"use strict";
const $=id=>document.getElementById(id);
const text=(tag,value,cls)=>{const n=document.createElement(tag);if(value!==undefined)n.textContent=value;if(cls)n.className=cls;return n};
const events={lancamento:"Lançamento CCXP26",destaque:"Na CCXP26 · sem estreia confirmada",previsto:"Estreia prevista · não confirmada"};
const norm=s=>String(s??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
const link=(t,url)=>{if(!/^https?:\/\//i.test(url??""))return null;const a=text("a",t);a.href=url;a.target="_blank";a.rel="noopener noreferrer";return a};
const add=(el,...items)=>el.append(...items.filter(x=>x!=null));
const badge=(v,type)=>text("span",v,"badge"+(type==="lancamento"?" launch":""));
let data,instagram={},tab="launch",limit=24,current=[],all=[];
const genresOf=w=>Array.isArray(w.genres)?w.genres:[];
const filterIds=["query","country","status","genre","edition-type","work-origin"];
function distinctReleases(works){
 const seen=new Map();
 for(const w of works){
  const key=norm(w.title).replace(/[^a-z0-9]/g,"")+"|"+norm(w.publisher).replace(/[^a-z0-9]/g,"");
  const hit=seen.get(key);
  if(!hit){seen.set(key,{...w,credit:[w.author],tables:[w.table].filter(Boolean)});continue}
  if(!hit.credit.includes(w.author))hit.credit.push(w.author);
  if(w.table&&!hit.tables.includes(w.table))hit.tables.push(w.table);
  if(!hit.price&&w.price)hit.price=w.price;
  if(!hit.format&&w.format)hit.format=w.format;
  hit.genres=[...new Set([...genresOf(hit),...genresOf(w)])];
 }
 return Array.from(seen.values()).map(w=>({...w,author:w.credit.join(" · ")}));
}
const state=()=>({query:norm($("query").value.trim()),country:$("country").value,status:$("status").value,genre:$("genre").value,editionType:$("edition-type").value,origin:$("work-origin").value});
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
function workBlock(w,asCard){
 const box=text(asCard?"article":"div",undefined,asCard?"card "+w.event:"item");
 const badges=text("div",undefined,"badges");
 if(w.event)add(badges,badge(events[w.event],w.event));
 const ed=w.editorial??Editions.profile(w);
 const row=text("div",undefined,"editorial-line");
 add(row,ed.originLabel?text("span",ed.originLabel,"edit-origin"):null,ed.typeLabel?text("span",ed.typeLabel,"edit-type"):null,text("span",ed.stage,"edit-stage"));
 add(box,badges.children.length?badges:null,text(asCard?"h3":"h4",w.title),row);
 if(ed.detail)add(box,text("p",ed.detail,"editorial-note"));
 add(box,FairUI.brief(w));
 if(asCard)add(box,text("p",[w.author,w.country].filter(Boolean).join(" · "),"subtle"),socialRow(w.credit??[w.author]));
 const metadata=[w.year,w.publisher,w.format].filter(Boolean).join(" · ");
 if(metadata)add(box,text("p",metadata));
 const tags=text("div",undefined,"genres");
 const tagged=genresOf(w);
 if(tagged.length)tagged.forEach(g=>{
  const b=text("button",g,"genre-tag");b.type="button";b.title="Filtrar por "+g;
  b.addEventListener("click",()=>{$("genre").value=g;limit=24;render();$("genre").focus({preventScroll:true});$("genre").scrollIntoView({block:"nearest"});});add(tags,b);
 });
 else add(tags,text("span","Sem classificação","genre-tag unclassified"));
 add(box,tags);
 if(w.note)add(box,text("p",w.note,"subtle"));
 const refs=text("div",undefined,"sources");add(refs,link("Fonte da obra",w.url),ed.source&&ed.source!==w.url?link("Fonte da edição",ed.source):null,w.genreSource&&w.genreSource!==w.url?link("Fonte do gênero",w.genreSource):null,w.eventUrl&&w.eventUrl!==w.url?link("Fonte CCXP",w.eventUrl):null);if(refs.children.length)add(box,refs);
 return box;
}
function personBlock(p,works){
 const box=text("article",undefined,"card");const badges=text("div",undefined,"badges");
 add(badges,badge(p.country),null);
 add(box,badges,text("h3",p.name),text("p",p.location||"CCXP26","subtle"),FairUI.fairPerson(p),socialRow([p.name],true));
 if(!works.length)add(box,text("p","Nenhuma obra verificada nesta versão.","subtle"));
 else {
 const d=text("details",undefined,"details");d.open=works.length===1;
 add(d,text("summary",works.length+" "+(works.length===1?"obra verificada":"obras verificadas")));
 works.forEach(w=>add(d,workBlock(w,false)));add(box,d);
 }
 const ref=text("div",undefined,"sources");add(ref,link("Fonte da presença",p.url));if(ref.children.length)add(box,ref);return box;
}
const order=(a,b)=>Number(b.event==="lancamento")-Number(a.event==="lancamento")||Number(b.year.match(/^\d+/)?.[0]??0)-Number(a.year.match(/^\d+/)?.[0]??0);
function setTab(t){
 tab=t;limit=24;
 for(const b of $("tabs").querySelectorAll("button"))b.setAttribute("aria-pressed",String(b.dataset.tab===t));
 render();
}
function render(){
 if(!data)return;
 const {query,country,status,genre,editionType,origin}=state();
 const filt=w=>(!origin||w.editorial.origin===origin)&&(!status||w.editorial.state===status)&&(!editionType||w.editorial.kind===editionType)&&(!genre||(genre==="__unknown"?!genresOf(w).length:genresOf(w).includes(genre)));
 const filtered=all.filter(w=>(!country||w.country===country)&&filt(w));
 if(tab==="person"){
 current=data.people.filter(p=>(!country||p.country===country)&&(!(status||genre||editionType||origin)||p.works.some(filt))&&(matches(norm([p.name,p.table,p.country,igOf(p.name)?.handle,igOf(p.name)?"@"+igOf(p.name).handle:null].join(" ")),query)||p.works.some(w=>filt(w)&&matches(w.search,query))))
 .sort((a,b)=>Number(Boolean(b.works.length))-Number(Boolean(a.works.length))||a.name.localeCompare(b.name,"pt-BR"));
 }else {const hits=filtered.filter(w=>(tab!=="launch"||w.event==="lancamento")&&matches(w.search,query));current=tab==="launch"?distinctReleases(hits):hits;}
 $("grid").className="cards "+tab;$("grid").replaceChildren();
 $("results").textContent=current.length+" "+(tab==="person"?(current.length===1?"artista":"artistas"):(current.length===1?"registro":"registros"));
 const frag=document.createDocumentFragment();
 for(const v of current.slice(0,limit))frag.append(tab==="person"?personBlock(v,v.works.filter(filt)):workBlock(v,true));
 if(!current.length){const e=text("p","Nenhum resultado. Limpe os filtros ou teste uma palavra mais curta.","empty");frag.append(e)}
 $("grid").append(frag);$("more").hidden=current.length<=limit;
}
function csv(){
 const rows=[["Artista","Instagram","País do artista","Mesa","Título","Ano","Editora","Formato","Gênero","Preço","Origem da obra","Tipo de edição","Status da edição","O que há de novo","Fonte da edição","CCXP26","Fonte","Fonte CCXP","Notas"],...all.map(w=>[w.author,igOf(w.author)?"@"+igOf(w.author).handle:"",w.country,w.table,w.title,w.year,w.publisher,w.format,genresOf(w).join(", ")||"Sem classificação",w.price,w.editorial.originLabel,w.editorial.typeLabel,w.editorial.stage,w.editorial.detail,w.editorial.source,events[w.event],w.url,w.eventUrl,w.note])];
 const clean=v=>{let a=String(v??"");if(/^[=+\-@\t\r]/.test(a))a="'"+a;return '"'+a.replaceAll('"','""')+'"'};
 const url=URL.createObjectURL(new Blob(["\ufeff"+rows.map(r=>r.map(clean).join(";")).join("\r\n")],{type:"text/csv;charset=utf-8"}));const a=document.createElement("a");a.href=url;a.download="estante-ccxp26.csv";a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
}
$("tabs").addEventListener("click",e=>{const b=e.target.closest("button[data-tab]");if(b)setTab(b.dataset.tab)});
$("clear").addEventListener("click",()=>{for(const id of filterIds)$(id).value="";limit=24;render();$("query").focus()});
for(const id of filterIds)$(id).addEventListener(id==="query"?"input":"change",()=>{limit=24;render()});
$("more").addEventListener("click",()=>{limit+=24;render()});
$("download").addEventListener("click",()=>{if(data)csv()});
const readJSON=async path=>{const r=await fetch(path);if(!r.ok)throw new Error("Falha ao carregar");return r.json()};
Promise.all([readJSON("./catalog.json"),readJSON("./feira.json?v=4").catch(()=>null)]).then(([json,fair])=>{
 data=json;instagram=fair?.instagram??{};
 for(const p of data.people)for(const w of p.works){
  w.editorial=Editions.profile(w,fair?.editions);
  Object.assign(w,{author:p.name,country:p.country,table:p.table,search:norm([p.name,p.country,p.table,igOf(p.name)?.handle,igOf(p.name)?"@"+igOf(p.name).handle:null,w.title,w.publisher,w.note,w.editorial.detail,w.editorial.originLabel,w.editorial.typeLabel,...(fair?.locations?.[w.title]||[]).map(l=>l.place),...(fair?.events||[]).filter(e=>e.work===w.title).map(e=>e.place),...genresOf(w)].join(" "))});all.push(w);
 }
 FairUI.init(fair);
 all.sort(order);for(const p of data.people)p.works.sort(order);
 const countries=[...new Set(data.people.map(p=>p.country))].sort((a,b)=>a.localeCompare(b,"pt-BR"));
 for(const c of countries){const opt=text("option",c);opt.value=c;$("country").append(opt)}
 for(const [kind,title] of Object.entries(Editions.types)){if(!all.some(w=>w.editorial.kind===kind))continue;const o=text("option",title);o.value=kind;$("edition-type").append(o);}
 const categories=[...new Set(all.flatMap(genresOf))].sort((a,b)=>a.localeCompare(b,"pt-BR"));
 for(const g of categories){const opt=text("option",g);opt.value=g;$("genre").append(opt);}
 const withWorks=data.people.filter(p=>p.works.length>0).length, launches=distinctReleases(all.filter(w=>w.event==="lancamento")).length;
 $("hero-total").textContent=data.people.length;$("hero-works").textContent=all.length;$("hero-launch").textContent=launches;
 $("coverage").textContent="Recorte em "+data.asOf+". "+withWorks+" de "+data.people.length+" perfis têm pelo menos uma obra verificada. A meta é de até cinco registros recentes por autor; quando a cronologia ou o catálogo não são públicos, a seleção é parcial. Perfis sem obra permanecem no índice. Uma obra com coautores pode aparecer mais de uma vez na visão por créditos. Instagram: "+Object.keys(instagram).length+" fichas com perfil identificado. Sem @ não significa ausência de conta.";
 render();FairUI.update();
}).catch(()=>{$("results").textContent="Não foi possível carregar o catálogo. Recarregue a página para tentar de novo."});
