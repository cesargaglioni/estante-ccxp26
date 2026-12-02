"use strict";
const Fair = (()=> {
 const normalize=s=>String(s??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();
 const code=n=>String(n).padStart(2,"0");
 const pos={};
 function set(c,n,x,y){pos[c+code(n)]=[x,y]}
 for(const [letter,x,y] of [["A",66,148],["B",66,295],["D",575,148],["E",575,295],["J",1270,148],["K",1270,295],["M",1780,148],["N",1780,295]]){
  for(let i=0;i<40;i++)set(letter,i+1,x+i%10*18.7+(Math.floor(i/10)%2)*206,y+Math.floor(i/20)*61);
 }
 for(const [letter,x,y,n] of [["F",988,148,5],["H",1157,148,5],["G",988,295,4],["I",1175,295,4]]) {
  for(let i=0;i<n;i++)set(letter,i+1,x+i*18.7,y);
  const bottom=letter==="I"?1157:x+(letter==="H"?19:0);
  for(let i=n;i<9;i++)set(letter,i+1,bottom+(i-n)*18.7,y+61);
 }
 for(const [letter,x] of [["C",497],["L",1703]]){
  [[0,224],[19,224],[38,242],[38,261],[19,280],[0,280],[-19,242],[-19,261]].forEach(([dx,y],i)=>set(letter,i+1,x+dx,y));
 }
 function tables(input) {
  const match=/^([A-N])\s*(\d{1,2})(?:\s*[-–]\s*([A-N])?(\d{1,2}))?$/.exec(String(input??"").trim().toUpperCase());
  if(!match)return [];
  const [,row,first,endRow,last=first]=match;
  if(endRow && endRow!==row)return [];
  const codes=[];
  for(let n=Number(first);n<=Number(last);n++){
   const table=row+code(n);
   if(!Object.hasOwn(pos,table))return [];
   codes.push(table);
  }
  return codes;
 }
 function tableLabel(codes){
  if(codes.length<2)return codes[0]||"";
  return codes[0]+"-"+codes.at(-1).slice(1);
 }
 const itemId=(type,...s)=>type+":"+s.map(normalize).join("|");
 const workId=w=>itemId("obra",w.title,w.publisher);
 const personId=p=>itemId("artista",p.name);
 const eventId=e=>"evento:"+e.id;
 const spDay=(date=new Date())=>{const parts=Object.fromEntries(new Intl.DateTimeFormat("en-CA",{year:"numeric",month:"2-digit",day:"2-digit",timeZone:"America/Sao_Paulo"}).formatToParts(date).map(x=>[x.type,x.value]));return [parts.year,parts.month,parts.day].join("-");};
 const spHour=(date=new Date())=>Number(new Intl.DateTimeFormat("en-GB",{hour:"2-digit",hourCycle:"h23",timeZone:"America/Sao_Paulo"}).format(date));
 function priceKind(price=""){
  const t=normalize(price);if(!t)return "Não divulgado na ficha";
  if(/pre.venda/.test(t))return "Pré-venda · não é preço de feira";
  if(/catarse|recompensa/.test(t))return "Campanha · não é preço de feira";
  if(/tabela|editora|online|capa|site/.test(t))return "Referência publicada · não é preço confirmado na feira";
  return "Preço publicado · canal ou condição a verificar";
 }
 // São Paulo não tem horário de verão desde 2019: o fuso da feira é sempre UTC-3.
 const at=(date,time)=>{const m=/^(\d{1,2}):(\d{2})$/.exec(time??"");return date&&m?Date.parse(date+"T"+m[1].padStart(2,"0")+":"+m[2]+":00-03:00"):NaN;};
 const startAt=e=>{const s=at(e?.date,e?.time);return Number.isFinite(s)?s:null;};
 const endAt=e=>{const s=startAt(e);if(s===null)return null;const end=at(e.date,e.end);return end>s?end:s+60*60*1000;};
 // Arquivo de calendário (RFC 5545) com alarme 30 min antes. Gerado no aparelho; nada é enviado.
 function ics(events,{stamp=Date.now(),guide=""}={}){
  const utc=ms=>new Date(ms).toISOString().replace(/[-:]/g,"").replace(/\.\d{3}/,"");
  const esc=s=>String(s??"").replace(/\\/g,"\\\\").replace(/;/g,"\\;").replace(/,/g,"\\,").replace(/\r?\n/g,"\\n");
  const enc=new TextEncoder();
  // Linhas de até 75 bytes, sem partir um caractere acentuado ao meio.
  const fold=line=>{
   const out=[];let cur="",size=0;
   for(const ch of line){
    const n=enc.encode(ch).length;
    if(size+n>(out.length?74:75)){out.push(cur);cur="";size=0;}
    cur+=ch;size+=n;
   }
   out.push(cur);return out.join("\r\n ");
  };
  const lines=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//Estante CCXP26//Guia de quadrinhos//PT-BR","CALSCALE:GREGORIAN","METHOD:PUBLISH","X-WR-CALNAME:CCXP26 · Estante"];
  for(const e of events){
   const start=startAt(e);if(start===null)continue;
   const summary=(e.kind?e.kind+" · ":"")+e.who;
   const notes=[e.work,...(e.accessSteps?.length?["Como participar:",...e.accessSteps]:[e.access]),"Horário pode mudar; confira a fonte: "+e.source,guide&&"No guia: "+guide+"#evento="+encodeURIComponent(e.id)].filter(Boolean);
   lines.push("BEGIN:VEVENT","UID:"+esc(e.id)+"@estante26.vercel.app","DTSTAMP:"+utc(stamp),"DTSTART:"+utc(start),"DTEND:"+utc(endAt(e)),
    "SUMMARY:"+esc(summary),"LOCATION:"+esc(e.place),"DESCRIPTION:"+esc(notes.join("\n")));
   if(e.source)lines.push("URL:"+e.source);
   lines.push("BEGIN:VALARM","ACTION:DISPLAY","DESCRIPTION:"+esc(summary),"TRIGGER:-PT30M","END:VALARM","END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n")+"\r\n";
 }
 const when=(e)=>[e.date.split("-").slice(1).reverse().join("/"),e.time?e.time.replace(":00","h").replace(":", "h"):"horário não publicado"].join(" · ");
 const ordered=(a,b)=>(a.date??"9999").localeCompare(b.date??"9999")||(a.time||"99:99").localeCompare(b.time||"99:99");
 return {pos,tables,tableLabel,workId,personId,eventId,spDay,spHour,when,ordered,priceKind,startAt,endAt,ics};
})();
if(typeof module!=="undefined")module.exports=Fair;
