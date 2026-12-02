"use strict";
const Editions=(()=>{
 const types={integral:"Edição integral",coletanea:"Coletânea",reedicao:"Reedição",variante:"Capa variante",especial:"Edição especial",traducao:"Tradução / edição localizada",historia:"História ou volume original",adaptacao:"Adaptação"};
 const labels={publicada:"Edição publicada",anunciada:"Edição anunciada",prevista:"Edição prevista",incerta:"Edição não verificada"};
 const origins={br:"HQ brasileira",hib:"Créditos brasileiros · obra internacional",int:"Obra internacional"};
 const plain=s=>String(s||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
 function profile(w,index={}){
  const r=Object.hasOwn(index,w.title)?index[w.title]:{};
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
 return {types,labels,origins,profile,creditNote,priceLabel};
})();
if(typeof module!=="undefined")module.exports=Editions;
