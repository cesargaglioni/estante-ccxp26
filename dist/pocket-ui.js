"use strict";
const PocketUI=(()=>{
 const load=k=>{try{return JSON.parse(localStorage.getItem(k)||"null")}catch{return null}};
 const save=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));return true}catch{return false}};
 const pathKey="estante26-rota-v1",bookKey="estante26-compras-v1";
 const startField=$("route-start"),routeField=$("route-table");
 const prior=load(pathKey)||{};
 let choices=[...new Set(Array.isArray(prior.choices)?prior.choices:[])].filter(x=>Fair.pos[x]);
 let start=Pocket.xy(prior.start)?prior.start:Pocket.entrance;
 let result=prior.optimized&&choices.some(x=>x!==start)?Pocket.plan(start,choices):null, purchases=load(bookKey)||{}, deck={}, lens="descobrir";
 const BR=new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"});
 startField.value=start===Pocket.entrance?"Entrada":start;
 function elButton(label,fn){const b=text("button",label);b.type="button";b.addEventListener("click",fn);return b}
 function internal(label,route){const a=text("a",label);a.href="#"+route;return a}
 function mesa(code){return internal("Mesa "+code,"mapa="+encodeURIComponent(code))}
 function writeRoute(){save(pathKey,{start,choices,optimized:Boolean(result)});}
 const notice=t=>$("route-notice").textContent=t;
 function touchRoute(next){result=null;choices=[...new Set(next)];writeRoute();renderRoute();if(["mapa","rota"].includes(lens))FairUI.redrawMap();}
 function routeAdd(v){const codes=Fair.tables(v);if(!codes.length){notice("Não encontrei esse código. Use, por exemplo, N08.");return;}
  if(codes.every(k=>choices.includes(k))){notice("Essa mesa já está na rota.");return;}
  touchRoute([...choices,...codes]);notice(codes.length===1?"Mesa "+codes[0]+" adicionada.":"Mesas "+codes.join(" e ")+" adicionadas.");
 }
 function buildRoute(){
  const raw=startField.value.trim(), codes=Fair.tables(raw);
  if(raw&&norm(raw)!=="entrada"&&codes.length!==1){notice("Digite “Entrada” ou o código de uma única mesa para começar.");startField.focus();return;}
  start=codes[0]||Pocket.entrance;
  if(!choices.some(x=>x!==start)){notice("Adicione pelo menos uma mesa diferente da partida.");return;}
  result=Pocket.plan(start,choices);writeRoute();renderRoute();FairUI.redrawMap();
  const gain=result.baseline>0?Math.round((1-result.length/result.baseline)*100):0;
  notice(gain>0?"Distância estimada "+gain+"% menor que na ordem em que você adicionou as mesas.":"A ordem sugerida já é tão curta quanto a seleção original.");
 }
 function renderRoute(){
  const area=$("route-selection");area.replaceChildren();
  for(const k of choices){const b=elButton(k+" ×",()=>touchRoute(choices.filter(x=>x!==k)));b.setAttribute("aria-label","Remover mesa "+k+" da rota");add(area,b);}
  const out=$("route-result");out.replaceChildren();
  if(!result)return;
  add(out,text("p","Partida: "+(result.start===Pocket.entrance?"entrada do Artists’ Valley":"mesa "+result.start),"event-place"));
  const ol=text("ol",undefined,"route-order");
  for(const k of result.stops){
   const li=text("li");
   const b=elButton("Mesa "+k,()=>FairUI.locateTable(k));
   const artists=(typeof data!=="undefined"&&data?.people||[]).filter(p=>Fair.tables(p.table).includes(k)).map(p=>p.name);
   add(li,b,artists.length?text("span",artists.join(" · "),"subtle"):null);add(ol,li);
  }
  add(out,ol,text("p",result.exact?"Menor trajeto calculado para os corredores do esquema.":"Estimativa otimizada para uma lista longa de mesas.","subtle"));
 }
 function routeAddBtn(t){return elButton("Adicionar à rota",()=>{$("route-box").open=true;routeAdd(t);$("route-box").scrollIntoView({block:"nearest"});});}
 function routeOverlay(svg,shape,top){
  if(!result)return;
  const stops=[result.start,...result.stops];
  if(!top){
   const d=stops.slice(1).flatMap((k,i)=>Pocket.leg(stops[i],k).points).map(([x,y])=>x+","+y).join(" ");
   if(d)svg.append(shape("polyline",{points:d,class:"route-halo"}),shape("polyline",{points:d,class:"route-line"}));
  }else{
   stops.forEach((k,i)=>{const [x,y]=Pocket.xy(k);
    svg.append(shape("circle",{cx:x,cy:y-18,r:11,class:"route-pin"}),shape("text",{x,y:y-14,class:"route-number"},String(i)));
   });
  }
 }
 function shareButton(kind,id){
  const b=elButton("Copiar link",async()=>{
   const url=Pocket.url(location.href,kind,id);
   try{await navigator.clipboard.writeText(url);b.textContent="Link copiado";setTimeout(()=>{b.textContent="Copiar link"},2500);}
   catch{
    let group=b.nextElementSibling;
    if(!group||!group.classList.contains("copy-field")){
     group=text("label","Copie o link ","copy-field");const f=text("input");f.value=url;f.readOnly=true;group.append(f);b.after(group);
    }
    const f=group.querySelector("input");f.focus();f.select();
   }
  });b.className="share-btn";b.title="O site continua privado";return b;
 }
 function shared(type,value){
  const box=$("share-item");box.replaceChildren();
  const back=internal("Voltar à busca","busca-feira");add(box,back);
  if(!data){add(box,text("p","Carregando ficha…","subtle"));return}
  if(type==="obra"){
   const options=all.filter(w=>Fair.workId(w)===value);
   const w=options.length?distinctReleases(options)[0]:null;
   if(w){add(box,workBlock(w,true));return}
  }
  if(type==="artista"){
   const p=data.people.find(p=>Fair.personId(p)===value);
   if(p){add(box,personBlock(p,p.works));return}
  }
  add(box,text("p","Esta ficha não está mais no catálogo.","empty"));
 }
 function stopPurchase(item,refresh){
  const outer=text("div",undefined,"purchase-panel");
  const checked=Object.hasOwn(purchases,item.id);
  const toggle=elButton(checked?"✓ Comprei":"Marcar como comprado",()=>{
   if(checked)delete purchases[item.id];else purchases[item.id]=null;
   save(bookKey,purchases);refresh();
  });toggle.setAttribute("aria-pressed",String(checked));add(outer,toggle);
  if(checked){
   const l=text("label","Gasto real em R$ (opcional)");const input=text("input");input.inputMode="decimal";input.placeholder="Ex.: 45,90";input.value=purchases[item.id]===null?"":(purchases[item.id]/100).toFixed(2).replace(".",",");add(l,input,elButton("Salvar valor",()=>{
    const v=Pocket.cents(input.value);if(v===undefined){input.setCustomValidity("Use um valor como 45,90.");input.reportValidity();return}
    input.setCustomValidity("");purchases[item.id]=v;save(bookKey,purchases);refresh();
   }));input.addEventListener("input",()=>input.setCustomValidity(""));add(outer,l);
  }
  return outer;
 }
 function bought(id){return Object.hasOwn(purchases,id)}
 function total(){
  const costs=Object.values(purchases), known=costs.filter(Number.isInteger);
  return costs.length?text("p",costs.length+" "+(costs.length===1?"compra marcada":"compras marcadas")+" · Gasto informado: "+BR.format(known.reduce((a,b)=>a+b,0)/100)+(costs.length>known.length?" · "+(costs.length-known.length)+" sem valor registrado":""),"spend-total"):null;
 }
 function alerts(items){
  const rows=items.filter(i=>i.date).map(i=>({...i,end:deck.events?.find(e=>"evento:"+e.id===i.id)?.end||i.end}));
  const out=text("div",undefined,"route-alerts");
  for(const [a,b] of Pocket.conflicts(rows))add(out,text("p","Conflito em "+a.date.slice(8)+"/"+a.date.slice(5,7)+": "+a.title+" × "+b.title+"."));
  for(const i of rows.filter(i=>/pulseira|senha|entrada geral/.test(i.access||""))){
   add(out,text("p","Confira antes: "+i.title+". "+i.access));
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
  for(const [title,id] of [["Por onde começar","leituras"],["Commissions","comissoes"],["Roteiros de descoberta","curadorias"]]){
   const b=elButton(title,()=>$(id).scrollIntoView({block:"start"}));add(nav,b);
  }
  add(box,nav);
  const a=block("leituras","Por onde começar","Sugestões para entrar na obra de cada artista. Não são uma lista de títulos à venda no pavilhão.");
  const grid=text("div",undefined,"event-list");
  for(const e of entries){
   const c=text("article",undefined,"event-card");add(c,text("p",e.artist,"event-time"),text("h5",e.title),text("p",e.why),e.edition?text("p",e.edition,"subtle"):null,e.table?mesa(e.table):null,link("Fonte da edição",e.source),e.extraSource?link("Fonte do artista",e.extraSource):null);add(grid,c);
  }
  add(a,grid);
  const co=block("comissoes","Commissions anunciadas","Encomendas de arte, não autógrafos. Sem garantia de vaga; confirme direto na fonte.");
  const cg=text("div",undefined,"event-list");
  for(const c of comm){
   const card=text("article",undefined,"event-card");add(card,text("h5",c.artist),text("p",c.service),text("p",c.access,"subtle"),text("p",c.price||"Preço não confirmado.","price-kind"),c.table?mesa(c.table):null,link("Anúncio",c.source));add(cg,card);
  }
  add(co,cg);
  const ro=block("curadorias","Roteiros para descobrir mesas","Um motivo para passar em cada mesa. A presença de um título no catálogo não garante que estará à venda.");
  for(const r of routes){
   const card=text("article",undefined,"event-card discover-route");add(card,text("h5",r.title),text("p",r.intro));
   const ul=text("ul");for(const p of r.stops){const li=text("li");add(li,mesa(p.table),text("span"," "+p.name+": "+p.why+" "),link("Fonte",p.source));add(ul,li);}
   add(card,ul,elButton("Adicionar mesas à minha rota",()=>{
    const n=r.stops.flatMap(p=>Fair.tables(p.table));touchRoute([...choices,...n]);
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
  if(["mapa","rota"].includes(screen))renderRoute();
 }
 $("route-add").addEventListener("submit",e=>{e.preventDefault();routeAdd(routeField.value);routeField.value="";routeField.focus();});
 $("route-import").addEventListener("click",()=>{
  const codes=FairUI.savedTables();if(!codes.length){notice("Você ainda não salvou itens com mesa no Artists’ Valley.");return;}
  touchRoute([...choices,...codes]);notice("Mesas salvas adicionadas.");
 });
 $("route-clear").addEventListener("click",()=>{touchRoute([]);notice("Rota limpa.");});
 $("route-optimize").addEventListener("click",buildRoute);
 const options=document.createDocumentFragment();
 for(const code of Object.keys(Fair.pos)){const opt=text("option");opt.value=code;options.append(opt);}
 $("map-table-codes").append(options);
 return {setPage,shareButton,routeAddBtn,routeOverlay,bought,total,stopPurchase,alerts};
})();
