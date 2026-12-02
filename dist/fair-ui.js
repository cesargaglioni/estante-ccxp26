"use strict";
const FairUI=(()=>{
 const key="estante26-roteiro-v1", badStorage=()=>{ $("fair-notice").textContent="Este navegador não permite salvar paradas entre visitas."; };
 let deck={}, saved={}, info={}, mapTable="", zoom=1, screen="", ready=false;
 try{saved=JSON.parse(localStorage.getItem(key)||"{}")||{}}catch{badStorage()}
 const isSaved=k=>Object.hasOwn(saved,k);
 const list=()=>Object.values(saved);
 const locations=w=>deck.locations?.[w.title]??[];
 const appointments=w=>(deck.events??[]).filter(e=>e.work===w.title);
 const listedTables=w=>[...new Set([...(w.tables??[]),w.table].filter(Boolean))];
 function storeItem(item){
  if(isSaved(item.id))delete saved[item.id];else saved[item.id]=item;
  try{localStorage.setItem(key,JSON.stringify(saved))}catch{badStorage()}
  updateSaveButtons();
  if(screen==="paradas")stops();
  if(["mapa","rota"].includes(screen))drawMap();
 }
 function saveBtn(item){
  const b=text("button",undefined,"save-stop");b.type="button";b.dataset.saveId=item.id;
  b.setAttribute("aria-label","Salvar nos favoritos: "+item.title);
  b.addEventListener("click",()=>storeItem(item));paintButton(b);return b;
 }
 function paintButton(b){
  const v=isSaved(b.dataset.saveId);b.textContent=v?"★ Salvo":"☆ Salvar";b.setAttribute("aria-pressed",String(v));
 }
 function updateSaveButtons(){
  document.querySelectorAll("[data-save-id]").forEach(paintButton);
  $("save-count").textContent=list().length?"("+list().length+")":"";
 }
 function tableBtn(t){
  const a=text("a","Mesa "+t,"table-link");a.href="#mapa="+encodeURIComponent(t);return a;
 }
 function itemWork(w){
  const loc=locations(w);
  const known=[...new Set(loc.map(x=>x.table).filter(Boolean))];
  const tables=known.length?known:loc.some(x=>x.place.startsWith("Estande"))?[]:listedTables(w);
  return {id:Fair.workId(w),type:"Obra",title:w.title,who:w.author,table:tables[0]||"",tables,
   tableProof:loc.some(x=>x.table)?"Local anunciado para a obra":"Mesa do artista · venda não confirmada",
   place:loc.map(x=>x.place).join(" / "), price:w.price||loc.find(x=>x.price)?.price||"",priceKind:w.price?Fair.priceKind(w.price):"",source:loc[0]?.source||w.url};
 }
 const itemPerson=p=>({id:Fair.personId(p),type:"Artista",title:p.name,table:p.table||"",place:p.location||"",source:p.url});
 const itemEvent=e=>({id:Fair.eventId(e),type:e.kind,title:e.who,who:e.work,date:e.date,time:e.time,end:e.end,place:e.place,source:e.source,access:e.access});
 function brief(w){
  const box=text("div",undefined,"visit-brief");const loc=locations(w), times=appointments(w);
  const row=text("div",undefined,"visit-row");add(row,saveBtn(itemWork(w)),PocketUI.shareButton("obra",Fair.workId(w)));add(box,row);
  if(loc.length){
   for(const p of loc){
    const line=text("p",undefined,"visit-location");
    add(line,p.table?tableBtn(p.table):text("strong",p.place),text("span",p.status,"subtle"),link("Fonte",p.source),p.mapSource?link("Mapa geral",p.mapSource):null);
    if(p.table)add(line,text("span",p.place.replace(/ · [A-N]\d.+$/,""),"subtle"));
    add(box,line);
    if(p.price){const pp=text("p",p.price,"price");if(p.priceSource)add(pp,text("span"," · "),link("Fonte do preço",p.priceSource));add(box,pp);}
   }
  }else add(box,text("p","Venda ou retirada na feira: local não confirmado.","subtle"));
  const artistTables=listedTables(w).filter(t=>!loc.some(x=>x.table===t));
  if(artistTables.length) {
   const row=text("p",undefined,"visit-location");add(row,text("span","Mesa de artista, sem confirmação de venda:","subtle"),...artistTables.map(tableBtn));add(box,row);
  }
  for(const e of times){const a=text("a",Fair.when(e)+" · "+e.kind+" · "+e.place);a.href="#evento="+e.id;add(box,text("div",undefined,"visit-time"));box.lastChild.append(a);}
  if(w.price&&!loc.some(x=>x.price===w.price)){add(box,text("p",w.price,"price"),text("span",Fair.priceKind(w.price),"price-kind"));}else if(!loc.some(x=>x.price))add(box,text("span","Preço não informado","price-kind"));
  if(loc.length)add(box,text("span","Fontes consultadas em "+deck.asOf+" · sem verificação de estoque","price-kind"));
  return box;
 }
 function fairPerson(p){
  const div=text("div",undefined,"visit-row");add(div,p.table?tableBtn(p.table):null,saveBtn(itemPerson(p)),PocketUI.shareButton("artista",Fair.personId(p)));return div;
 }
 const note=s=>$("fair-notice").textContent=s;
 function catalogLink(q,searchTab="work"){
  const a=text("a","Buscar no catálogo");a.href="#busca-feira";
  a.addEventListener("click",e=>{e.preventDefault();if(location.hash!=="#busca-feira")location.hash="busca-feira";for(const k of filterIds)$(k).value="";$("query").value=q;setTab(searchTab);$("query").scrollIntoView({block:"center"});});return a;
 }
 function agenda(){
  const box=$("agenda-items");box.replaceChildren();
  const day=$("agenda-day").value;
  const target=screen.startsWith("evento=")?screen.split("=")[1]:null;
  $("agenda-title").textContent=target?"Detalhe da sessão":screen==="hoje"?"Hoje na feira":screen==="autografos"?"Sessões de autógrafos":"Agenda de quadrinhos";
  const events=(deck.events??[]).filter(e=>target?e.id===target:(!day||e.date===day)&&(screen!=="autografos"||e.kind==="Autógrafos")).sort(Fair.ordered);
  if(screen==="hoje"&&(Fair.spDay()<"2026-12-02"||Fair.spDay()>"2026-12-06")){
   add(box,text("p","Hoje não é dia de feira. Veja os próximos eventos na agenda.","empty"),navLink("Abrir agenda completa","#agenda"));return;
  }
  if(!events.length)add(box,text("p",ready?"Nenhuma sessão confirmada neste recorte.":"Sem dados de agenda disponíveis no momento.","empty"));
  for(const e of events){
   const card=text("article",undefined,"event-card");
   add(card,text("p",Fair.when(e)+" · "+e.kind,"event-time"),text("h4",e.who),
    text("p",e.place,"event-place"),e.work?text("p",e.work):null,text("p",e.access,"subtle"),
    saveBtn(itemEvent(e)),PocketUI.shareButton("evento",e.id),link("Fonte da sessão",e.source));
   add(box,card);
  }
 }
 function navLink(label,href){const a=text("a",label);a.href=href;return a;}
 const SVG="http://www.w3.org/2000/svg";
 function shape(el,attrs,content){
  const n=document.createElementNS(SVG,el);Object.entries(attrs).forEach(([k,v])=>n.setAttribute(k,v));
  if(content)n.textContent=content;return n;
 }
 function drawMap(){
  const svg=$("map-svg");svg.replaceChildren();
  const fav=new Set(list().flatMap(v=>(v.tables??[v.table]).flatMap(Fair.tables)));
  const selects=Fair.tables(mapTable), showFav=$("only-saved").checked;
  for(const [t,x,y] of [["A",39,185],["B",39,332],["C",447,255],["D",551,185],["E",551,332],["F",965,185],["G",965,332],["H",1120,185],["I",1126,332],["J",1246,185],["K",1246,332],["L",1651,255],["M",1751,185],["N",1751,332]]){
   svg.append(shape("text",{x,y,class:"map-sector"},t));
  }
  for(const [x,y,w,h,name] of [[990,48,238,55,"Chiaroscuro Studios"],[2046,408,119,54,"Entrada público"]]){
   svg.append(shape("rect",{x,y,width:w,height:h,class:"map-land"}),shape("text",{x:x+w/2,y:y+h/2+6,class:"map-land-label"},name));
  }
  for(const [y,row] of [[232,"1234"],[272,"5678"]])Array.from(row).forEach((n,i)=>{const x=1081+i*19;svg.append(shape("rect",{x:x-8.5,y:y-10,width:17,height:20,fill:"#e1d4ea",stroke:"#877493"}),shape("text",{x,y:y+4,"text-anchor":"middle","font-size":10,fill:"#5a4c62"},n));});
  PocketUI.routeOverlay(svg,shape,false);
  for(const [k,[x,y]] of Object.entries(Fair.pos)){
   const decorated=selects.includes(k), favored=fav.has(k), dim=showFav&&!favored&&!decorated;
   const g=shape("a",{href:"#mapa="+k,"aria-label":"Mesa "+k,tabindex:decorated||favored?0:-1,class:"table-point"+(decorated?" selected":"")+(favored?" favorite":"")+(dim?" dim":"")});
   g.append(shape("rect",{x:x-8.5,y:y-10,width:17,height:20,rx:1}),shape("text",{x,y:y+4},k.slice(1)),shape("title",{},"Mesa "+k));
   svg.append(g);
  }
  PocketUI.routeOverlay(svg,shape,true);
  svg.style.width=(zoom*1750)+"px";
  const p=$("map-info");p.replaceChildren();
  $("map-message").textContent=showFav?(fav.size?fav.size+(fav.size===1?" mesa salva em destaque.":" mesas salvas em destaque."):"Nenhuma mesa salva. Salve uma obra ou autor para destacar."):"";
  if(!selects.length){add(p,text("p","Selecione uma mesa para ver quem está lá e quais obras estão no catálogo.","subtle"));return;}
  add(p,text("h4","Mesa "+mapTable),PocketUI.routeAddBtn(mapTable),PocketUI.shareButton("mapa",mapTable));
  const candidates=(data?.people??[]).filter(a=>Fair.tables(a.table).some(t=>selects.includes(t)));
  const exact=Object.entries(deck.locations??{}).filter(([,v])=>v.some(x=>Fair.tables(x.table).some(t=>selects.includes(t))));
  if(exact.length){
   add(p,text("p","Obras com local anunciado","map-label"));
   for(const [title] of exact){const row=text("p",title);add(row,text("span"," · "),catalogLink(title));add(p,row)}
  }
  if(candidates.length){
   add(p,text("p","Artistas e bibliografia da mesa","map-label"));
   for(const a of candidates){
    const card=text("article",undefined,"map-person");add(card,text("strong",a.name),socialRow([a.name]),saveBtn(itemPerson(a)));
    if(a.works.length){
     const d=text("details"),ul=text("ul");add(d,text("summary",a.works.length+" obras no catálogo · venda não confirmada"));
     for(const w of a.works){const li=text("li",w.title);add(li,text("span"," · "),catalogLink(w.title),saveBtn(itemWork(w)));add(ul,li)}
     add(d,ul);add(card,d);
    }
    add(p,card);
   }
  }else add(p,text("p","Nenhum artista desta mesa foi associado ao catálogo.","subtle"));
 }
 function locate(raw,center=true){
  const t=String(raw).trim().toUpperCase();
  if(!Fair.tables(t).length){$("map-message").textContent="Mesa não encontrada no esquema. Consulte a planta oficial.";return}
  mapTable=t; $("map-code").value=t;drawMap();
  if(center){
   const scroll=$("map-scroll"),first=Fair.pos[Fair.tables(t)[0]];
   const scale=$("map-svg").clientWidth/2200;scroll.scrollLeft=Math.max(0,first[0]*scale-scroll.clientWidth/2);
  }
 }
 function describeStop(item){
  const c=text("article",undefined,"stop-card"+(item.type==="Obra"&&PocketUI.bought(item.id)?" purchased":""));add(c,text("div",item.type,"event-time"),text("h4",item.title));
  if(item.date)add(c,text("p",Fair.when(item),"event-place"));
  if(item.place)add(c,text("p",item.place,"event-place"));
  if(item.table){const row=text("div",undefined,"visit-row");add(row,...(item.tables??[item.table]).map(tableBtn));add(c,row,item.tableProof?text("p",item.tableProof,"subtle"):null);}
  if(item.who&&item.type!=="Artista")add(c,text("p",item.who,"subtle"));
  if(item.price)add(c,text("p",[item.price,item.priceKind].filter(Boolean).join(" · "),"subtle"));
  if(item.access)add(c,text("p",item.access,"subtle"));
  add(c,saveBtn(item),link("Fonte",item.source));
  if(item.type==="Obra")add(c,PocketUI.stopPurchase(item,stops));
  return c;
 }
 function groupStops(){
  const pinned=list();const timed=pinned.filter(x=>x.date).sort(Fair.ordered);
  const untimed=pinned.filter(x=>!x.date);const byZone={};
  for(const x of untimed){const zone=x.table?"Fileira "+x.table[0]:x.place||"Local não informado";(byZone[zone]??=[]).push(x);}
  return [...(timed.length?[["Com dia marcado",timed]]:[]),...Object.entries(byZone).sort(([a],[b])=>a.localeCompare(b,"pt-BR")).map(([zone,ss])=>[zone,ss.sort((a,b)=>(a.table||"").localeCompare(b.table||"")||a.title.localeCompare(b.title,"pt-BR"))])];
 }
 function stops(){
  const box=$("stops-items");box.replaceChildren();
  $("export-stops").disabled=!list().length;
  add(box,PocketUI.total(),PocketUI.alerts(list()));
  if(!list().length){add(box,text("p","Nenhuma parada ainda. Use “Salvar” nas fichas, no mapa ou na agenda.","empty"),navLink("Buscar obras e artistas","#busca-feira"));return}
  for(const [zone,items] of groupStops()){
   const sec=text("section",undefined,"stop-group");add(sec,text("h4",zone,"stop-group-title"),...items.map(describeStop));add(box,sec)
  }
 }
 function exportStops(){
  const lines=["ROTEIRO · ESTANTE CCXP26","Horários locais de São Paulo. Disponibilidade e agenda podem mudar.",...groupStops().flatMap(([heading,items])=>["","# "+heading,...items.flatMap(i=>["",i.title,[i.date&&Fair.when(i),i.place,i.table&&"Mesa "+(i.tables??[i.table]).join(" / "),i.tableProof].filter(Boolean).join(" · "),i.who,i.access,i.price&&[i.price,i.priceKind].filter(Boolean).join(" · "),i.source].filter(Boolean))])];
  const url=URL.createObjectURL(new Blob([lines.join("\n")],{type:"text/plain;charset=utf-8"}));const a=document.createElement("a");a.href=url;a.download="roteiro-ccxp26.txt";a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
 }
 function route(initial=false){
  const raw=location.hash.slice(1);screen=raw.startsWith("mapa=")?"mapa":raw;
  if(!raw&&matchMedia("(max-width: 620px)").matches)screen="busca-feira";
  if(initial&&screen==="busca-feira"&&tab==="launch")setTab("work");
  const mode=screen==="busca-feira"||screen==="feira"||["hoje","autografos","agenda","mapa","rota","descobrir","paradas"].includes(screen)||/^(evento|obra|artista)=/.test(screen);
  $("feira").hidden=!mode;document.body.classList.toggle("fair-mode",mode);
  const showCatalog=!mode||screen==="busca-feira"||screen==="feira";
  document.querySelector(".catalog").hidden=!showCatalog;
  $("fair-agenda").hidden=!(["hoje","autografos","agenda"].includes(screen)||screen.startsWith("evento="));$("fair-map").hidden=!["mapa","rota"].includes(screen);$("fair-stops").hidden=screen!=="paradas";
  document.querySelectorAll(".fair-nav a").forEach(a=>a.hash==="#"+screen?a.setAttribute("aria-current","page"):a.removeAttribute("aria-current"));
  if(screen==="hoje"&&Array.from($("agenda-day").options).some(o=>o.value===Fair.spDay()))$("agenda-day").value=Fair.spDay();
  else if(["agenda","autografos"].includes(screen))$("agenda-day").value="";
  if(!$("fair-agenda").hidden)agenda();
  PocketUI.setPage(screen,deck);
  if(["mapa","rota"].includes(screen)){
   if(raw.startsWith("mapa=")){try{locate(decodeURIComponent(raw.slice(5)));}catch{drawMap();}}
   else drawMap();
  }
  if(screen==="paradas"){stops();redrawOffline();}
  updateSaveButtons();
  if(mode&&!initial)$("feira").scrollIntoView({block:"start"});
 }
 let offlineOK=false;
 function redrawOffline(){
  if(offlineOK){$("offline-note").textContent="Acesso offline preparado neste navegador. Última cópia salva; links externos exigem internet.";}
 }
 async function enableOffline(){
  const btn=$("offline-save");btn.disabled=true;
  $("offline-note").textContent="Preparando cópia para uso offline…";
  try {
   if(!("serviceWorker" in navigator))throw Error("Sem suporte");
   await navigator.serviceWorker.register("./feira-sw.js");
   const active=await Promise.race([navigator.serviceWorker.ready,new Promise((_,reject)=>setTimeout(()=>reject(Error("Tempo esgotado")),8000))]);
   await new Promise((resolve,reject)=>{
    const channel=new MessageChannel();const timeout=setTimeout(()=>reject(Error("Tempo esgotado")),12000);
    channel.port1.onmessage=e=>{clearTimeout(timeout);if(e.data?.ok)resolve();else reject(Error("Falha ao salvar cópia"))};
    active.active.postMessage({kind:"PREPARE"},[channel.port2]);
   });
   offlineOK=true;redrawOffline();
  }catch{$("offline-note").textContent="Não consegui preparar o offline. Use “Baixar roteiro” para salvar suas paradas no aparelho.";}
  finally{btn.disabled=false;}
 }
 function init(json){deck=json??{};ready=Boolean(json);if(!ready)note("Agenda e locais de venda não carregaram. O catálogo continua disponível.");route(true);}
 function update(){
  updateSaveButtons();if(["mapa","rota"].includes(screen))drawMap();if(screen==="paradas")stops();PocketUI.setPage(screen,deck);
 }
 const b=$("offline-save");b.addEventListener("click",enableOffline);
 $("export-stops").addEventListener("click",exportStops);
 $("agenda-day").addEventListener("change",()=>{if(screen==="hoje"&&$("agenda-day").value!==Fair.spDay()){location.hash="agenda";const chosen=$("agenda-day").value;setTimeout(()=>{$("agenda-day").value=chosen;agenda()},0);}else agenda()});
 $("map-form").addEventListener("submit",e=>{e.preventDefault();const code=$("map-code").value.trim().toUpperCase();if(Fair.tables(code).length)history.replaceState(null,"","#mapa="+encodeURIComponent(code));locate(code);});
 $("only-saved").addEventListener("change",drawMap);
 for(const [id,d] of [["zoom-in",.25],["zoom-out",-.25]])$(id).addEventListener("click",()=>{zoom=Math.min(2,Math.max(.5,zoom+d));if(mapTable)locate(mapTable);else drawMap();});
 window.addEventListener("hashchange",()=>route());
 document.querySelector(".fair-nav").addEventListener("click",e=>{const a=e.target.closest("a");if(!a||a.hash!==location.hash)return;e.preventDefault();route();});
 route(true);
 if("caches" in window)caches.has("estante26-offline-feira4").then(v=>{
  if(v)caches.match(new URL("./",location.href).href,{cacheName:"estante26-offline-feira4"}).then(c=>{if(c){offlineOK=true;redrawOffline();}}).catch(()=>{});
 }).catch(()=>{});
 function locateTable(code){locate(code);$("map-scroll").scrollIntoView({block:"nearest"});}
 return {init,update,brief,fairPerson,locations,appointments,redrawMap:drawMap,locateTable,savedTables:()=>list().flatMap(v=>(v.tables??[v.table]).flatMap(Fair.tables))};
})();
