"use strict";
const Editions=(()=>{
 const types={integral:"Edição integral",coletanea:"Coletânea",reedicao:"Reedição",variante:"Capa variante",especial:"Edição especial",traducao:"Tradução / edição localizada",historia:"História ou volume original",adaptacao:"Adaptação"};
 const labels={publicada:"Edição publicada",anunciada:"Edição anunciada",prevista:"Edição prevista",incerta:"Edição não verificada"};
 const origins={br:"HQ brasileira",hib:"Créditos brasileiros · obra internacional",int:"Obra internacional"};
 const plain=s=>String(s||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
 const fairModel=typeof module!=="undefined"?require("./fair-model.js"):Fair;
 // The first published ID in each row is the permanent target of every spelling in that row.
 const publicIds=new Map();
 for(const [canonical,...aliases] of [
  ["obra:braba – antologia brasileira de quadrinhos|mino","obra:braba: antologia brasileira de quadrinhos|mino"]
 ]){
  for(const key of [canonical,...aliases]){
   if(publicIds.has(key))throw Error("ID de edição repetido: "+key);
   publicIds.set(key,canonical);
  }
 }
 function id(workOrId){
  const key=typeof workOrId==="string"?workOrId:fairModel.workId(workOrId);
  return publicIds.get(key)??key;
 }
 function index(credits,fair={}){
  const groups=new Map(),titleIds=new Map();
  for(const work of credits){
   const key=id(work);
   if(!groups.has(key))groups.set(key,[]);
   groups.get(key).push(work);
   if(!titleIds.has(work.title))titleIds.set(work.title,new Set());
   titleIds.get(work.title).add(key);
  }
  // A cached guide from v9 only names titles. It can identify an edition only when unique.
  function reference(title,entry){
   if(entry.editionId)return id(entry.editionId);
   if(!fair?.editionLinks&&titleIds.get(title)?.size===1)return [...titleIds.get(title)][0];
  }
  const notes=new Map(),places=new Map(),sessions=new Map();
  function append(map,key,entry){
   if(!groups.has(key))return;
   if(!map.has(key))map.set(key,[]);
   map.get(key).push(entry);
  }
  for(const [title,note] of Object.entries(fair?.editions??{})){
   const key=reference(title,note);
   if(groups.has(key))notes.set(key,note);
  }
  for(const [title,locations] of Object.entries(fair?.locations??{})){
   for(const place of locations)append(places,reference(title,place),place);
  }
  for(const event of fair?.events??[])append(sessions,reference(event.work,event),event);
  function find(publicId){
   const key=id(publicId),rows=groups.get(key);
   if(!rows)return;
   const first=rows.find(row=>fairModel.workId(row)===key)??rows[0];
   const names=[...new Set(rows.map(w=>w.author))];
   return {...first,credits:rows,credit:names,author:names.join(" · "),
    tables:[...new Set(rows.map(w=>w.table).filter(Boolean))],
    price:rows.find(w=>w.price)?.price||"",format:rows.find(w=>w.format)?.format||"",
    genres:[...new Set(rows.flatMap(w=>w.genres??[]))]};
  }
  return {find,select:hits=>[...new Set(hits.map(id))].map(find),
   profile:work=>editorialProfile(work,notes.get(id(work))),
   locations:work=>places.get(id(work))??[],appointments:work=>sessions.get(id(work))??[],
   forReference:(title,entry)=>{const key=reference(title,entry);return key&&find(key);}};
 }
 function editorialProfile(w,r={}){
  const state=r.state||(w.status==="inedita"||!Object.hasOwn(labels,w.status)?"incerta":w.status);
  const international=r.origin==="int"||r.origin==="hib";
  const override=international&&state==="publicada"?"Publicada no Brasil":international&&state==="incerta"?"Edição brasileira não localizada":"";
  let kind=r.kind;
  if(!kind){
   const t=plain(w.title);
   if(/\bintegral\b/.test(t))kind="integral";
   else if(/\b(?:capa )?variante\b/.test(t)||/^variante (?:exclusiva|comemorativa)\b/.test(plain(w.format)))kind="variante";
   else if(/\b(?:nova edicao|reedicao)\b/.test(t))kind="reedicao";
   else if(/\bedicao (?:de luxo|comemorativa|especial|do autor comentada)\b/.test(t))kind="especial";
   else if(/^coletanea\b/.test(plain(w.format)))kind="coletanea";
  }
  return {...r,state,kind,originLabel:origins[r.origin]||"",typeLabel:types[kind]||"",stage:r.stage||override||labels[state]};
 }
 function creditNote(w){
  const note=(w.note||"").trim();
  const match=/^(Roteiro e arte|Desenho e arte-final|Corroteiro e ilustração|Edição e desenho|Arte interna|Arte-final|Roteiro|Arte|Cores|Cor|Desenho|Ilustração|Texto)\.(?:\s+|$)/i.exec(note);
  return {role:w.role||(match?match[1].toLocaleLowerCase("pt-BR"):""),note:match?note.slice(match[0].length):note};
 }
 function priceLabel(raw){
  if(!raw)return "";
  // Retain dates, currency, bundles, discounts and edition-specific prices from the source.
  const clean=raw.replace(/\s*[;,]\s*não (?:é |é o )?(?:preço (?:de feira|da CCXP26)|da feira|na feira)(?=\)|$)/gi,"").replace(/\s*\(fonte consultada\)/gi,"").trim();
  return "Preço de referência · "+clean;
 }
 function profile(work,notes={}){
  const note=Object.hasOwn(notes,work.title)?notes[work.title]:undefined;
  return editorialProfile(work,note?.editionId&&id(note.editionId)===id(work)?note:undefined);
 }
 return {types,labels,origins,id,index,profile,creditNote,priceLabel};
})();
if(typeof module!=="undefined")module.exports=Editions;
