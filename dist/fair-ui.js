"use strict";
const FairUI=(()=>{
 const key="estante26-roteiro-v1", badStorage=()=>{ $("fair-notice").textContent="Este navegador não guarda paradas entre visitas."; };
 let initialized=false, deck={}, mapTable="", zoom=matchMedia("(pointer:coarse)").matches?1.5:1, screen="", ready=false;
 const saved=SavedStops.open({
  read:()=>{
   const raw=localStorage.getItem(key);
   let value;
   try{value=JSON.parse(raw||"{}")}catch{}
   if(value && typeof value==="object" && !Array.isArray(value))return value;
   // Unreadable list: keep a copy for recovery and start over instead of blocking every save.
   if(raw){try{localStorage.setItem(key+"-recuperacao",raw)}catch{}}
   return {};
  },
  write:items=>localStorage.setItem(key,JSON.stringify(items)),
  canonicalId:id=>Editions.id(id)
 });
 const {list,has:isSaved}=saved;
 const outsideNotice="Fora do guia atual. Última referência salva neste aparelho.";
 const activeItems=items=>items.filter(item=>!item.outsideGuide);
 const savedTables=()=>activeItems(list()).flatMap(item=>item.tables??[item.table]);
 function currentItem(id){
  if(id.startsWith("obra:")){
   const work=editionIndex.find(id);
   return work&&itemWork(work);
  }
  if(id.startsWith("artista:")){
   const person=data.people.find(p=>Fair.personId(p)===id);
   return person&&itemPerson(person);
  }
  const event=deck.events?.find(e=>Fair.eventId(e)===id);
  return event&&itemEvent(event);
 }
 const locations=w=>editionIndex.locations(w);
 const appointments=w=>editionIndex.appointments(w);
 const listedTables=w=>[...new Set([...(w.tables??[]),w.table].filter(Boolean))];
 function storeItem(item){
  const savedNow=!isSaved(item.id);
  const snapshot=savedNow&&item.type==="Obra"?(currentItem(item.id)??item):item;
  const persisted=saved.set(snapshot,savedNow);
  let message=(savedNow?"Parada salva: ":"Parada removida: ")+item.title+".";
  if(!persisted){badStorage();message+=" A alteração só vale nesta visita.";}
  $("save-status").textContent=message;
  updateSaveButtons();
  if(screen==="paradas")stops();
  if(["mapa","rota"].includes(screen))drawMap();
 }
 function saveBtn(item){
  const b=text("button",undefined,"save-stop");b.type="button";b.dataset.saveId=item.id;
  b.dataset.saveTitle=item.title;
  b.addEventListener("click",()=>storeItem(item));paintButton(b);return b;
 }
 function paintButton(b){
  const v=isSaved(b.dataset.saveId);b.textContent=v?"★ Salvo":"☆ Salvar";b.setAttribute("aria-pressed",String(v));b.setAttribute("aria-label",(v?"Remover parada: ":"Salvar parada: ")+b.dataset.saveTitle);
 }
 function updateSaveButtons(){
  document.querySelectorAll("[data-save-id]").forEach(paintButton);
  const count=list().length;
  $("save-count").textContent=count?"("+count+")":"";
 }
 function tableBtn(t){
  const a=text("a","Mesa "+t,"table-link");a.href="#mapa="+encodeURIComponent(t);return a;
 }
 function itemWork(w){
  const places=locations(w).map(loc=>loc.checkedOn||!deck.asOf?loc:{...loc,checkedOn:deck.asOf});
  const workTables=[...new Set(places.map(loc=>loc.table).filter(Boolean))];
  const artistTables=listedTables(w).filter(code=>!workTables.includes(code));
  const tables=workTables.length?workTables:places.some(loc=>loc.place.startsWith("Estande"))?[]:artistTables;
  const priceRefs=new Map();
  for(const loc of places)if(loc.price)priceRefs.set(Editions.priceLabel(loc.price),loc.priceSource||loc.source);
  for(const credit of w.credits||[w]){
   const references=credit.priceRefs?.length?credit.priceRefs:[{label:credit.price,source:credit.priceSource}];
   for(const reference of references){
    const label=Editions.priceLabel(reference.label);
    if(label&&!priceRefs.get(label))priceRefs.set(label,reference.source||"");
   }
  }
  const price=[...priceRefs.keys()].join(" / ");
  const rows=places.map(loc=>[loc.place,loc.status].filter(Boolean).join(" · "));
  if(artistTables.length)rows.push("Mesa de artista · "+artistTables.join(" / ")+". Venda nessa mesa a confirmar.");
  if(!rows.length)rows.push("Ponto de venda ou retirada a confirmar.");
  return {id:Editions.id(w),type:"Obra",title:w.title,who:workCredits(w).byline,
   table:tables[0]||"",tables,tableProof:workTables.length?"Mesa indicada para a obra":"Mesa de artista. Venda a confirmar.",
   place:places.map(loc=>loc.place).join(" / "),places,artistTables,placeSummary:rows.join(" | "),
   price,priceKind:"",priceSource:[...new Set(priceRefs.values())].filter(Boolean).join(" | "),priceRefs:[...priceRefs],source:places[0]?.source||w.url};
 }
 function visitPlace(item){
  const box=text("div",undefined,"work-places");
  for(const loc of item.places){
   const row=text("p",undefined,"visit-location");
   const place=loc.table?loc.place.replace(/ · [A-N]\d.+$/,""):loc.place;
   add(row,loc.table?tableBtn(loc.table):null,text("strong",place),text("span",loc.status,"subtle"));
   add(row,link("Ver anúncio",loc.source),loc.mapSource?link("Mapa do pavilhão",loc.mapSource):null);
   if(loc.checkedOn)add(row,text("span","Fonte consultada em "+loc.checkedOn,"subtle"));
   add(box,row);
  }
  if(item.artistTables.length){
   const group=text("div",undefined,"artist-tables");
   const tables=text("div",undefined,"artist-table-links");
   const caveat=item.artistTables.length===1?"Venda nessa mesa a confirmar.":"Venda nessas mesas a confirmar.";
   add(tables,...item.artistTables.map(tableBtn));
   add(group,text("span","Onde encontrar quem fez a obra","subtle"),tables,text("span",caveat,"subtle"));
   add(box,group);
  }
  if(!item.places.length&&!item.artistTables.length)add(box,text("p",item.placeSummary,"subtle"));
  return box;
 }
 function readingForArtist(name){
  const key=s=>norm(s).replace(/\.$/,"");
  return deck.discovery?.entries?.find(entry=>key(entry.artist)===key(name)||(name==="Picolo"&&entry.artist==="Gabriel Picolo"));
 }
 function readingFor(w){
  for(const name of w.credit||[w.author]){
   const entry=readingForArtist(name);if(!entry)continue;
   const title=norm(w.title),expected=norm(entry.title);
   if(title===expected||title.startsWith(expected+": "))return entry;
  }
 }
 const itemPerson=p=>({id:Fair.personId(p),type:"Artista",title:p.name,table:p.table||"",place:p.location||"",source:p.url});
 const itemEvent=e=>({id:Fair.eventId(e),type:e.kind,title:e.who,who:e.work,date:e.date,time:e.time,end:e.end,place:e.place,source:e.source,access:e.access,accessKind:e.accessKind,accessSteps:e.accessSteps,fromTime:e.fromTime});
 function brief(w){
  const box=text("div",undefined,"visit-brief"),item=itemWork(w);
  const visitActions=text("div",undefined,"visit-actions");
  if(item.priceRefs.length){
   for(const [label,source] of item.priceRefs){
    const price=text("p",label,"price");
    if(source)add(price,text("span"," · "),link("Ver preço na fonte",source));
    add(visitActions,price);
   }
  }else add(visitActions,text("p","Preço ainda não informado.","price-kind"));
  for(const e of appointments(w)){
   const a=text("a",Fair.when(e)+" · "+e.kind+" · "+e.place);a.href="#evento="+e.id;
   const row=text("p",undefined,"visit-time");add(row,a);add(visitActions,row);
  }
  const row=text("div",undefined,"visit-row");
  add(row,saveBtn(item),PocketUI.shareButton("obra",item.id));
  add(visitActions,row);
  add(box,text("strong","Na feira"),visitPlace(item),visitActions);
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
 function dayLabel(day){
  const date=new Date(day+"T12:00:00-03:00");
  const weekday=date.toLocaleDateString("pt-BR",{weekday:"long",timeZone:"America/Sao_Paulo"});
  return weekday+", "+Number(day.slice(8))+"/"+day.slice(5,7);
 }
 function showAccessSteps(card,steps){
  add(card,text("strong","Como participar"));
  const list=text("ol");
  for(const step of steps)add(list,text("li",step));
  add(card,list);
 }
 function sessionTime(event){
  if(!event.time)return "horário a confirmar";
  const [hour,minute]=event.time.split(":");
  return (event.fromTime?"a partir das ":"")+Number(hour)+"h"+(minute==="00"?"":minute);
 }
 function agenda(){
  const box=$("agenda-items");box.replaceChildren();
  const target=screen.startsWith("evento=")?screen.slice(7):null;
  const today=Fair.spDay();
  const day=screen==="hoje"?today:$("agenda-day").value;
  $("agenda-day-filter").hidden=target!==null;
  $("agenda-title").textContent=target!==null?"Detalhe da sessão":screen==="hoje"?"Hoje na feira":screen==="autografos"?"Sessões de autógrafos":"Agenda de quadrinhos";
  if(!ready){add(box,text("p","A agenda ainda não está disponível.","empty"));return;}
  const allEvents=deck.events??[];
  const upcoming=allEvents.map(e=>e.date).filter(date=>date>day).sort()[0];
  const shown=allEvents.filter(e=>target!==null?e.id===target:(!day||e.date===day)&&(screen!=="autografos"||e.kind==="Autógrafos")).sort(Fair.ordered);
  if(!shown.length){
   if(target!==null){
    add(box,text("p","Esta sessão não está no guia.","empty"),navLink("Ver agenda completa","#agenda"));
   }else if(screen==="hoje"&&today>"2026-12-06"){
    add(box,text("p","A CCXP26 terminou em 6 de dezembro. A programação continua disponível para consulta.","empty"),navLink("Consultar a programação de 3 a 6/12","#agenda"));
   }else if(screen==="hoje"&&upcoming&&today<upcoming&&!allEvents.some(e=>e.date<=today)){
    const count=allEvents.filter(e=>e.date===upcoming).length;
    add(box,text("p","A feira ainda não começou. A primeira programação do guia é em "+dayLabel(upcoming)+".","empty"),navLink("Ver "+(count===1?"a atividade":"as "+count+" atividades")+" de "+dayLabel(upcoming),"#agenda="+upcoming));
   }else{
    const category=screen==="autografos"?"autógrafos cadastrados":"atividades cadastradas";
    add(box,text("p",day?"O guia não tem "+category+" para "+dayLabel(day)+".":"Ainda não há atividades neste recorte.","empty"));
    if(upcoming){
     const count=allEvents.filter(e=>e.date===upcoming).length;
     const label=count===1?"Ver a atividade":"Ver as "+count+" atividades";
     add(box,navLink(label+" de "+dayLabel(upcoming),"#agenda="+upcoming));
    }
    else add(box,navLink("Ver agenda completa","#agenda"));
   }
   return;
  }
  if(target!==null)add(box,navLink("Ver agenda de "+dayLabel(shown[0].date),"#agenda="+shown[0].date));
  const eventCard=e=>{
   const card=text("article",undefined,"event-card");
   const stamp=(target!==null?dayLabel(e.date)+" · ":"")+sessionTime(e)+" · "+e.kind;
   if(e.accessSteps?.length){
    add(card,text("p",stamp,"event-time"),text("h4",e.who),e.work?text("p",e.work):null);
    if(e.accessKind==="pulseira")add(card,text("span","Pulseira","badge access-badge"));
    showAccessSteps(card,e.accessSteps);
   }else{
    add(card,text("p",stamp,"event-time"),text("h4",e.who),e.work?text("p",e.work):null,text("p",e.place,"event-place"),text("p",e.access,"subtle"));
   }
   if(e.gateSource)add(card,link("Horários de entrada da CCXP",e.gateSource));
   add(card,saveBtn(itemEvent(e)),PocketUI.shareButton("evento",e.id),link("Fonte da sessão",e.source));
   return card;
  };
  if(target!==null){for(const e of shown)add(box,eventCard(e));return;}
  const hourOf=e=>e.time?Number(e.time.slice(0,2)):null;
  const groups=[];
  for(const e of shown){
   const h=hourOf(e),key=e.date+"|"+h;
   let g=groups.at(-1);
   if(!g||g.key!==key){g={key,date:e.date,hour:h,events:[]};groups.push(g);}
   g.events.push(e);
  }
  const nowHour=Fair.spHour();
  const over=g=>screen==="hoje"&&g.hour!==null&&g.hour<nowHour&&day===today;
  const done=groups.filter(over);
  const section=g=>{
   const wrap=text("section",undefined,"hour-group");
   const label=g.hour===null?"Horário a confirmar":(day?"":dayLabel(g.date).split(",")[0].slice(0,3)+" "+Number(g.date.slice(8))+"/"+g.date.slice(5,7)+" · ")+g.hour+"h";
   add(wrap,text("h4",label,"hour-head"));
   const list=text("div",undefined,"event-list");
   for(const e of g.events)add(list,eventCard(e));
   add(wrap,list);
   return wrap;
  };
  if(done.length){
   const details=text("details",undefined,"hour-done");
   add(details,text("summary","Já aconteceram hoje ("+done.reduce((n,g)=>n+g.events.length,0)+")"));
   for(const g of done)add(details,section(g));
   add(box,details);
  }
  for(const g of groups)if(!done.includes(g))add(box,section(g));
 }
 function navLink(label,href){const a=text("a",label);a.href=href;return a;}
 const SVG="http://www.w3.org/2000/svg";
 function shape(el,attrs,content){
  const n=document.createElementNS(SVG,el);Object.entries(attrs).forEach(([k,v])=>n.setAttribute(k,v));
  if(content)n.textContent=content;return n;
 }
 let mapError="";
 function drawMap(){
  const svg=$("map-svg");svg.replaceChildren();
  if(!ready){$("map-message").textContent=initialized?"As mesas não carregaram. Recarregue com internet ou abra a planta oficial em PDF, logo abaixo do mapa.":"Carregando as mesas…";return;}
  const fav=new Set(savedTables().flatMap(Fair.tables));
  const selects=Fair.tables(mapTable), showFav=$("only-saved").checked;
  for(const [t,x,y] of [["A",39,185],["B",39,332],["C",447,255],["D",551,185],["E",551,332],["F",965,185],["G",965,332],["H",1120,185],["I",1126,332],["J",1246,185],["K",1246,332],["L",1651,255],["M",1751,185],["N",1751,332]]){
   svg.append(shape("text",{x,y,class:"map-sector"},t));
  }
  for(const [x,y,w,h,name] of [[990,48,238,55,"Chiaroscuro Studios"],[2046,408,119,54,"Entrada público"]]){
   svg.append(shape("rect",{x,y,width:w,height:h,class:"map-land"}),shape("text",{x:x+w/2,y:y+h/2+6,class:"map-land-label"},name));
  }
  for(const [y,row] of [[232,"1234"],[272,"5678"]])Array.from(row).forEach((n,i)=>{const x=1081+i*19;svg.append(shape("rect",{x:x-8.5,y:y-10,width:17,height:20,class:"map-fixed"}),shape("text",{x,y:y+4,class:"map-fixed-label"},n));});
  PocketUI.routeOverlay(svg,shape,false);
  for(const [k,[x,y]] of Object.entries(Fair.pos)){
   const decorated=selects.includes(k), favored=fav.has(k), dim=showFav&&!favored&&!decorated;
   const g=shape("a",{href:"#mapa="+k,"aria-label":"Mesa "+k,tabindex:decorated||favored?0:-1,class:"table-point"+(decorated?" selected":"")+(favored?" favorite":"")+(dim?" dim":"")});
   g.append(shape("rect",{x:x-9.5,y:y-15,width:19,height:30,class:"table-hit"}),shape("rect",{x:x-8.5,y:y-10,width:17,height:20,rx:1}),shape("text",{x,y:y+4},k.slice(1)),shape("title",{},"Mesa "+k));
   svg.append(g);
  }
  PocketUI.routeOverlay(svg,shape,true);
  svg.style.width=(zoom*1750)+"px";
  const p=$("map-info");p.replaceChildren();
  $("map-message").textContent=mapError||(showFav?(fav.size?fav.size+(fav.size===1?" mesa de parada em destaque.":" mesas de paradas em destaque."):"Nenhuma parada com mesa. Salve uma obra ou artista para destacar."):"");
  if(!selects.length){add(p,text("p","Selecione uma mesa para ver quem está lá e quais obras estão no catálogo.","subtle"));return;}
  add(p,text("h4","Mesa "+mapTable),PocketUI.routeAddBtn(mapTable),PocketUI.shareButton("mapa",mapTable));
  const candidates=(data?.people??[]).filter(a=>Fair.tables(a.table).some(t=>selects.includes(t)));
  const announced=new Map();
  for(const [title,places] of Object.entries(deck.locations??{})){
   for(const place of places){
    if(!Fair.tables(place.table).some(code=>selects.includes(code)))continue;
    const edition=editionIndex.forReference(title,place);
    const key=edition?Editions.id(edition):title;
    announced.set(key,{title:edition?.title??title,id:edition?key:null});
   }
  }
  if(announced.size){
   add(p,text("p","Obras com local anunciado","map-label"));
   for(const entry of announced.values()){
    const row=text("p",entry.title);
    if(entry.id)add(row,text("span"," · "),internalLink("Ver ficha no catálogo","obra="+encodeURIComponent(entry.id)));
    add(p,row);
   }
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
 function locate(raw){
  const codes=Fair.tables(raw);
  if(!codes.length){
   mapError="Mesa não encontrada no esquema. Consulte a planta oficial.";
   drawMap();
   return false;
  }
  mapError="";
  mapTable=Fair.tableLabel(codes);
  $("map-code").value=mapTable;
  drawMap();
  const scroll=$("map-scroll"),first=Fair.pos[codes[0]];
  const scale=$("map-svg").clientWidth/2200;
  scroll.scrollLeft=Math.max(0,first[0]*scale-scroll.clientWidth/2);
  return true;
 }
 function describeStop(item){
  const c=text("article",undefined,"stop-card"+(item.type==="Obra"&&PocketUI.bought(item.id)?" purchased":""));add(c,text("div",item.type,"event-time"),text("h4",item.title));
  if(item.outsideGuide)add(c,text("p",outsideNotice,"event-place"));
  if(item.accessSteps?.length){
   if(item.who)add(c,text("p",item.who));
   showAccessSteps(c,item.accessSteps);
  }else if(item.date)add(c,text("p",dayLabel(item.date)+" · "+sessionTime(item),"event-place"));
  if(item.placeSummary)add(c,visitPlace(item));
  else if(!item.accessSteps?.length){
   if(item.place)add(c,text("p",item.place,"event-place"));
   if(item.table){const row=text("div",undefined,"visit-row");add(row,...(item.tables??[item.table]).map(tableBtn));add(c,row,item.tableProof?text("p",item.tableProof,"subtle"):null);}
  }
  if(item.who&&item.type!=="Artista"&&!item.accessSteps?.length)add(c,text("p",item.who,"subtle"));
  if(item.priceRefs?.length){
   for(const [label,url] of item.priceRefs){const row=text("p",label+" ","subtle");add(row,link("Fonte do preço",url));add(c,row);}
  }else if(item.price)add(c,text("p",item.price,"subtle"),item.priceSource?link("Fonte do preço",item.priceSource):null);
  if(item.access&&!item.accessSteps?.length)add(c,text("p",item.access,"subtle"));
  add(c,saveBtn(item),link("Fonte",item.source));
  if(item.type==="Obra")add(c,PocketUI.stopPurchase(item,stops));
  return c;
 }
 function groupStops(pinned=list()){
  const active=activeItems(pinned);
  const timed=active.filter(x=>x.date).sort(Fair.ordered);
  const groups=timed.length?[["Com dia marcado",timed]]:[];
  const byZone=new Map();
  for(const item of active.filter(item=>!item.date)){
   const zone=item.table?"Fileira "+item.table[0]:item.place||"Local não informado";
   if(!byZone.has(zone))byZone.set(zone,[]);
   byZone.get(zone).push(item);
  }
  for(const [zone,items] of [...byZone].sort(([a],[b])=>a.localeCompare(b,"pt-BR"))){
   items.sort((a,b)=>(a.table||"").localeCompare(b.table||"")||a.title.localeCompare(b.title,"pt-BR"));
   groups.push([zone,items]);
  }
  const outside=pinned.filter(item=>item.outsideGuide);
  if(outside.length)groups.push(["Referências salvas",outside]);
  return groups;
 }
 function stops(){
  const box=$("stops-items");box.replaceChildren();
  const pinned=list();
  $("export-stops").hidden=!pinned.length;
  add(box,PocketUI.total(),PocketUI.alerts(activeItems(pinned)));
  if(!pinned.length){add(box,text("p","Nenhuma parada salva ainda. Toque em Salvar numa obra, artista ou sessão para guardá-la aqui.","empty"),navLink("Buscar obras e artistas","#busca-feira"));return}
  for(const [zone,items] of groupStops(pinned)){
   const sec=text("section",undefined,"stop-group");add(sec,text("h4",zone,"stop-group-title"),...items.map(describeStop));add(box,sec)
  }
 }
 function exportStops(){
  const lines=["MINHAS PARADAS · ESTANTE CCXP26","Lista de consulta por data e fileira. Horários de São Paulo."];
  for(const [heading,items] of groupStops()){
   lines.push("","# "+heading);
   for(const item of items){
    const place=item.placeSummary||[item.place,item.table&&"Mesa "+(item.tables??[item.table]).join(" / "),item.tableProof].filter(Boolean).join(" · ");
    const details=item.accessSteps?.length
     ? [item.who,...item.accessSteps]
     : [item.date&&dayLabel(item.date)+" · "+sessionTime(item),place,item.who,item.access];
    const sources=new Set([...(item.priceRefs?.map(([,url])=>url)||[item.priceSource]),item.source,...(item.places??[]).flatMap(loc=>[loc.source,loc.mapSource])]);
    lines.push("",...[item.title,item.outsideGuide&&outsideNotice,...details,item.price,...sources].filter(Boolean));
   }
  }
  PocketUI.downloadText("paradas-ccxp26.txt",lines);
 }
 function route(initial=false){
  const raw=location.hash.slice(1);
  const schedule=/^(agenda|autografos)=(\d{4}-\d{2}-\d{2})$/.exec(raw);
  screen=schedule?schedule[1]:raw.startsWith("mapa=")?"mapa":raw;
  if(!raw&&smallLayout.matches)screen="hoje";
  const mode=screen==="busca-feira"||screen==="feira"||["hoje","autografos","agenda","mapa","rota","descobrir","paradas"].includes(screen)||/^(evento|obra|artista)=/.test(screen);
  $("feira").hidden=!mode;document.body.classList.toggle("fair-mode",mode);
  const showCatalog=!mode||screen==="busca-feira"||screen==="feira";
  document.querySelector(".catalog").hidden=!showCatalog;
  $("fair-agenda").hidden=!(["hoje","autografos","agenda"].includes(screen)||screen.startsWith("evento="));$("fair-map").hidden=!["mapa","rota"].includes(screen);$("fair-stops").hidden=screen!=="paradas";
  const navHome=["hoje","agenda"].includes(screen)?"hoje":screen==="rota"?"mapa":screen;
  document.querySelectorAll(".fair-nav a").forEach(a=>a.hash==="#"+navHome||a.hash==="#"+screen?a.setAttribute("aria-current","page"):a.removeAttribute("aria-current"));
  if(screen==="hoje")$("agenda-day").value="hoje";
  if(["agenda","autografos"].includes(screen))$("agenda-day").value=schedule?schedule[2]:"";
  if(!$("fair-agenda").hidden)agenda();
  PocketUI.setPage(screen,deck);redrawPromo();
  if(["mapa","rota"].includes(screen)){
   if(raw.startsWith("mapa=")){
    let code="";
    try{code=decodeURIComponent(raw.slice(5));}catch{}
    mapTable="";$("map-code").value=code;
    locate(code);
   }else{mapError="";drawMap();}
  }
  if(screen==="paradas"){stops();redrawOffline();}
  updateSaveButtons();
  if(mode&&!initial)$("feira").scrollIntoView({block:"start"});
 }
 const cacheHome=new URL("./",location.href).href;
 let offlineCopy;
 const promoKey="estante26-offline-aviso";
 let promoDismissed=false;
 try{promoDismissed=localStorage.getItem(promoKey)==="1";}catch{}
 function redrawPromo(){
  const supported="serviceWorker" in navigator&&"caches" in window;
  $("offline-promo").hidden=!supported||promoDismissed||Boolean(offlineCopy?.current)||!["hoje","busca-feira","feira"].includes(screen)||$("feira").hidden;
 }
 function redrawOffline(){
  $("offline-badge").hidden=!offlineCopy?.current;
  redrawPromo();
  if(!offlineCopy)return;
  if(!offlineCopy.current){
   $("offline-note").textContent="Há uma cópia anterior neste aparelho. Conecte-se para atualizar o guia offline.";
   return;
  }
  const formatted=new Intl.DateTimeFormat("pt-BR",{dateStyle:"short",timeStyle:"short",timeZone:"America/Sao_Paulo"}).format(offlineCopy.savedAt);
  $("offline-note").textContent="Guia disponível offline. Cópia de "+formatted+" (São Paulo). As fontes externas precisam de internet.";
 }
 async function inspectOffline(){
  const copy=await OfflineGuide.status(caches,cacheHome);
  if(!offlineCopy){offlineCopy=copy;redrawOffline();}
 }
 async function enableOffline(){
  const btn=$("offline-save"),promoBtn=$("offline-promo-save");btn.disabled=true;promoBtn.disabled=true;
  $("offline-note").textContent="Preparando cópia para uso offline…";$("offline-promo-text").textContent="Preparando cópia para uso offline…";
  try {
   const workerURL=new URL(OfflineGuide.workerPath,cacheHome).href;
   const registration=await navigator.serviceWorker.register(workerURL,{updateViaCache:"none"});
   const worker=[registration.installing,registration.waiting,registration.active].find(candidate=>candidate?.scriptURL===workerURL);
   if(!worker)throw Error("Sem worker");
   if(worker.state!=="activated"){
    await new Promise((resolve,reject)=>{
     const timeout=setTimeout(()=>reject(Error("Tempo esgotado")),12000);
     function changed(){
      if(!["activated","redundant"].includes(worker.state))return;
      clearTimeout(timeout);worker.removeEventListener("statechange",changed);
      worker.state==="activated"?resolve():reject(Error("Falha ao atualizar"));
     }
     worker.addEventListener("statechange",changed);changed();
    });
   }
   const savedAt=await new Promise((resolve,reject)=>{
    const channel=new MessageChannel();const timeout=setTimeout(()=>{channel.port1.close();reject(Error("Tempo esgotado"));},16000);
    channel.port1.onmessage=e=>{
     clearTimeout(timeout);channel.port1.close();
     if(e.data?.ok&&e.data.generation===OfflineGuide.generation&&Number.isFinite(e.data.savedAt))resolve(e.data.savedAt);else reject(Error("Falha ao preparar a versão atual"));
    };
    worker.postMessage({kind:"PREPARE"},[channel.port2]);
   });
   offlineCopy={current:true,savedAt};redrawOffline();
   if(typeof Uso!=="undefined")Uso.acao("offline-pronto");
  }catch{$("offline-note").textContent="O guia offline não foi atualizado. Com internet, tente novamente. Você também pode baixar a lista de paradas ou a rota em texto.";$("offline-promo-text").textContent="O guia offline não foi preparado. Com internet, tente novamente.";}
  finally{btn.disabled=false;promoBtn.disabled=false;}
 }
 function init(json,availability){
  deck=json??{};ready=Boolean(json);initialized=true;
  const complete=availability?.catalog==="current"&&availability?.fair==="current";
  if(!ready)note(availability?.catalog==="unavailable"
   ?"O catálogo, a agenda e os locais de venda não carregaram."
   :"Agenda e locais de venda não carregaram. O catálogo continua disponível.");
  if(!saved.refresh(complete,currentItem))badStorage();
  route(true);
 }
 function update(){
  updateSaveButtons();if(["mapa","rota"].includes(screen))drawMap();if(screen==="paradas")stops();PocketUI.setPage(screen,deck);
 }
 const b=$("offline-save");b.addEventListener("click",enableOffline);
 $("offline-promo-save").addEventListener("click",enableOffline);
 $("offline-promo-close").addEventListener("click",()=>{promoDismissed=true;try{localStorage.setItem(promoKey,"1");}catch{}redrawPromo();});
 $("export-stops").addEventListener("click",exportStops);
 $("agenda-day").addEventListener("change",()=>{
  const day=$("agenda-day").value;
  if(day==="hoje"){location.hash="hoje";return;}
  location.hash=(screen==="autografos"?"autografos":"agenda")+(day?"="+day:"");
 });
 $("map-form").addEventListener("submit",e=>{
  e.preventDefault();
  if(locate($("map-code").value))history.replaceState(null,"","#mapa="+encodeURIComponent(mapTable));
 });
 $("only-saved").addEventListener("change",drawMap);
 for(const [id,d] of [["zoom-in",.25],["zoom-out",-.25]])$(id).addEventListener("click",()=>{zoom=Math.min(2,Math.max(.5,zoom+d));if(mapTable)locate(mapTable);else drawMap();});
 window.addEventListener("hashchange",()=>route());
 window.addEventListener("storage",event=>{
  if((event.key===key||event.key===null)&&saved.sync())update();
 });
 smallLayout.addEventListener("change",()=>{if(!location.hash)route(true)});
 document.querySelector(".fair-nav").addEventListener("click",e=>{const a=e.target.closest("a");if(!a||a.hash!==location.hash)return;e.preventDefault();route();});
 route(true);
 if(screen==="busca-feira"&&tab==="launch")setTab("work");
 if("caches" in window)inspectOffline().catch(()=>{});
 function locateTable(code){locate(code);$("map-scroll").scrollIntoView({block:"nearest"});}
 return {init,update,brief,fairPerson,itemWork,visitPlace,readingFor,readingForArtist,locations,appointments,redrawMap:drawMap,locateTable,savedTables:()=>Pocket.destinations(savedTables())};
})();
