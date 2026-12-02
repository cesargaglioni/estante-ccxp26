"use strict";
const PocketUI=(()=>{
 const load=k=>{try{return JSON.parse(localStorage.getItem(k)||"null")}catch{return null}};
 const save=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));return true}catch{return false}};
 const pathKey="estante26-rota-v1",bookKey="estante26-compras-v1";
 const startField=$("route-start"),routeField=$("route-table");
 let {choices,start,result,skip}=Pocket.restoreRoute(load(pathKey));
 let purchases=load(bookKey)||{},deck={},lens="descobrir",routeStored=true,drawRoute=false,stamped=null,startTouched=false;
 // Visitas vêm do Modo Feira; até lá, nenhuma mesa conta como visitada.
 let visits={tableVisited:()=>false,lastVisitedTable:()=>""};
 function useVisits(api){visits=api;}
 const BR=new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"});
 startField.value=start===Pocket.entrance?"Entrada":start;
 function elButton(label,fn){const b=text("button",label);b.type="button";b.addEventListener("click",fn);return b}
 function internal(label,route){const a=text("a",label);a.href="#"+route;return a}
 function mesa(code){return internal("Mesa "+code,"mapa="+encodeURIComponent(code))}
 function writeRoute(){routeStored=save(pathKey,{start,choices,optimized:Boolean(result),skip:result?skip:[]});}
 const notice=t=>$("route-notice").textContent=t+(routeStored?"":" O navegador só manteve a rota nesta visita.");
 function touchRoute(next){
  result=null;choices=Pocket.destinations(next);writeRoute();renderRoute();$("route-undo").replaceChildren();
  if(["mapa","rota"].includes(lens))FairUI.redrawMap();
 }
 function routeError(message){
  const box=$("route-error");box.textContent=message;box.hidden=!message;
  routeField.setAttribute("aria-invalid",String(Boolean(message)));
 }
 function checkField(){
  const v=routeField.value.trim();
  if(!v){routeError("");return;}
  const [label]=Pocket.destinations([v]);
  if(!label)routeError("Use um código como N08 ou uma faixa como M09-10. As mesas vão de A01 a N40.");
  else if(choices.some(c=>Pocket.destinations([c,label]).length===1))routeError("Essa mesa já está na rota.");
  else routeError("");
 }
 function routeAdd(v){
  const [label]=Pocket.destinations([v]);
  if(!label){routeError("Mesa não encontrada. Use um código como N08 ou M09-10.");return false;}
  const updated=Pocket.destinations([...choices,label]);
  if(updated.join()===choices.join()){routeError("Essa mesa já está na rota.");return false;}
  routeError("");touchRoute(updated);notice("Mesa "+label+" adicionada à rota.");return true;
 }
 function buildRoute(){
  // Sem partida escolhida à mão, a rota sai da última mesa marcada como visitada hoje.
  const last=visits.lastVisitedTable();
  if(!startTouched&&last&&norm(startField.value.trim()||"entrada")==="entrada")startField.value=last;
  const raw=startField.value.trim(),codes=Pocket.destinations([raw]);
  if(raw&&norm(raw)!=="entrada"&&(codes.length!==1||!Fair.pos[codes[0]])){startField.setAttribute("aria-invalid","true");notice("Digite Entrada ou uma única mesa, como N08, para começar.");startField.focus();return;}
  startField.setAttribute("aria-invalid","false");
  start=codes[0]||Pocket.entrance;
  skip=choices.filter(c=>visits.tableVisited(c));
  const pending=choices.filter(c=>!skip.includes(c));
  result=Pocket.plan(start,pending);
  if(!result.stops.length){
   result=null;writeRoute();renderRoute();FairUI.redrawMap();
   notice(choices.length&&!pending.length?"Você já passou por todas as mesas da rota.":"Adicione pelo menos uma mesa diferente da partida.");return;
  }
  writeRoute();renderRoute();drawRoute=true;FairUI.redrawMap();drawRoute=false;
  const from=result.start===Pocket.entrance?"da Entrada":"da mesa "+result.start+(result.start===last&&!startTouched?", a última que você visitou":"");
  notice("Rota traçada: "+result.stops.length+(result.stops.length===1?" mesa":" mesas")+", saindo "+from+"."+(skip.length?" "+(skip.length===1?"1 mesa já visitada ficou":skip.length+" mesas já visitadas ficaram")+" de fora.":"")+" Consulte a sequência aqui ou em Minhas paradas.");
 }
 function destination(k){
  const label=choices.find(c=>Fair.tables(c).includes(k))||k;
  const codes=Fair.tables(label);
  const artists=(typeof data!=="undefined"&&data?.people||[]).filter(p=>Fair.tables(p.table).some(t=>codes.includes(t))).map(p=>p.name);
  return {label,artists};
 }
 const routeNote="O percurso segue os corredores do esquema. Filas, bloqueios e condições de acesso podem mudar o trajeto no pavilhão.";
 const departure=()=>result.start===Pocket.entrance?"Entrada do Artists’ Valley":"Mesa "+result.start;
 function downloadText(name,lines){
  const url=URL.createObjectURL(new Blob([lines.join("\n")],{type:"text/plain;charset=utf-8"}));
  const a=document.createElement("a");a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
 }
 function exportRoute(){
  if(!result)return;
  const lines=result.stops.map((k,i)=>{const {label,artists}=destination(k);return (i+1)+". Mesa "+label+(artists.length?" · "+artists.join(" · "):"");});
  downloadText("rota-mesas-ccxp26.txt",["ROTA DE MESAS · ESTANTE CCXP26","Partida: "+departure(),"",...lines,"",routeNote]);
 }
 function routeList(out,inStops){
  add(out,text("p","Partida: "+departure(),"event-place"));
  const ol=text("ol",undefined,"route-order");
  let row=result.start===Pocket.entrance?"":result.start[0];
  for(const k of result.stops){
   const {label,artists}=destination(k),li=text("li"),been=visits.tableVisited(label);
   // Instrução em texto: a rota também se entende sem ver o desenho.
   const step=row===label[0]?"Na mesma fileira, siga até a mesa "+label+".":(row?"Volte ao corredor central e siga até a fileira "+label[0]+", mesa "+label+".":"Da entrada, siga pelo corredor central até a fileira "+label[0]+", mesa "+label+".");
   row=label[0];
   if(been)li.className="visited";
   add(li,inStops?mesa(label):elButton("Mesa "+label,()=>FairUI.locateTable(label)),been?text("span","✓ visitada","visit-mark"):null,artists.length?text("span",artists.join(" · "),"subtle"):null,text("span",step,"route-step"));add(ol,li);
  }
  add(out,ol,text("p",routeNote,"subtle"),elButton("Baixar rota em ordem de visita (.txt)",exportRoute));
 }
 function progress(){
  if(!choices.length)return null;
  const done=choices.filter(c=>visits.tableVisited(c)).length;
  return text("p",done+" de "+choices.length+(choices.length===1?" mesa da rota visitada":" mesas da rota visitadas")+(result&&done&&result.stops.some(k=>visits.tableVisited(k))?". Toque em Traçar rota para seguir só pelo que falta.":"."),"route-progress");
 }
 function renderRoute(){
  const area=$("route-selection");area.replaceChildren();
  for(const k of choices){
   const been=visits.tableVisited(k);
   const b=elButton((been?"✓ ":"")+k+" ×",()=>{touchRoute(choices.filter(x=>x!==k));notice("Mesa "+k+" removida da rota.");});
   if(been)b.className="visited";
   b.setAttribute("aria-label","Remover mesa "+k+(been?", visitada,":"")+" da rota");add(area,b);
  }
  $("route-progress").replaceChildren(...[progress()].filter(Boolean));
  const out=$("route-result");out.replaceChildren();
  if(result)routeList(out,false);
 }
 function routeInStops(){
  const area=$("stops-route");area.replaceChildren();
  if(!choices.length)return;
  add(area,text("h4","Minha rota de mesas"),progress());
  if(result)routeList(area,true);
  else add(area,text("p","Mesas escolhidas: "+choices.join(", ")+". Trace a rota para ver a ordem de visita."));
  add(area,internal(result?"Editar rota":"Traçar rota","rota"));
 }
 function routeAddBtn(t){return elButton("Adicionar à rota",()=>{$("route-box").open=true;routeAdd(t);$("route-box").scrollIntoView({block:"nearest"});});}
 function routeOverlay(svg,shape,top){
  if(!result)return;
  const stops=[result.start,...result.stops];
  if(!top){
   const d=stops.slice(1).flatMap((k,i)=>Pocket.leg(stops[i],k).points).map(([x,y])=>x+","+y).join(" ");
   if(d)svg.append(shape("polyline",{points:d,class:"route-halo"}),shape("polyline",{points:d,class:"route-line"+(drawRoute?" route-draw":""),pathLength:"1"}));
  }else{
   stops.forEach((k,i)=>{const [x,y]=Pocket.xy(k);
    const cls=drawRoute?" route-drop":"",delay=drawRoute?"animation-delay:"+(i/Math.max(stops.length-1,1)*.9).toFixed(2)+"s":"";
    svg.append(shape("circle",{cx:x,cy:y-18,r:11,class:"route-pin"+cls,style:delay}),shape("text",{x,y:y-14,class:"route-number"+cls,style:delay},String(i)));
   });
  }
 }
 function shareButton(kind,id){
  const group=text("span",undefined,"copy-link");
  const feedback=text("span",undefined,"copy-feedback");feedback.setAttribute("role","status");
  const b=elButton("Copiar link",async()=>{
   const url=Pocket.url(location.href,kind,id);
   const privacy="Quem abrir precisa ter acesso à Estante.";
   try{await navigator.clipboard.writeText(url);feedback.textContent="Link copiado. "+privacy;}
   catch{
    feedback.textContent="Copie o endereço abaixo. "+privacy;
    let f=group.querySelector("input");
    if(!f){const label=text("label","Endereço da ficha","copy-field");f=text("input");f.readOnly=true;f.value=url;add(label,f);add(group,label);}
    f.focus();f.select();
   }
  });b.className="share-btn";add(group,b,feedback);return group;
 }
 function shared(type,value){
  const box=$("share-item");box.replaceChildren();
  const back=internal("Voltar à busca","busca-feira");add(box,back);
  if(!data){add(box,text("p","Carregando ficha…","subtle"));return}
  if(type==="obra"){
   const w=editionIndex.find(value);
   if(w){add(box,workBlock(w,true));return}
  }
  if(type==="artista"){
   const p=data.people.find(p=>Fair.personId(p)===value);
   if(p){add(box,personBlock(p,p.works));return}
  }
  add(box,text("p","Esta ficha não está mais no catálogo.","empty"));
 }
 function purchaseKeys(id){
  const editionId=Editions.id(id);
  return Object.keys(purchases).filter(key=>Editions.id(key)===editionId);
 }
 function stopPurchase(item,refresh){
  const outer=text("div",undefined,"purchase-panel");
  const keys=purchaseKeys(item.id);
  function persist(){
   const stored=save(bookKey,purchases);
   refresh();
   if(!stored)$("save-status").textContent="O navegador só manteve a compra nesta visita.";
  }
  if(!keys.length){
   const button=elButton("Marcar como comprado",()=>{purchases[Editions.id(item.id)]=null;stamped=Editions.id(item.id);persist();});
   button.setAttribute("aria-pressed","false");add(outer,button);
   return outer;
  }
  if(keys.length>1)add(outer,text("p","Há "+keys.length+" compras registradas para esta edição."));
  keys.forEach((key,i)=>{
   const ordinal=keys.length>1?" "+(i+1):"";
   const fields=text("div",undefined,"purchase-entry");
   const toggle=elButton(ordinal?"Remover compra"+ordinal:"✓ Comprei",()=>{delete purchases[key];persist();});
   toggle.setAttribute("aria-pressed","true");
   if(stamped&&stamped===Editions.id(item.id)){toggle.classList.add("stamp-in");stamped=null;}
   const label=text("label",ordinal?"Gasto da compra"+ordinal+" em R$ (opcional)":"Gasto real em R$ (opcional)");
   const input=text("input");
   input.inputMode="decimal";input.placeholder="Ex.: 45,90";
   input.value=purchases[key]===null?"":(purchases[key]/100).toFixed(2).replace(".",",");
   const confirm=elButton("Salvar valor"+ordinal,()=>{
    const value=Pocket.cents(input.value);
    if(value===undefined){input.setCustomValidity("Use um valor como 45,90.");input.reportValidity();return;}
    input.setCustomValidity("");purchases[key]=value;persist();
   });
   input.addEventListener("input",()=>input.setCustomValidity(""));
   add(label,input);add(fields,toggle,label,confirm);add(outer,fields);
  });
  return outer;
 }
 function bought(id){return purchaseKeys(id).length>0;}
 function spending(){
  const costs=Object.values(purchases),known=costs.filter(Number.isInteger);
  return {count:costs.length,cents:known.reduce((a,b)=>a+b,0),unknown:costs.length-known.length,label:BR.format(known.reduce((a,b)=>a+b,0)/100)};
 }
 // "Estou perto de…": a mesa vira a partida da rota, como se tivesse sido digitada.
 function setStart(code){
  if(!Fair.pos[code])return;
  startField.value=code;startTouched=true;startField.removeAttribute("aria-invalid");
  notice("Partida da rota: mesa "+code+".");
 }
 function total(){
  const costs=Object.values(purchases), known=costs.filter(Number.isInteger);
  return costs.length?text("p",costs.length+" "+(costs.length===1?"compra marcada":"compras marcadas")+" · Gasto informado: "+BR.format(known.reduce((a,b)=>a+b,0)/100)+(costs.length>known.length?" · "+(costs.length-known.length)+" sem valor registrado":""),"spend-total"):null;
 }
 function alerts(items){
  const rows=items.filter(i=>i.date);
  const out=text("div",undefined,"route-alerts");
  for(const [a,b] of Pocket.conflicts(rows))add(out,text("p","Conflito em "+a.date.slice(8)+"/"+a.date.slice(5,7)+": "+a.title+" × "+b.title+"."));
  for(const i of rows.filter(i=>i.accessKind||/pulseira|senha|abertura geral|entrada geral/i.test(i.access||""))){
   add(out,text("p","Confira antes: "+i.title+". "+(i.accessSteps?.[0]||i.access)));
  }
  return out.children.length?out:null;
 }
 function discovery(){
  const box=$("discovery-items");box.replaceChildren();
  if(!deck.discovery){add(box,text("p","Carregando curadoria…","subtle"));return}
  const entries=deck.discovery.entries??[], routes=deck.discovery.routes??[], comm=deck.discovery.commissions??[];
  function block(id,heading,intro){
   const sec=text("section",undefined,"discovery-section");sec.id=id;add(sec,text("h4",heading),text("p",intro,"subtle"));add(box,sec);return sec;
  }
  const nav=text("nav",undefined,"discovery-nav");
  for(const [title,id] of [["Por onde começar","leituras"],["Encomendas de arte","comissoes"],["Roteiros para descobrir mesas","curadorias"]]){
   const b=elButton(title,()=>$(id).scrollIntoView({block:"start"}));add(nav,b);
  }
  add(box,nav);
  const a=block("leituras","Por onde começar","Sugestões para entrar na obra de cada artista. Não são uma lista de títulos à venda no pavilhão.");
  const grid=text("div",undefined,"event-list");
  for(const e of entries){
   const c=text("article",undefined,"event-card");add(c,text("p",e.artist,"event-time"),text("h5",e.title),text("p",e.why),e.edition?text("p",e.edition,"subtle"):null,e.table?mesa(e.table):null);const src=text("p",undefined,"sources");add(src,link("Fonte da edição",e.source),e.extraSource?link("Fonte do artista",e.extraSource):null);add(c,src);add(grid,c);
  }
  add(a,grid);
  const archived=Fair.spDay()>"2026-12-06";
  const co=block("comissoes","Encomendas de arte",archived?"Arquivo da CCXP26. Estas eram as condições anunciadas para a edição de 2026.":"Veja como pedir ou retirar desenhos e cores na CCXP26. Cada artista define o atendimento.");
  const cg=text("div",undefined,"event-list");
  for(const c of comm){
   const card=text("article",undefined,"event-card");add(card,text("h5",c.artist),text("p",archived?"Encerrado · CCXP26":c.statusLabel,"event-time"),text("p",c.service),text("p",c.access,"subtle"),text("p",c.price||"Preço não confirmado.","price-kind"),c.table?mesa(c.table):null,text("p","Anúncio consultado em "+(c.checkedAt||deck.asOf),"subtle"),link("Ver anúncio de "+c.artist,c.source));add(cg,card);
  }
  add(co,cg);
  const ro=block("curadorias","Roteiros para descobrir mesas","Um motivo para passar em cada mesa. A presença de um título no catálogo não garante que estará à venda.");
  for(const r of routes){
   const card=text("article",undefined,"event-card discover-route");add(card,text("h5",r.title),text("p",r.intro));
   const ul=text("ul");for(const p of r.stops){const li=text("li");add(li,mesa(p.table),text("span"," "+p.name+": "+p.why+" "),link("Fonte",p.source));add(ul,li);}
   add(card,ul,elButton("Adicionar mesas à minha rota",()=>{
    const n=r.stops.map(p=>p.table);touchRoute([...choices,...n]);
    location.hash="rota";
   }));add(ro,card);
  }
 }
 function setPage(screen,currentDeck){
  lens=screen;deck=currentDeck??{};
  const share=screen.startsWith("obra=")||screen.startsWith("artista=");
  $("fair-discover").hidden=screen!=="descobrir";
  $("fair-share").hidden=!share;
  if(screen==="descobrir")discovery();
  if(share){const i=screen.indexOf("=");try{shared(screen.slice(0,i),decodeURIComponent(screen.slice(i+1)));}catch{$("share-item").textContent="Link inválido.";}}
  if(screen==="rota")$("route-box").open=true;
  if(screen==="paradas")routeInStops();
  if(["mapa","rota"].includes(screen))renderRoute();
 }
 $("route-add").addEventListener("submit",e=>{e.preventDefault();if(routeAdd(routeField.value))routeField.value="";routeField.focus();});
 $("route-import").addEventListener("click",()=>{
  const codes=FairUI.savedTables();if(!codes.length){notice("Nenhuma parada salva tem mesa no Artists’ Valley.");return;}
  touchRoute([...choices,...codes]);notice("Mesas das paradas adicionadas.");
 });
 routeField.addEventListener("input",checkField);
 startField.addEventListener("input",()=>{startField.removeAttribute("aria-invalid");startTouched=true;});
 $("route-clear").addEventListener("click",()=>{
  if(!choices.length&&!result){notice("A rota já está vazia.");return;}
  const before={choices:[...choices],result,skip:[...skip]};
  touchRoute([]);notice("Rota limpa.");
  const undo=elButton("Desfazer",()=>{touchRoute(before.choices);result=before.result;skip=before.skip;writeRoute();renderRoute();notice("Rota restaurada.");});
  $("route-undo").replaceChildren(undo);
 });
 $("route-optimize").addEventListener("click",buildRoute);
 const options=document.createDocumentFragment();
 for(const code of Object.keys(Fair.pos)){const opt=text("option");opt.value=code;options.append(opt);}
 $("map-table-codes").append(options);
 return {useVisits,setStart,spending,setPage,shareButton,routeAddBtn,routeOverlay,bought,total,stopPurchase,alerts,downloadText};
})();
