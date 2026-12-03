"use strict";
const FairUI=(()=>{
 const key="estante26-roteiro-v1", badStorage=()=>{ $("fair-notice").textContent="Este navegador não guarda paradas entre visitas."; };
 let initialized=false, deck={}, mapTable="", zoom=matchMedia("(pointer:coarse)").matches?1.5:1, screen="", ready=false, sheetOpen=false;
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
 const readStore=(k,fallback)=>{try{const v=JSON.parse(localStorage.getItem(k)||"null");return v&&typeof v==="object"&&!Array.isArray(v)?v:fallback;}catch{return fallback;}};
 const writeStore=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));return true;}catch{return false;}};
 // Visitas: mesas e paradas por onde a pessoa já passou. Ficam só neste navegador.
 const visitKey="estante26-visitas-v1";
 let visits=readStore(visitKey,{});
 const isTableCode=k=>/^[A-N]\d\d$/.test(k);
 const tableVisited=label=>Fair.tables(label).some(code=>Object.hasOwn(visits,code));
 const itemTables=item=>(item.tables??[item.table]).filter(Boolean);
 const stopVisited=item=>Object.hasOwn(visits,Editions.id(item.id))||itemTables(item).some(tableVisited);
 // A última mesa marcada hoje vira a partida da próxima rota.
 function lastVisitedTable(){
  const today=Fair.spDay();
  return Object.entries(visits).filter(([k,at])=>isTableCode(k)&&Number.isFinite(at)&&Fair.spDay(new Date(at))===today).sort((a,b)=>b[1]-a[1])[0]?.[0]??"";
 }
 PocketUI.useVisits({tableVisited,lastVisitedTable});
 function setVisits(next,message){
  visits=next;
  const stored=writeStore(visitKey,visits);
  $("save-status").textContent=message+(stored?"":" O navegador só manteve a marcação nesta visita.");
  if(typeof Uso!=="undefined")Uso.acao("marcar-visita");
  redrawVisits();
 }
 function toggleStopVisit(item){
  const next={...visits},id=Editions.id(item.id),tables=itemTables(item);
  if(stopVisited(item)){
   delete next[id];for(const code of tables.flatMap(Fair.tables))delete next[code];
   setVisits(next,"Visita desmarcada: "+item.title+".");
  }else{
   const now=Date.now(),places=Pocket.destinations(tables);
   next[id]=now;
   // Uma mesa só: a visita vale para a mesa. Obra em várias mesas: só a parada.
   if(places.length===1)for(const code of Fair.tables(places[0]))next[code]=now;
   setVisits(next,"Marcado como visitado: "+item.title+".");
  }
 }
 function toggleTableVisit(label){
  const next={...visits},codes=Fair.tables(label);
  if(!codes.length)return;
  if(tableVisited(label)){for(const code of codes)delete next[code];setVisits(next,"Visita desmarcada: Mesa "+label+".");}
  else{const now=Date.now();for(const code of codes)next[code]=now;setVisits(next,"Marcado como visitado: Mesa "+label+".");}
 }
 function visitBtn(item){
  const b=text("button",undefined,"visit-toggle");b.type="button";b.dataset.visitId=Editions.id(item.id);
  const done=stopVisited(item);
  b.textContent=done?"✓ Fui":"Fui";b.setAttribute("aria-pressed",String(done));
  b.setAttribute("aria-label",(done?"Desmarcar visita: ":"Marcar como visitado: ")+item.title);
  b.addEventListener("click",()=>toggleStopVisit(item));
  return b;
 }
 // Redesenha sem tirar o foco do botão tocado.
 function keepFocus(draw){
  const active=document.activeElement,keyOf=el=>el?.dataset?.visitId?"v:"+el.dataset.visitId:el?.dataset?.saveId?"s:"+el.dataset.saveId:el?.dataset?.visitTable?"t:"+el.dataset.visitTable:"";
  const wanted=keyOf(active);
  draw();
  if(!wanted||document.activeElement===active&&active.isConnected)return;
  [...document.querySelectorAll("[data-visit-id],[data-save-id],[data-visit-table]")].find(el=>keyOf(el)===wanted)?.focus({preventScroll:true});
 }
 function redrawVisits(){
  keepFocus(()=>{
   if(screen==="paradas")stops();
   if(["mapa","rota"].includes(screen))drawMap();
   refreshMyDay();
   PocketUI.setPage(screen,deck);
  });
 }
 // Mudanças na agenda: comparadas com a cópia de cada parada guardada neste aparelho. Nada é inferido.
 // Só campos objetivos (dia, horário, local, pulseira e mesa); reescrita de texto não vira aviso.
 const changeKey="estante26-mudancas-v1",checkedKey="estante26-agenda-conferida";
 function hourLabel(time){
  if(!time)return "sem horário";
  const [h,m]=time.split(":");return Number(h)+"h"+(m==="00"?"":m);
 }
 const eventFields=[["date","Dia",v=>v?dayLabel(v):"sem data"],["time","Horário",hourLabel],["end","Fim",v=>v?hourLabel(v):"sem horário de fim"],["place","Local",v=>v||"não informado"],["accessKind","Acesso",v=>v==="pulseira"?"com pulseira":v||"sem pulseira"]];
 function compareStop(before,now){
  if(before.outsideGuide)return [];
  if(!now)return [{field:"guide",label:"Programação",before:"no guia",after:"saiu do guia"}];
  const out=[];
  if(before.id.startsWith("evento:")){
   for(const [field,label,show] of eventFields){
    // Cópias anteriores à versão 2 não guardavam fim nem tipo de acesso quando vazios.
    if(!(field in before)&&!(before.v>=2&&["end","accessKind"].includes(field)))continue;
    const a=String(before[field]??""),b=String(now[field]??"");
    if(a!==b)out.push({field,label,before:show(a),after:show(b)});
   }
  }else if("table" in before){
   const a=itemTables(before).join(" / "),b=itemTables(now).join(" / ");
   if(a!==b)out.push({field:"table",label:"Mesa",before:a?"Mesa "+a:"sem mesa",after:b?"Mesa "+b:"sem mesa"});
  }
  return out;
 }
 function detectChanges(complete){
  const store=readStore(changeKey,{});
  const items=store.items&&typeof store.items==="object"?store.items:{},dismissed=store.dismissed&&typeof store.dismissed==="object"?store.dismissed:{};
  let found=0;
  for(const item of list()){
   if(!item.id.startsWith("evento:")&&!complete)continue;
   for(const change of compareStop(item,currentItem(item.id))){
    const sign=item.id+"|"+change.field+"|"+change.after;
    if(dismissed[sign])continue;
    const entry=items[item.id]??={id:item.id,title:item.title,source:item.source||"",changes:{}};
    const previous=entry.changes[change.field];
    const merged={label:change.label,before:previous?.before??change.before,after:change.after};
    if(merged.before===merged.after)delete entry.changes[change.field];
    else{if(!previous||previous.after!==merged.after)found++;entry.changes[change.field]=merged;}
    if(!Object.keys(entry.changes).length)delete items[item.id];
   }
  }
  if(!found)return;
  writeStore(changeKey,{at:Date.now(),asOf:deck.asOf||"",items,dismissed});
 }
 function storedChanges(){
  const store=readStore(changeKey,{});
  const entries=Object.values(store.items??{}).filter(e=>e&&typeof e==="object"&&e.changes&&Object.keys(e.changes).length);
  return {store,entries};
 }
 function changesBanner(){
  const {store,entries}=storedChanges();
  if(!entries.length)return null;
  const total=entries.reduce((n,e)=>n+Object.keys(e.changes).length,0);
  const box=text("section",undefined,"changes-banner");box.setAttribute("aria-labelledby","changes-title");
  const when=Number.isFinite(store.at)?"Agenda atualizada "+(Fair.spDay(new Date(store.at))===Fair.spDay()?"às ":"em "+dayShort(Fair.spDay(new Date(store.at)))+" às ")+clock(store.at)+" · ":"";
  const title=text("h4",when+total+(total===1?" mudança nas suas paradas":" mudanças nas suas paradas"));title.id="changes-title";
  add(box,title);
  for(const entry of entries){
   const card=text("div",undefined,"change-item");add(card,text("strong",entry.title));
   for(const change of Object.values(entry.changes)){
    const row=text("p",change.label+": ");
    add(row,text("del",change.before),text("span"," → "),text("ins",change.after));add(card,row);
   }
   if(entry.source)add(card,link("Conferir na fonte",entry.source));
   add(box,card);
  }
  add(box,text("p","Só mostramos o que mudou na programação publicada"+(store.asOf?" (guia de "+store.asOf+")":"")+".","subtle"));
  const ok=text("button","Entendi","changes-ok");ok.type="button";
  ok.addEventListener("click",()=>{
   const dismissed={...(store.dismissed??{})};
   for(const entry of entries)for(const [field,change] of Object.entries(entry.changes))dismissed[entry.id+"|"+field+"|"+change.after]=1;
   writeStore(changeKey,{dismissed});
   $("save-status").textContent="Aviso de mudanças dispensado.";
   if(screen==="paradas")stops();else agenda();
  });
  add(box,ok);
  return box;
 }
 const changedIds=()=>new Set(storedChanges().entries.map(e=>Editions.id(e.id)));
 function checkedStamp(){
  let at=NaN;try{at=Number(localStorage.getItem(checkedKey));}catch{}
  const box=$("agenda-checked");
  if(!Number.isFinite(at)||at<=0){box.hidden=true;return;}
  box.hidden=false;
  const day=Fair.spDay(new Date(at));
  box.textContent="Agenda conferida "+(day===Fair.spDay()?"às ":"em "+dayShort(day)+" às ")+clock(at);
 }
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
  else if(savedNow)offerInstall();
  $("save-status").textContent=message;
  updateSaveButtons();
  if(screen==="paradas")stops();
  if(["mapa","rota"].includes(screen))drawMap();
  refreshMyDay();
  firstUse();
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
  if(artistTables.length)rows.push("Mesa de artista · "+artistTables.join(" / ")+(artistTables.length===1?". Venda nessa mesa a confirmar.":". Venda nessas mesas a confirmar."));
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
 const itemEvent=e=>({id:Fair.eventId(e),type:e.kind,title:e.who,who:e.work,date:e.date,time:e.time,end:e.end,place:e.place,source:e.source,access:e.access,accessKind:e.accessKind,accessSteps:e.accessSteps,fromTime:e.fromTime,v:2});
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
 const capital=s=>s.charAt(0).toUpperCase()+s.slice(1);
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
 // Lembrete no calendário do aparelho: arquivo .ics gerado aqui mesmo, também sem internet.
 const upcomingSession=e=>{const start=Fair.startAt(e);return start!==null&&start>Date.now();};
 function downloadCalendar(events,name){
  const body=Fair.ics(events,{guide:new URL("./",location.href).href});
  const url=URL.createObjectURL(new Blob([body],{type:"text/calendar;charset=utf-8"}));
  const a=document.createElement("a");a.href=url;a.download=name;a.hidden=true;document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),10000);
  $("save-status").textContent=(events.length===1?"Lembrete criado: ":"Lembretes criados: "+events.length+" sessões. ")+(events.length===1?events[0].who+". ":"")+"Abra o arquivo baixado para pôr no calendário, com alarme 30 minutos antes.";
 }
 function remindBtn(e){
  if(!upcomingSession(e))return null;
  const b=text("button","Lembrar","remind");b.type="button";
  b.setAttribute("aria-label","Lembrar no calendário: "+e.who+", "+sessionTime(e));
  b.addEventListener("click",()=>{if(typeof Uso!=="undefined")Uso.acao("lembrar");downloadCalendar([e],"ccxp26-"+e.id+".ics");});
  return b;
 }
 const stopSession=item=>({id:item.id.slice(7),date:item.date,time:item.time,end:item.end,kind:item.type,who:item.title,work:item.who,place:item.place,access:item.access,accessSteps:item.accessSteps,source:item.source});
 function calendarStops(){
  const sessions=activeItems(list()).filter(item=>item.id.startsWith("evento:")&&item.date).map(stopSession).filter(upcomingSession).sort(Fair.ordered);
  if(!sessions.length)return;
  if(typeof Uso!=="undefined")Uso.acao("lembrar-todas");
  downloadCalendar(sessions,"ccxp26-minhas-sessoes.ics");
 }
 // "A seguir": a próxima sessão salva de hoje ou, sem nenhuma, a próxima do dia.
 function untilLabel(ms){
  const minutes=Math.max(1,Math.ceil(ms/60000));
  if(minutes<60)return "começa em "+minutes+" min";
  const h=Math.floor(minutes/60),m=minutes%60;
  return "começa em "+h+"h"+(m?String(m).padStart(2,"0"):"");
 }
 function nextUp(events){
  const now=Date.now(),coming=events.filter(e=>(Fair.startAt(e)??0)>now);
  const mine=coming.find(e=>isSaved(Fair.eventId(e)));
  return mine?{event:mine,mine:true}:coming[0]?{event:coming[0],mine:false}:null;
 }
 function nextCard(next){
  const e=next.event,start=Fair.startAt(e);
  const card=text("section",undefined,"next-up");card.dataset.start=String(start);card.dataset.event=e.id;
  card.setAttribute("aria-labelledby","next-up-title");
  const label=text("p",undefined,"next-label");
  add(label,text("span",next.mine?"A seguir nas suas paradas":"A seguir hoje"),text("span"," · "),text("span",untilLabel(start-Date.now()),"next-when"));
  const title=text("h4",e.who);title.id="next-up-title";
  add(card,label,title,e.work?text("p",e.work):null,text("p",sessionTime(e)+" · "+e.place,"event-place"));
  const row=text("div",undefined,"visit-row");
  add(row,navLink("Ver sessão","#evento="+encodeURIComponent(e.id)));
  if(/Artists’ Valley/.test(e.place))add(row,navLink("Mapa","#mapa"));
  else if(/planta geral/.test(e.place)&&deck.pavilion)add(row,link("Planta geral",deck.pavilion));
  add(row,remindBtn(e));
  add(card,row);
  return card;
 }

 // "Meu dia": o que a pessoa salvou para hoje, numa linha só, calculado no aparelho a cada redesenho.
 function myDay(todayEvents){
  const pinned=activeItems(list());
  const sessions=pinned.filter(item=>item.id.startsWith("evento:")&&item.date).map(item=>{
   const current=deck.events?.find(e=>Fair.eventId(e)===item.id);
   return current?{...stopSession(item),...current}:stopSession(item);
  });
  const places=pinned.filter(item=>!item.id.startsWith("evento:")).map(item=>({...item,visited:stopVisited(item)}));
  const plan=Pocket.dayPlan({now:Date.now(),day:Fair.spDay(),sessions,places,start:lastVisitedTable()||Pocket.entrance});
  const box=text("section",undefined,"my-day");box.setAttribute("aria-labelledby","my-day-title");
  const title=text("h4","Meu dia");title.id="my-day-title";add(box,title);
  if(plan.empty&&!plan.wristbands.length){
   add(box,text("p","Salve sessões e mesas e o guia monta a ordem do seu dia aqui, mesmo sem internet.","subtle"));
   const now=Date.now(),ideas=todayEvents.filter(e=>(Fair.startAt(e)??0)>now).sort((a,b)=>(b.kind==="Autógrafos")-(a.kind==="Autógrafos")||Fair.ordered(a,b)).slice(0,3);
   if(ideas.length){
    const list=text("ul",undefined,"my-day-ideas");
    for(const e of ideas){const li=text("li");add(li,text("span",sessionTime(e)+" · "+e.kind+" · "+e.who),saveBtn(itemEvent(e)));add(list,li);}
    add(box,text("p","Para começar:","my-day-label"),list);
   }
   add(box,navLink("Buscar artistas e obras","#busca-feira"));
   return box;
  }
  const steps=text("ol",undefined,"my-day-steps");
  const step=(when,...content)=>{const li=text("li");add(li,text("span",when,"my-day-when"));const body=text("div");add(body,...content);add(li,body);add(steps,li);return li;};
  const sessionLink=e=>navLink(e.who,"#evento="+encodeURIComponent(e.id));
  for(const e of plan.wristbands){
   const li=step(e.date===Fair.spDay()?"Antes":dayShort(e.date),text("strong","Pulseira: "),sessionLink(e),text("p",e.accessSteps?.[0]??e.access,"subtle"));
   li.className="my-day-alert";
  }
  for(const e of plan.live)step("Agora",text("strong","Acontecendo: "),sessionLink(e),text("p",e.place,"subtle"));
  const w=plan.window;
  if(w.stops.length){
   const until=w.until===null?"Agora":"Agora até "+clock(w.until);
   const tables=text("ul",undefined,"my-day-tables");
   for(const s of w.stops){const li=text("li");add(li,tableBtn(s.table),text("span"," "+s.items.map(i=>i.title).join(", ")));add(tables,li);}
   const li=step(until,text("strong",w.stops.length===1?"1 mesa":w.stops.length+" mesas"),text("span"," na ordem da rota"+(w.next?", antes de "+w.next.who:"")),tables,navLink("Ver no mapa","#rota"));
   if(w.next&&w.until-Date.now()<20*60000)add(li.lastChild,text("p","Pouco tempo até a sessão: talvez deixe as mesas para depois.","subtle"));
  }
  for(const {session:e,leaveAt} of plan.coming){
   step(clock(Fair.startAt(e)),sessionLink(e),text("p",e.place,"subtle"),text("p","Saia para lá até "+clock(leaveAt)+" (15 min de folga).","subtle"));
  }
  for(const e of plan.untimed)step("Sem hora",sessionLink(e),text("p","Horário não divulgado. "+e.place,"subtle"));
  if(plan.unplaced.length)step("Sem mesa",text("span",plan.unplaced.map(i=>i.title).join(", ")),text("p","Local fora das mesas do mapa; veja em Minhas paradas.","subtle"));
  if(!steps.children.length)add(box,text("p","Tudo o que você salvou para hoje já passou ou foi visitado.","subtle"));
  add(box,steps);
  if(plan.past.length)add(box,text("p",(plan.past.length===1?"1 sessão salva já terminou":plan.past.length+" sessões salvas já terminaram")+" hoje.","subtle"));
  add(box,navLink("Minhas paradas","#paradas"));
  if(typeof Uso!=="undefined")Uso.acao(plan.empty?"meu-dia-vazio":"meu-dia");
  return box;
 }
 // Redesenha só o bloco, sem tirar o foco de quem está tocando nele.
 function refreshMyDay(){
  const old=$("agenda-items").querySelector(".my-day");
  if(!old||screen!=="hoje")return;
  keepFocus(()=>{const today=Fair.spDay();old.replaceWith(myDay((deck.events??[]).filter(e=>e.date===today)));});
 }
 function agenda(){
  const box=$("agenda-items");box.replaceChildren();
  const target=screen.startsWith("evento=")?screen.slice(7):null;
  const today=Fair.spDay();
  const day=screen==="hoje"?today:$("agenda-day").value;
  $("agenda-day-filter").hidden=target!==null;
  $("agenda-title").textContent=target!==null?"Detalhe da sessão":screen==="hoje"?"Hoje na feira":screen==="autografos"?"Sessões de autógrafos":"Agenda de quadrinhos";
  if(!ready){add(box,text("p","A agenda ainda não está disponível.","empty"));return;}
  checkedStamp();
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
    add(box,text("p","A feira ainda não começou. As atividades do guia começam em "+Number(upcoming.slice(8))+"/"+upcoming.slice(5,7)+" ("+dayLabel(upcoming).split(",")[0]+").","empty"),navLink("Ver "+(count===1?"a atividade":"as "+count+" atividades")+" de "+dayLabel(upcoming),"#agenda="+upcoming));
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
  const live=screen==="hoje"&&day===today&&target===null;
  if(live){
   add(box,changesBanner());
   const next=nextUp(shown);
   if(next)add(box,nextCard(next));
   add(box,myDay(shown));
  }
  const eventCard=e=>{
   const card=text("article",undefined,"event-card");
   const stamp=(target!==null?capital(dayLabel(e.date))+" · ":"")+sessionTime(e)+" · "+e.kind;
   if(e.accessSteps?.length){
    add(card,text("p",stamp,"event-time"),text("h4",e.who),e.work?text("p",e.work):null);
    if(e.accessKind==="pulseira")add(card,text("span","Pulseira","badge access-badge"));
    showAccessSteps(card,e.accessSteps);
   }else{
    add(card,text("p",stamp,"event-time"),text("h4",e.who),e.work?text("p",e.work):null,text("p",e.place,"event-place"),text("p",e.access,"subtle"));
   }
   if(e.gateSource)add(card,link("Horários de entrada da CCXP",e.gateSource));
   const row=text("div",undefined,"visit-row event-actions");
   add(row,saveBtn(itemEvent(e)),remindBtn(e),PocketUI.shareButton("evento",e.id),link("Fonte da sessão",e.source));
   add(card,row);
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
  // Encerrada: passou o fim anunciado ou, sem fim, uma hora depois do início.
  const now=Date.now();
  const over=g=>live&&g.hour!==null&&g.events.every(e=>(Fair.endAt(e)??Infinity)<=now);
  const done=groups.filter(over);
  const started=g=>g.events.some(e=>(Fair.startAt(e)??Infinity)<=now);
  const section=g=>{
   const wrap=text("section",undefined,"hour-group");
   const label=g.hour===null?"Horário a confirmar":(day?"":dayShort(g.date)+" · ")+g.hour+"h";
   add(wrap,text("h4",label,"hour-head"));
   const list=text("div",undefined,"event-list");
   for(const e of g.events)add(list,eventCard(e));
   add(wrap,list);
   return wrap;
  };
  // O que vem a seguir abre a lista; o que já passou fica recolhido no fim.
  let marked=!live;
  for(const g of groups){
   if(done.includes(g))continue;
   if(!marked&&!started(g)){
    marked=true;
    const line=text("p",undefined,"now-line");line.setAttribute("role","separator");line.setAttribute("aria-label","Agora, "+clock(now));
    add(line,text("span","Agora · "+clock(now)));add(box,line);
   }
   add(box,section(g));
  }
  if(done.length){
   const details=text("details",undefined,"hour-done");
   add(details,text("summary","Já aconteceram hoje ("+done.reduce((n,g)=>n+g.events.length,0)+")"));
   for(const g of done)add(details,section(g));
   add(box,details);
  }
 }
 function navLink(label,href){const a=text("a",label);a.href=href;return a;}
 // O mapa também como lista: fileiras como títulos e mesas como itens, para teclado e leitor de tela.
 let mapList=false;
 const rowOrder="ABCDEFGHIJKLMN".split("");
 function drawMapList(){
  const box=$("map-list");box.replaceChildren();
  $("map-list-toggle").setAttribute("aria-pressed",String(mapList));
  $("map-list-toggle").textContent=mapList?"Ver como mapa":"Ver como lista";
  box.hidden=!mapList;document.querySelector("#fair-map .map-frame").hidden=mapList;
  if(!mapList)return;
  if(!ready){add(box,text("p",initialized?"As mesas não carregaram.":"Carregando as mesas…","subtle"));return;}
  const fav=new Set(savedTables().flatMap(Fair.tables)),selected=Fair.tables(mapTable);
  add(box,text("p","Mesas com artista no catálogo, fileira por fileira, na ordem do esquema. Mesas vazias no catálogo ficam de fora.","subtle"));
  for(const letter of rowOrder){
   const codes=Object.keys(Fair.pos).filter(k=>k[0]===letter&&peopleAt(k).length).sort();
   if(!codes.length)continue;
   const sec=text("section",undefined,"map-list-row");
   const h=text("h4","Fileira "+letter+" · "+codes.length+(codes.length===1?" mesa":" mesas"));h.id="map-list-"+letter;
   sec.setAttribute("aria-labelledby",h.id);
   const ul=text("ul");
   for(const code of codes){
    const li=text("li",undefined,"map-list-table"+(selected.includes(code)?" selected":""));
    const a=internalLink("Mesa "+code,"mapa="+code);
    if(selected.includes(code))a.setAttribute("aria-current","location");
    const tags=[fav.has(code)&&"nas suas paradas",Object.hasOwn(visits,code)&&"visitada"].filter(Boolean);
    add(li,a,text("span"," · "+peopleAt(code).map(p=>p.name).join(" · ")),tags.length?text("span"," · "+tags.join(" · "),"subtle"):null);
    add(ul,li);
   }
   add(sec,h,ul);add(box,sec);
  }
 }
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
  const names=[];
  for(const [k,[x,y]] of Object.entries(Fair.pos)){
   const decorated=selects.includes(k), favored=fav.has(k), dim=showFav&&!favored&&!decorated, been=Object.hasOwn(visits,k);
   const g=shape("a",{href:"#mapa="+k,"aria-label":"Mesa "+k+(been?", visitada":""),tabindex:decorated||favored?0:-1,class:"table-point"+(decorated?" selected":"")+(favored?" favorite":"")+(been?" visited":"")+(dim?" dim":"")});
   g.append(shape("rect",{x:x-9.5,y:y-15,width:19,height:30,class:"table-hit"}),shape("rect",{x:x-8.5,y:y-10,width:17,height:20,rx:1}),shape("text",{x,y:y+4},k.slice(1)),shape("title",{},"Mesa "+k));
   svg.append(g);
   if(showFav&&favored){const name=shortName(k);if(name)names.push(shape("text",{x:x-4,y:y-14,transform:"rotate(-55 "+(x-4)+" "+(y-14)+")",class:"map-fav-name","aria-hidden":"true"},name));}
  }
  svg.append(...names);
  PocketUI.routeOverlay(svg,shape,true);
  svg.style.width=(zoom*1750)+"px";
  if(mapList)drawMapList();
  const p=$("map-info");
  // Redesenhar depois de um Salvar não pode jogar a ficha para o topo nem tirar o foco do botão.
  const focused=p.contains(document.activeElement)?document.activeElement.dataset:undefined;
  const keep={scroll:p.scrollTop,open:[...p.querySelectorAll("details")].map(d=>d.open),save:focused?.saveId,visit:focused?.visitTable};
  p.replaceChildren();
  $("map-message").textContent=mapError||(showFav?(fav.size?fav.size+(fav.size===1?" mesa de parada em destaque.":" mesas de paradas em destaque."):"Nenhuma parada com mesa. Salve uma obra ou artista para destacar."):"");
  $("map-row").textContent=selects.length?"Fileira "+selects[0][0]:"";
  updateRowLabel();
  if(!selects.length){p.className="map-sheet idle";p.hidden=false;p.setAttribute("aria-label","Ficha da mesa");add(p,text("p","Toque numa mesa para ver quem está lá e quais obras estão no catálogo.","subtle"));return;}
  p.className="map-sheet";p.hidden=!sheetOpen&&smallLayout.matches;p.setAttribute("aria-label","Ficha da mesa "+mapTable);
  const candidates=(data?.people??[]).filter(a=>Fair.tables(a.table).some(t=>selects.includes(t)));
  // Cabeçalho da folha: a mesa e quem está nela ficam visíveis mesmo com a folha baixa.
  const head=text("div",undefined,"sheet-head");
  const grip=text("span",undefined,"sheet-grip");grip.setAttribute("aria-hidden","true");
  const title=text("h4","Mesa "+mapTable);title.id="map-sheet-title";
  const who=text("p",candidates.length?candidates.map(a=>a.name).join(" · "):"Nenhum artista desta mesa no catálogo.","sheet-who");
  const close=text("button","Fechar","sheet-close");close.type="button";close.setAttribute("aria-label","Fechar a ficha da mesa "+mapTable);
  close.addEventListener("click",()=>closeSheet());
  add(head,grip,title,close,who);
  const actions=text("div",undefined,"sheet-actions");
  const addRoute=PocketUI.routeAddBtn(mapTable);addRoute.addEventListener("click",()=>{if(smallLayout.matches)closeSheet(false);});
  const been=tableVisited(mapTable);
  const visit=text("button",been?"✓ Fui nesta mesa":"Fui nesta mesa","visit-toggle");visit.type="button";visit.dataset.visitTable=mapTable;
  visit.setAttribute("aria-pressed",String(been));
  const label=mapTable;visit.addEventListener("click",()=>toggleTableVisit(label));
  const here=text("button","Estou aqui","route-here");here.type="button";
  here.setAttribute("aria-label","Estou na mesa "+mapTable+": usar como partida da rota");
  const startCode=selects[0];here.addEventListener("click",()=>{PocketUI.setStart(startCode);$("save-status").textContent="Mesa "+startCode+" é a partida da rota e o centro da lista Nesta fileira.";if(typeof Uso!=="undefined")Uso.acao("estou-aqui");});
  add(actions,visit,addRoute,here,PocketUI.shareButton("mapa",mapTable));
  add(p,head,actions);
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
     // Até três obras à vista; o resto fica recolhido para a folha não cobrir o mapa.
     const workRow=w=>{const li=text("li",w.title);add(li,text("span"," · "),catalogLink(w.title),saveBtn(itemWork(w)));return li;};
     add(card,text("p",a.works.length===1?"1 obra no catálogo · venda não confirmada":a.works.length+" obras no catálogo · venda não confirmada","subtle"));
     const ul=text("ul");add(ul,...a.works.slice(0,3).map(workRow));add(card,ul);
     if(a.works.length>3){
      const d=text("details"),rest=text("ul");add(d,text("summary","Mais "+(a.works.length-3)+(a.works.length-3===1?" obra":" obras")));
      add(rest,...a.works.slice(3).map(workRow));add(d,rest);add(card,d);
     }
    }
    add(p,card);
   }
  }
  add(p,rowNeighbors(selects));
  p.querySelectorAll("details").forEach((d,i)=>{if(keep.open[i])d.open=true;});
  p.scrollTop=keep.scroll;
  if(keep.save)[...p.querySelectorAll("[data-save-id]")].find(b=>b.dataset.saveId===keep.save)?.focus({preventScroll:true});
  if(keep.visit)p.querySelector("[data-visit-table]")?.focus({preventScroll:true});
 }
 // Nesta fileira: as mesas vizinhas na ordem do esquema, com quem está lá e uma obra.
 const peopleAt=code=>(data?.people??[]).filter(a=>Fair.tables(a.table).includes(code));
 function neighbors(codes,reach=3){
  if(!codes.length)return [];
  const letter=codes[0][0],first=Number(codes[0].slice(1)),last=Number(codes.at(-1).slice(1));
  return Object.keys(Fair.pos).filter(k=>k[0]===letter&&!codes.includes(k)&&Number(k.slice(1))>=first-reach&&Number(k.slice(1))<=last+reach).sort();
 }
 function rowNeighbors(codes){
  const near=neighbors(codes);
  if(!near.length)return null;
  const box=text("section",undefined,"row-neighbors");box.setAttribute("aria-label","Nesta fileira");
  add(box,text("p","Nesta fileira · "+near[0]+" a "+near.at(-1),"map-label"));
  const ol=text("ol",undefined,"neighbor-list");
  for(const code of near){
   const li=text("li"),who=peopleAt(code);
   if(Object.hasOwn(visits,code))li.className="visited";
   add(li,internalLink("Mesa "+code,"mapa="+code));
   if(who.length){
    add(li,text("span"," · "+who.map(a=>a.name).join(" · ")));
    const work=who.flatMap(a=>a.works)[0];
    if(work)add(li,text("span"," · "+work.title,"subtle"));
   }else add(li,text("span"," · sem artista no catálogo","subtle"));
   add(ol,li);
  }
  add(box,ol);
  return box;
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
  sheetOpen=true;
  drawMap();
  setScreenLabel();
  frameTable(codes[0]);
  // Leitor de tela: anuncia a mesa encontrada e quem está nela.
  const who=[...new Set(codes.flatMap(peopleAt).map(a=>a.name))];
  $("map-live").textContent="Mesa "+mapTable+" localizada"+(who.length?": "+who.join(", ")+".":", sem artista no catálogo.");
  if(mapList)drawMapList();
  if(smallLayout.matches)$("map-info").focus({preventScroll:true});
  return true;
 }
 // Leva a mesa ao centro da área visível do mapa (acima da folha) e, quando cabe, mostra a letra da fileira.
 function frameTable(code){
  const scroll=$("map-scroll"),[x,y]=Fair.pos[code];
  const scale=$("map-svg").clientWidth/2200;
  if(!scale)return;
  const letter=sectorX(code[0]);
  let left=x*scale-scroll.clientWidth/2;
  if(letter!==undefined&&(x-letter)*scale<scroll.clientWidth-48)left=Math.min(left,letter*scale-12);
  scroll.scrollLeft=Math.max(0,left);
  const box=scroll.getBoundingClientRect(),sheet=$("map-info");
  const covered=smallLayout.matches&&!sheet.hidden&&getComputedStyle(sheet).position==="fixed"?sheet.getBoundingClientRect().top:Infinity;
  const visible=Math.max(80,Math.min(box.bottom,covered,innerHeight)-box.top)||scroll.clientHeight;
  scroll.scrollTop=Math.max(0,y*scale-Math.min(visible,scroll.clientHeight)/2);
  updateRowLabel();
 }
 const sectors={A:39,B:39,C:447,D:551,E:551,F:965,G:965,H:1120,I:1126,J:1246,K:1246,L:1651,M:1751,N:1751};
 const sectorX=row=>sectors[row];
 // A letra da fileira escolhida fica num rótulo fixo quando a letra do esquema sai da área visível.
 function updateRowLabel(){
  const label=$("map-row"),row=Fair.tables(mapTable)[0]?.[0];
  const scroll=$("map-scroll"),scale=$("map-svg").clientWidth/2200;
  const x=row&&sectorX(row);
  label.hidden=!row||!scale||(x*scale>=scroll.scrollLeft&&(x+18)*scale<=scroll.scrollLeft+scroll.clientWidth);
  if(label.hidden)return;
  // Na altura da mesa escolhida, para não parecer o nome de outra fileira.
  const y=Fair.pos[Fair.tables(mapTable)[0]][1]*scale-scroll.scrollTop;
  label.style.top=Math.max(4,Math.min(scroll.clientHeight-32,y-38))+"px";
 }
 function shortName(code){
  const person=(data?.people??[]).find(a=>Fair.tables(a.table).includes(code));
  if(!person)return "";
  const first=person.name.split(/\s+/)[0];
  return first.length>11?first.slice(0,10)+"…":first;
 }
 function closeSheet(returnFocus=true){
  sheetOpen=false;
  const sheet=$("map-info");sheet.hidden=true;
  if(!returnFocus)return;
  const code=Fair.tables(mapTable)[0];
  const point=code&&$("map-svg").querySelector('a[href="#mapa='+code+'"]');
  if(point)point.focus({preventScroll:true});
 }
 function openSheet(){
  if(!mapTable)return;
  sheetOpen=true;$("map-info").hidden=false;$("map-info").focus({preventScroll:true});
 }
 function describeStop(item,changed=new Set()){
  const been=!item.outsideGuide&&stopVisited(item);
  const c=text("article",undefined,"stop-card"+(item.type==="Obra"&&PocketUI.bought(item.id)?" purchased":"")+(been?" visited":""));
  const kind=text("div",item.type,"event-time");
  if(changed.has(Editions.id(item.id)))add(kind,text("span"," · "),text("span","Mudou","badge change-badge"));
  add(c,kind,text("h4",item.title));
  if(item.outsideGuide)add(c,text("p",outsideNotice,"event-place"));
  if(item.accessSteps?.length){
   if(item.who)add(c,text("p",item.who));
   showAccessSteps(c,item.accessSteps);
  }else if(item.date)add(c,text("p",capital(dayLabel(item.date))+" · "+sessionTime(item),"event-place"));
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
  const actions=text("div",undefined,"visit-row stop-row");
  add(actions,item.outsideGuide?null:visitBtn(item),saveBtn(item),item.id.startsWith("evento:")&&!item.outsideGuide?remindBtn(stopSession(item)):null,link("Fonte",item.source));
  add(c,actions);
  if(item.type==="Obra")add(c,PocketUI.stopPurchase(item,stops));
  return c;
 }
 function groupStops(pinned=list()){
  const all=activeItems(pinned),visited=all.filter(stopVisited),active=all.filter(item=>!visited.includes(item));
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
  if(visited.length)groups.push(["Já visitadas",visited.sort((a,b)=>a.title.localeCompare(b.title,"pt-BR"))]);
  const outside=pinned.filter(item=>item.outsideGuide);
  if(outside.length)groups.push(["Fora do guia atual",outside]);
  return groups;
 }
 function stops(){
  const box=$("stops-items");box.replaceChildren();$("stops-suggestions").replaceChildren();
  const pinned=list(),active=activeItems(pinned);
  $("export-stops").hidden=!pinned.length;
  $("share-stops").hidden=!active.length;
  $("calendar-stops").hidden=!active.some(item=>item.id.startsWith("evento:")&&upcomingSession(stopSession(item)));
  add(box,changesBanner(),visitProgress(),PocketUI.total(),PocketUI.alerts(active));
  const changed=changedIds();
  if(!pinned.length){add(box,text("p","Nenhuma parada salva ainda. Toque em Salvar numa obra, artista ou sessão para guardá-la aqui.","empty"),navLink("Buscar obras e artistas","#busca-feira"));return}
  add(box,summaryCard(active));
  for(const [zone,items] of groupStops(pinned)){
   const sec=text("section",undefined,"stop-group");add(sec,text("h4",zone,"stop-group-title"),...items.map(item=>describeStop(item,changed)));add(box,sec)
  }
  $("stops-suggestions").replaceChildren(...[suggestionBox(active)].filter(Boolean));
 }
 // Sugestões a partir das paradas: coautoria, editora e gênero do catálogo, mais perto das mesas salvas primeiro.
 // Calculadas aqui; não dizem nada sobre venda ou lançamento.
 const weakPublisher=s=>!s||/independente|catarse|apoia\.se|autoral/i.test(s);
 function suggestions(items,max=5){
  if(!data?.people)return [];
  const seeds=new Map();
  const seedOf=(person,via)=>{if(person&&!seeds.has(person.name))seeds.set(person.name,{person,via});};
  for(const item of items){
   if(item.id.startsWith("artista:"))seedOf(data.people.find(p=>Fair.personId(p)===Editions.id(item.id)),item.title);
   else if(item.id.startsWith("obra:")){
    const id=Editions.id(item.id);
    for(const p of data.people)if(p.works.some(w=>Editions.id(Fair.workId(w))===id))seedOf(p,item.title);
   }
  }
  if(!seeds.size)return [];
  const savedIds=new Set(list().map(item=>Editions.id(item.id)));
  const workIds=p=>new Set(p.works.map(w=>Editions.id(Fair.workId(w))));
  const seedTables=Pocket.destinations(savedTables()).map(label=>Fair.tables(label)[0]);
  const distance=p=>{const code=Fair.tables(p.table)[0];if(!code||!seedTables.length)return Infinity;return Math.min(...seedTables.map(t=>Pocket.leg(t,code).length));};
  const out=[];
  for(const p of data.people){
   if(!p.table||seeds.has(p.name)||savedIds.has(Fair.personId(p)))continue;
   let best=null;
   const consider=(score,reason)=>{if(!best||score>best.score)best={score,reason};};
   const mine=workIds(p);
   for(const {person:seed} of seeds.values()){
    const shared=seed.works.find(w=>mine.has(Editions.id(Fair.workId(w))));
    if(shared){consider(5,"Coautoria com "+seed.name+" em "+shared.title);continue;}
    const publisher=p.works.map(w=>w.publisher).find(pub=>!weakPublisher(pub)&&seed.works.some(w=>w.publisher===pub));
    if(publisher)consider(3,"Mesma editora de "+seed.name+": "+publisher);
    const genres=new Set(seed.works.flatMap(genresOf));
    const genre=p.works.flatMap(genresOf).find(g=>genres.has(g));
    if(genre)consider(1+p.works.flatMap(genresOf).filter(g=>genres.has(g)).length/10,"Mesmo gênero de "+seed.name+": "+genre);
   }
   if(best)out.push({person:p,...best,distance:distance(p)});
  }
  return out.sort((a,b)=>b.score-a.score||a.distance-b.distance||a.person.name.localeCompare(b.person.name,"pt-BR")).slice(0,max);
 }
 function suggestionBox(items){
  const found=suggestions(items);
  if(!found.length)return null;
  const box=text("section",undefined,"suggestions");box.setAttribute("aria-labelledby","suggestions-title");
  const h=text("h4","Você também pode gostar");h.id="suggestions-title";
  add(box,h,text("p","A partir das suas paradas, pelo catálogo: coautoria, editora ou gênero. Venda na feira não confirmada.","subtle"));
  for(const {person,reason} of found){
   const card=text("article",undefined,"suggestion");
   add(card,text("div","Artista","event-time"),text("h4",person.name),text("p",reason,"suggestion-reason"));
   const work=person.works[0];if(work)add(card,text("p",work.title,"subtle"));
   const row=text("div",undefined,"visit-row");add(row,tableBtn(person.table),saveBtn(itemPerson(person)));add(card,row);
   add(box,card);
  }
  return box;
 }
 // Minha CCXP26: um resumo para guardar ou mostrar, a partir do último dia. A imagem nasce no aparelho.
 const summaryFrom="2026-12-06";
 function summaryStats(items){
  const sessions=items.filter(item=>item.id.startsWith("evento:"));
  const spend=PocketUI.spending();
  return {tables:Object.keys(visits).filter(isTableCode).length,sessions:sessions.filter(stopVisited).length||sessions.length,sessionsVisited:sessions.some(stopVisited),bought:spend.count,spend};
 }
 const sessionLabel=stats=>stats.sessions+(stats.sessions===1?" sessão":" sessões")+(stats.sessionsVisited?" com Fui":stats.sessions===1?" salva":" salvas");
 function summaryCard(items){
  if(Fair.spDay()<summaryFrom)return null;
  const stats=summaryStats(items);
  if(!stats.tables&&!stats.sessions&&!stats.bought)return null;
  const box=text("section",undefined,"summary-card");box.setAttribute("aria-labelledby","summary-title");
  const h=text("h4","Minha CCXP26");h.id="summary-title";
  const ul=text("ul",undefined,"summary-stats");
  add(ul,text("li",stats.tables+(stats.tables===1?" mesa visitada":" mesas visitadas")),
   text("li",sessionLabel(stats)),
   text("li",stats.bought+(stats.bought===1?" obra comprada":" obras compradas")));
  const spendLabel=text("label",undefined,"check");const spend=text("input");spend.type="checkbox";spend.id="summary-spend";
  add(spendLabel,spend,text("span"," Mostrar o total gasto ("+stats.spend.label+")"));
  const make=text("button","Gerar imagem para compartilhar","summary-make");make.type="button";
  const out=text("div",undefined,"summary-out");out.setAttribute("role","status");
  make.addEventListener("click",()=>summaryImage(stats,spend.checked,out));
  add(box,h,ul,stats.bought?spendLabel:null,make,out);
  return box;
 }
 function summaryImage(stats,withSpend,out){
  const canvas=document.createElement("canvas");canvas.width=1080;canvas.height=1920;
  const g=canvas.getContext?.("2d");
  out.replaceChildren();
  if(!g){add(out,text("p","Este navegador não gera a imagem. A lista acima continua valendo.","subtle"));return;}
  const ink="#211830",paper="#fff7df",lime="#ffe569",pink="#f9cfef",sky="#7dc9ef",face='"Arial Black","Helvetica Neue",Arial,sans-serif';
  g.fillStyle=paper;g.fillRect(0,0,1080,1920);
  g.fillStyle="rgba(33,24,48,.14)";for(let y=0;y<1920;y+=18)for(let x=(y/18%2)*9;x<1080;x+=18){g.beginPath();g.arc(x,y,2.2,0,7);g.fill();}
  const panel=(x,y,w,h,fill)=>{g.fillStyle=ink;g.fillRect(x+14,y+14,w,h);g.fillStyle=fill;g.fillRect(x,y,w,h);g.lineWidth=8;g.strokeStyle=ink;g.strokeRect(x,y,w,h);};
  panel(70,90,940,330,lime);
  g.fillStyle=ink;g.font="italic 900 112px "+face;g.fillText("MINHA",110,230);g.fillText("CCXP26",110,360);
  const rows=[[stats.tables,stats.tables===1?"mesa visitada":"mesas visitadas",pink],[stats.sessions,sessionLabel(stats).replace(/^\d+ /,""),sky],[stats.bought,stats.bought===1?"obra comprada":"obras compradas",lime]].filter(([n])=>n>0);
  if(withSpend&&stats.bought)rows.push([stats.spend.label,"gastos na feira",pink]);
  rows.forEach(([value,label,fill],i)=>{
   const y=500+i*290;panel(70,y,940,240,fill);
   g.fillStyle=ink;g.font="900 "+(typeof value==="number"?120:96)+"px "+face;g.fillText(String(value),110,y+140);
   g.font="700 52px Arial,sans-serif";g.fillText(label,110,y+210);
  });
  g.fillStyle=ink;g.fillRect(0,1760,1080,160);g.fillStyle=lime;g.font="900 46px "+face;g.fillText("estante26.vercel.app",70,1850);
  g.font="600 30px Arial,sans-serif";g.fillStyle=paper;g.fillText("Guia de quadrinhos da CCXP26 · feito no meu aparelho",70,1895);
  if(typeof Uso!=="undefined")Uso.acao("resumo-imagem");
  canvas.toBlob(blob=>{
   if(!blob){add(out,text("p","Não deu para gerar a imagem neste navegador.","subtle"));return;}
   const url=URL.createObjectURL(blob),file=new File([blob],"minha-ccxp26.png",{type:"image/png"});
   const img=text("img");img.src=url;img.alt="Minha CCXP26: "+stats.tables+" mesas visitadas, "+stats.sessions+" sessões, "+stats.bought+" obras compradas"+(withSpend&&stats.bought?", "+stats.spend.label+" gastos":"")+".";img.className="summary-preview";
   const row=text("div",undefined,"visit-row");
   if(navigator.canShare?.({files:[file]})){
    const share=text("button","Compartilhar imagem");share.type="button";
    share.addEventListener("click",()=>navigator.share({files:[file],title:"Minha CCXP26"}).catch(()=>{}));add(row,share);
   }
   const a=text("a","Salvar imagem");a.href=url;a.download="minha-ccxp26.png";a.className="table-link";add(row,a);
   add(out,img,row);
  },"image/png");
 }
 // Primeiro uso: três caminhos, até a primeira parada salva.
 const firstKey="estante26-primeiro-uso";
 function firstUse(){
  let dismissed=false;try{dismissed=localStorage.getItem(firstKey)==="1";}catch{}
  $("first-use").hidden=dismissed||screen!=="hoje"||list().length>0||$("feira").hidden;
 }
 function visitProgress(){
  const goal=Pocket.destinations(savedTables());
  if(!goal.length)return null;
  const done=goal.filter(tableVisited).length;
  const box=text("div",undefined,"visit-progress");
  const label=text("p",done+" de "+goal.length+(goal.length===1?" mesa visitada":" mesas visitadas"));label.id="visit-progress-label";
  const bar=text("progress");bar.max=goal.length;bar.value=done;bar.setAttribute("aria-labelledby","visit-progress-label");
  add(box,label,bar);
  return box;
 }
 // Lista compartilhada por link: tudo no fragmento (#lista=…), sem servidor e sem login.
 function stopsLink(){
  const url=new URL(location.href);url.search="";url.hash="lista="+Pocket.packList(activeItems(list()).map(item=>Editions.id(item.id)));
  return url.href;
 }
 async function shareStops(){
  const href=stopsLink(),status=$("share-stops-status"),field=$("share-stops-field");
  field.hidden=true;
  if(typeof Uso!=="undefined")Uso.acao("compartilhar-lista");
  if(navigator.share){
   try{await navigator.share({title:"Minhas paradas na CCXP26",text:"Minhas paradas na CCXP26, pela Estante 26:",url:href});status.textContent="Lista enviada. Quem abrir vê suas paradas e escolhe se junta à própria lista.";return;}
   catch(error){if(error?.name==="AbortError")return;}
  }
  try{await navigator.clipboard.writeText(href);status.textContent="Link copiado. Quem abrir vê suas paradas e escolhe se junta à própria lista.";}
  catch{
   status.textContent="Copie o endereço abaixo e mande para quem vai com você.";
   field.hidden=false;const input=field.querySelector("input");input.value=href;input.focus();input.select();
  }
 }
 let lastMerge=null;
 function sharedList(){
  const box=$("list-items"),actions=$("list-actions");box.replaceChildren();actions.replaceChildren();
  const ids=Pocket.unpackList(location.hash.slice(7));
  if(!ids.length){add(box,text("p","Este link não traz paradas que o guia reconheça.","empty"),navLink("Ver minhas paradas","#paradas"));return;}
  if(!ready){add(box,text("p",initialized?"A agenda e o catálogo não carregaram. Recarregue com internet para ver esta lista.":"Carregando a lista…","subtle"));return;}
  const items=[...new Map(ids.map(currentItem).filter(Boolean).map(item=>[Editions.id(item.id),item])).values()];
  const missing=ids.length-items.length,fresh=items.filter(item=>!isSaved(item.id));
  if(fresh.length){
   const join=text("button","Juntar à minha lista ("+fresh.length+(fresh.length===1?" nova)":" novas)"),"list-join");join.type="button";
   join.addEventListener("click",()=>mergeList(fresh));add(actions,join);
  }else if(items.length)add(actions,text("p","Todas estas paradas já estão na sua lista.","subtle"));
  if(lastMerge?.length){
   const undo=text("button","Desfazer","list-undo");undo.type="button";
   undo.addEventListener("click",()=>{
    let ok=true;for(const item of lastMerge)if(isSaved(item.id))ok=saved.set(item,false)&&ok;
    const n=lastMerge.length;lastMerge=null;
    $("list-status").textContent=(n===1?"A parada juntada foi retirada":"As "+n+" paradas juntadas foram retiradas")+" da sua lista."+(ok?"":" A alteração só vale nesta visita.");
    updateSaveButtons();sharedList();
   });
   add(actions,undo);
  }
  add(actions,navLink("Ver minhas paradas","#paradas"));
  if(!items.length){add(box,text("p","Nenhuma destas paradas está no guia atual.","empty"));return;}
  add(box,text("p",items.length+(items.length===1?" parada":" paradas")+" nesta lista"+(missing?". "+missing+(missing===1?" item não está":" itens não estão")+" no guia atual.":"."),"subtle"));
  for(const item of items){
   const c=text("article",undefined,"stop-card shared-stop");
   add(c,text("div",item.type,"event-time"),text("h4",item.title));
   if(item.date)add(c,text("p",capital(dayLabel(item.date))+" · "+sessionTime(item)+(item.place?" · "+item.place:""),"event-place"));
   else if(item.placeSummary)add(c,text("p",item.placeSummary,"event-place"));
   else if(item.place)add(c,text("p",item.place,"event-place"));
   if(item.who&&item.type!=="Artista")add(c,text("p",item.who,"subtle"));
   const row=text("div",undefined,"visit-row");
   add(row,...itemTables(item).map(tableBtn),saveBtn(item));add(c,row);
   add(box,c);
  }
 }
 function mergeList(items){
  const added=[];let ok=true;
  for(const item of items){if(isSaved(item.id))continue;ok=saved.set(item,true)&&ok;added.push(item);}
  lastMerge=added;
  if(typeof Uso!=="undefined")Uso.acao("juntar-lista");
  if(!ok)badStorage();
  $("list-status").textContent=(added.length===1?"1 parada juntada":added.length+" paradas juntadas")+" à sua lista. Nada da sua lista foi apagado."+(ok?"":" A alteração só vale nesta visita.");
  updateSaveButtons();sharedList();
  $("list-actions").querySelector(".list-undo")?.focus();
 }
 function exportStops(){
  const lines=["MINHAS PARADAS · ESTANTE CCXP26","Lista de consulta por data e fileira. Horários de São Paulo."];
  for(const [heading,items] of groupStops()){
   lines.push("","# "+heading);
   for(const item of items){
    const place=item.placeSummary||[item.place,item.table&&"Mesa "+(item.tables??[item.table]).join(" / "),item.tableProof].filter(Boolean).join(" · ");
    const details=item.accessSteps?.length
     ? [item.who,...item.accessSteps]
     : [item.date&&capital(dayLabel(item.date))+" · "+sessionTime(item),place,item.who,item.access];
    const sources=new Set([...(item.priceRefs?.map(([,url])=>url)||[item.priceSource]),item.source,...(item.places??[]).flatMap(loc=>[loc.source,loc.mapSource])]);
    lines.push("",...[item.title,item.outsideGuide&&outsideNotice,...details,item.price,...sources].filter(Boolean));
   }
  }
  PocketUI.downloadText("paradas-ccxp26.txt",lines);
 }
 function route(initial=false){
  const raw=location.hash.slice(1);
  const schedule=/^(agenda|autografos)=(\d{4}-\d{2}-\d{2})$/.exec(raw);
  screen=schedule?schedule[1]:raw.startsWith("mapa=")?"mapa":raw.startsWith("lista=")?"lista":raw;
  if(!raw&&smallLayout.matches)screen="hoje";
  const mode=screen==="busca-feira"||screen==="feira"||["hoje","autografos","agenda","mapa","rota","descobrir","paradas","lista"].includes(screen)||/^(evento|obra|artista)=/.test(screen);
  $("feira").hidden=!mode;document.body.classList.toggle("fair-mode",mode);
  const showCatalog=!mode||screen==="busca-feira"||screen==="feira";
  document.querySelector(".catalog").hidden=!showCatalog;
  $("fair-agenda").hidden=!(["hoje","autografos","agenda"].includes(screen)||screen.startsWith("evento="));$("fair-map").hidden=!["mapa","rota"].includes(screen);$("fair-stops").hidden=screen!=="paradas";$("fair-list").hidden=screen!=="lista";
  if(screen!=="lista"){lastMerge=null;$("list-status").textContent="";}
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
   }else{mapError="";sheetOpen=false;drawMap();}
  }
  if(screen==="paradas"){stops();redrawOffline();}
  if(screen==="lista")sharedList();
  firstUse();
  setScreenLabel();
  updateSaveButtons();
  if(mode&&!initial)$("feira").scrollIntoView({block:"start"});
 }
 const cacheHome=new URL("./",location.href).href;
 const offlineSupported="serviceWorker" in navigator&&"caches" in window;
 // Com rede, a cópia offline se prepara sozinha. Em economia de dados, ou se a tentativa falhar, o guia pergunta antes.
 const saveData=()=>navigator.connection?.saveData===true;
 const staleAfter=6*60*60*1000;
 let offlineCopy, preparing=null, preparingAuto=false, autoFailed=false, autoScheduled=false, offlineError="";
 const promoKey="estante26-offline-aviso";
 let promoDismissed=false;
 try{promoDismissed=localStorage.getItem(promoKey)==="1";}catch{}
 const clock=savedAt=>new Intl.DateTimeFormat("pt-BR",{hour:"2-digit",minute:"2-digit",timeZone:"America/Sao_Paulo"}).format(savedAt).replace(":","h");
 function redrawPromo(){
  const ask=saveData()||autoFailed;
  $("offline-promo").hidden=!offlineSupported||promoDismissed||!ask||(Boolean(preparing)&&preparingAuto)||Boolean(offlineCopy?.current)||!["hoje","busca-feira","feira"].includes(screen)||$("feira").hidden;
  if(preparing)$("offline-promo-text").textContent="Preparando cópia para uso offline…";
  else if(offlineError&&!preparingAuto)$("offline-promo-text").textContent="O guia offline não foi preparado. Com internet, tente novamente.";
  else $("offline-promo-text").textContent=autoFailed
   ?"O guia ainda não foi guardado para uso sem internet. Com uma conexão boa, tente de novo."
   :"No pavilhão a internet costuma falhar. Seu aparelho está economizando dados: quer guardar o guia para consultar a busca, a agenda e o mapa sem rede?";
 }
 function redrawOffline(){
  const badge=$("offline-badge"),ready=Boolean(offlineCopy?.current);
  badge.hidden=!ready;
  if(ready){
   // Depois de um dia, a hora sozinha é ambígua: a data entra no selo.
   const savedDay=Fair.spDay(new Date(offlineCopy.savedAt)),when=(savedDay===Fair.spDay()?"":savedDay.slice(8)+"/"+savedDay.slice(5,7)+" ")+clock(offlineCopy.savedAt);
   const label="Pronto para usar sem internet · cópia de "+when;
   badge.replaceChildren(text("span","Offline"),text("span"," pronto","badge-ready"),text("span"," · cópia de "+when,"badge-time"));
   badge.title=label;badge.setAttribute("aria-label",label);
  }
  $("offline-save").textContent=ready?"Atualizar cópia agora":"Preparar guia offline neste aparelho";
  redrawPromo();
  if(preparing){$("offline-note").textContent="Preparando cópia para uso offline…";return;}
  if(offlineError){$("offline-note").textContent=offlineError;return;}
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
  return copy;
 }
 // Um pedido de cada vez: o toque no botão durante o preparo automático aproveita o mesmo trabalho.
 function enableOffline(auto=false){
  if(!offlineSupported)return Promise.resolve(false);
  if(!preparing){
   preparingAuto=auto;offlineError="";
   preparing=prepareOffline(auto).finally(()=>{preparing=null;redrawOffline();});
   redrawOffline();
  }
  return preparing;
 }
 async function prepareOffline(auto){
  const btn=$("offline-save"),promoBtn=$("offline-promo-save");btn.disabled=true;promoBtn.disabled=true;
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
    const channel=new MessageChannel();const timeout=setTimeout(()=>{channel.port1.close();reject(Error("Tempo esgotado"));},auto?45000:16000);
    channel.port1.onmessage=e=>{
     clearTimeout(timeout);channel.port1.close();
     if(e.data?.ok&&e.data.generation===OfflineGuide.generation&&Number.isFinite(e.data.savedAt))resolve(e.data.savedAt);else reject(Error("Falha ao preparar a versão atual"));
    };
    worker.postMessage({kind:"PREPARE"},[channel.port2]);
   });
   offlineCopy={current:true,savedAt};autoFailed=false;
   if(typeof Uso!=="undefined"){Uso.acao("offline-pronto");if(auto)Uso.acao("offline-automatico");}
   return true;
  }catch{
   if(auto){autoFailed=true;offlineError=offlineCopy?.current?"":"O guia ainda não foi guardado para uso sem internet. Com uma conexão boa, toque em “Preparar guia offline neste aparelho”.";}
   else offlineError="O guia offline não foi atualizado. Com internet, tente novamente. Você também pode baixar a lista de paradas ou a rota em texto.";
   return false;
  }
  finally{btn.disabled=false;promoBtn.disabled=false;}
 }
 // Depois do primeiro carregamento completo pela rede, sem disputar banda com a página.
 function scheduleAutoOffline(){
  if(!offlineSupported||autoScheduled)return;
  autoScheduled=true;
  const run=async()=>{
   let copy;
   try{copy=await OfflineGuide.status(caches,cacheHome);}catch{return;}
   if(copy){offlineCopy=copy;redrawOffline();}
   if(copy?.current&&Date.now()-copy.savedAt<staleAfter)return;
   if(navigator.onLine===false||saveData()){redrawPromo();return;}
   enableOffline(true);
  };
  const idle=()=>"requestIdleCallback" in window?requestIdleCallback(()=>run(),{timeout:5000}):run();
  const later=()=>setTimeout(idle,1500);
  if(document.readyState==="complete")later();else addEventListener("load",later,{once:true});
 }
 // Instalação na tela inicial: uma dica só, depois da primeira parada salva.
 const installKey="estante26-instalar-dica";
 let installPrompt=null;
 addEventListener("beforeinstallprompt",event=>{installPrompt=event;});
 addEventListener("appinstalled",()=>{installPrompt=null;$("install-hint").hidden=true;});
 const standalone=()=>matchMedia("(display-mode: standalone)").matches||navigator.standalone===true;
 const appleTouch=()=>/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
 function offerInstall(){
  if(standalone())return;
  let seen=false;try{seen=localStorage.getItem(installKey)==="1";}catch{}
  if(seen)return;
  const apple=!installPrompt&&appleTouch();
  if(!installPrompt&&!apple)return;
  try{localStorage.setItem(installKey,"1");}catch{}
  const box=$("install-hint");box.replaceChildren();
  const close=label=>{const b=text("button",label,"install-later");b.type="button";b.addEventListener("click",()=>{box.hidden=true;});return b;};
  const row=text("div",undefined,"stop-actions");
  if(apple){
   add(box,text("p","Abra a Estante 26 pela tela inicial, como um app: toque em Compartilhar e depois em “Adicionar à Tela de Início”."));
   add(row,close("Entendi"));
  }else{
   add(box,text("p","Guarde a Estante 26 na tela inicial para abrir o guia direto, como um app."));
   const install=text("button","Instalar","install-now");install.type="button";
   install.addEventListener("click",async()=>{
    const prompt=installPrompt;box.hidden=true;installPrompt=null;
    if(typeof Uso!=="undefined")Uso.acao("instalar");
    try{await prompt?.prompt();}catch{}
   });
   add(row,install,close("Agora não"));
  }
  add(box,row);box.hidden=false;
 }
 function dayShort(day){
  const weekday=new Date(day+"T12:00:00-03:00").toLocaleDateString("pt-BR",{weekday:"short",timeZone:"America/Sao_Paulo"}).replace(".","");
  return weekday.charAt(0).toUpperCase()+weekday.slice(1)+" "+day.slice(8)+"/"+day.slice(5,7);
 }
 // Nome da tela no cabeçalho compacto do celular.
 function setScreenLabel(){
  const raw=location.hash.slice(1);
  const day=/=(\d{4}-\d{2}-\d{2})$/.exec(raw)?.[1];
  const base=raw.split("=")[0]||(smallLayout.matches?"hoje":"");
  const labels={hoje:"Hoje · "+dayShort(Fair.spDay()),agenda:"Agenda",autografos:"Autógrafos",evento:"Sessão",mapa:"Mapa",rota:"Rota pelas mesas",descobrir:"Descobrir",paradas:"Minhas paradas",lista:"Lista compartilhada","busca-feira":"Buscar",feira:"Buscar",obra:"Ficha",artista:"Ficha"};
  let label=labels[base]??"";
  if(day&&["agenda","autografos"].includes(base))label+=" · "+dayShort(day);
  if(base==="mapa"&&mapTable)label+=" · "+mapTable;
  $("screen-label").textContent=label;
 }
 // Com o guia aberto por horas, confere de tempos em tempos se a programação publicada mudou.
 const usableEvent=e=>/^\d{4}-\d{2}-\d{2}$/.test(e?.date)&&(!e.time||/^\d{1,2}:\d{2}$/.test(e.time));
 const signature=json=>JSON.stringify([json?.asOf,(json?.events??[]).filter(usableEvent),json?.locations]);
 let deckSignature="",checking=false;
 const recheckEvery=20*60*1000;
 async function recheck(){
  if(!ready||checking||document.hidden||navigator.onLine===false||!$("data-update").hidden)return;
  let last=0;try{last=Number(localStorage.getItem(checkedKey))||0;}catch{}
  if(Date.now()-last<recheckEvery)return;
  checking=true;
  try{
   const response=await fetch(OfflineGuide.dataPaths.fair,{cache:"no-cache"});
   if(!response.ok||OfflineGuide.fromCache(response))return;
   const json=await response.json();
   if(!OfflineGuide.validData("fair",json))return;
   try{localStorage.setItem(checkedKey,String(Date.now()));}catch{}
   checkedStamp();
   if(signature(json)!==deckSignature){$("data-update").hidden=false;if(typeof Uso!=="undefined")Uso.acao("agenda-atualizada");}
  }catch{}
  finally{checking=false;}
 }
 function init(json,availability){
  deck=json??{};ready=Boolean(json);initialized=true;
  const complete=availability?.catalog==="current"&&availability?.fair==="current";
  if(ready&&availability?.fair==="current"){
   deckSignature=signature(json);
   try{localStorage.setItem(checkedKey,String(Date.now()));}catch{}
   detectChanges(complete);
  }else if(ready)deckSignature=signature(json);
  if(!ready)note(availability?.catalog==="unavailable"
   ?"O catálogo, a agenda e os locais de venda não carregaram."
   :"Agenda e locais de venda não carregaram. O catálogo continua disponível.");
  if(!saved.refresh(complete,currentItem))badStorage();
  route(true);
  if(complete)scheduleAutoOffline();
 }
 function update(){
  updateSaveButtons();if(["mapa","rota"].includes(screen))drawMap();if(screen==="paradas")stops();PocketUI.setPage(screen,deck);
 }
 // Busca do Modo Feira: sessões da agenda que combinam com o termo.
 function findEvents(match){
  return ready?(deck.events??[]).filter(e=>match(norm([e.who,e.work,e.kind,e.place,e.date&&dayLabel(e.date)].join(" ")))).sort(Fair.ordered):[];
 }
 function eventHit(e){
  const card=text("article",undefined,"card search-hit event-hit");
  add(card,text("p",dayShort(e.date)+" · "+sessionTime(e)+" · "+e.kind,"event-time"));
  const heading=text("h3");add(heading,navLink(e.who,"#evento="+e.id));add(card,heading);
  if(e.work)add(card,text("p",e.work,"subtle"));
  if(e.place)add(card,text("p",e.place,"event-place"));
  const row=text("div",undefined,"visit-row");add(row,saveBtn(itemEvent(e)));add(card,row);
  return card;
 }
 function quickPerson(p){
  const row=text("div",undefined,"visit-row");add(row,p.table?tableBtn(p.table):null,saveBtn(itemPerson(p)));return row;
 }
 const b=$("offline-save");b.addEventListener("click",()=>enableOffline(false));
 $("offline-promo-save").addEventListener("click",()=>enableOffline(false));
 $("offline-promo-close").addEventListener("click",()=>{promoDismissed=true;try{localStorage.setItem(promoKey,"1");}catch{}redrawPromo();});
 $("export-stops").addEventListener("click",exportStops);
 $("share-stops").addEventListener("click",shareStops);
 $("map-list-toggle").addEventListener("click",()=>{mapList=!mapList;drawMapList();if(typeof Uso!=="undefined"&&mapList)Uso.acao("mapa-lista");});
 for(const b of document.querySelectorAll("#first-use [data-path]"))b.addEventListener("click",()=>{
  const path=b.dataset.path;
  if(typeof Uso!=="undefined")Uso.acao("primeiro-uso-"+path);
  if(path==="autografos"){location.hash="autografos";return;}
  location.hash="busca-feira";
  setTab(path==="lancamentos"?"launch":"person");
  // A busca muda de lugar na troca de tela; o foco vem depois disso.
  if(path==="artista")setTimeout(()=>$("query").focus(),0);
 });
 $("first-use-close").addEventListener("click",()=>{try{localStorage.setItem(firstKey,"1");}catch{}$("first-use").hidden=true;});
 $("calendar-stops").addEventListener("click",calendarStops);
 $("data-update-reload").addEventListener("click",()=>location.reload());
 document.addEventListener("visibilitychange",()=>{if(!document.hidden)recheck();});
 addEventListener("online",()=>recheck());
 setInterval(()=>{
  recheck();
  // O cartão "A seguir" acompanha o relógio; quando a sessão começa, a agenda se reorganiza.
  if(screen!=="hoje"||$("fair-agenda").hidden)return;
  const card=$("agenda-items").querySelector(".next-up"),start=Number(card?.dataset.start);
  if(card&&start>Date.now()){card.querySelector(".next-when").textContent=untilLabel(start-Date.now());if(!$("agenda-items").querySelector(".my-day")?.contains(document.activeElement))refreshMyDay();return;}
  if(card&&!$("agenda-items").contains(document.activeElement))agenda();
 },30000);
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
 window.addEventListener("hashchange",()=>{$("install-hint").hidden=true;route();});
 // Tocar de novo na mesa já escolhida reabre a ficha; a folha fecha com Esc, botão ou gesto para baixo.
 $("map-scroll").addEventListener("scroll",updateRowLabel,{passive:true});
 $("map-svg").addEventListener("click",e=>{
  const point=e.target.closest?.("a.table-point");
  if(!point||point.getAttribute("href")!==location.hash||!Fair.tables(mapTable).includes(point.getAttribute("href").slice(6)))return;
  e.preventDefault();openSheet();
 });
 document.addEventListener("keydown",e=>{
  if(e.key==="Escape"&&sheetOpen&&!$("fair-map").hidden&&smallLayout.matches&&!$("map-info").hidden){closeSheet();}
 });
 (()=>{
  const sheet=$("map-info");let startY=null,dy=0;
  sheet.addEventListener("pointerdown",e=>{if(!smallLayout.matches||!e.target.closest(".sheet-head")||e.target.closest("button,a"))return;startY=e.clientY;dy=0;sheet.setPointerCapture?.(e.pointerId);});
  sheet.addEventListener("pointermove",e=>{if(startY===null)return;dy=Math.max(0,e.clientY-startY);sheet.style.transform=dy?"translateY("+dy+"px)":"";});
  const end=()=>{if(startY===null)return;startY=null;sheet.style.transform="";if(dy>60)closeSheet();dy=0;};
  sheet.addEventListener("pointerup",end);sheet.addEventListener("pointercancel",()=>{startY=null;dy=0;sheet.style.transform="";});
 })();
 window.addEventListener("storage",event=>{
  if(event.key===visitKey||event.key===null){visits=readStore(visitKey,{});redrawVisits();}
  if((event.key===key||event.key===null)&&saved.sync())update();
 });
 smallLayout.addEventListener("change",()=>{if(!location.hash)route(true)});
 document.querySelector(".fair-nav").addEventListener("click",e=>{const a=e.target.closest("a");if(!a||a.hash!==location.hash)return;e.preventDefault();route();});
 route(true);
 if(screen==="busca-feira"&&tab==="launch")setTab("work");
 if("caches" in window)inspectOffline().catch(()=>{});
 function locateTable(code){locate(code);$("map-scroll").scrollIntoView({block:"nearest"});}
 return {init,update,brief,fairPerson,quickPerson,findEvents,eventHit,itemWork,visitPlace,readingFor,readingForArtist,locations,appointments,redrawMap:drawMap,locateTable,savedTables:()=>Pocket.destinations(savedTables())};
})();
