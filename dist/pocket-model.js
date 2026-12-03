"use strict";
const Pocket = (() => {
 const F=typeof module!=="undefined"?require("./fair-model.js"):Fair;
 const entrance="entrada", startPoint=[2105,437], central=[47,254,450,550,762,965,1070,1143,1252,1460,1656,1755,1968,2170];
 const xy=k=>k===entrance?startPoint:F.pos[k];
 function anchor(k){
  const [x,y]=xy(k);
  if(k===entrance)return [x,389];
  if(k[0]==="C")return [x<500?451:550,250];
  if(k[0]==="L")return [x<1705?1656:1755,250];
  return [x,y<179?115:y<267?250:y<325?250:389];
 }
 function leg(a,b){
  if(a===b)return {points:[xy(a)],length:0};
  const from=xy(a),to=xy(b),aa=anchor(a),bb=anchor(b);
  const xs=aa[1]===bb[1]?null:[...central].sort((x,y)=>Math.abs(x-aa[0])+Math.abs(x-bb[0])-Math.abs(y-aa[0])-Math.abs(y-bb[0]))[0];
  const mid=xs==null?[]:[[xs,aa[1]],[xs,bb[1]]];
  const points=[from,aa,...mid,bb,to];
  return {points,length:points.slice(1).reduce((s,[x,y],i)=>s+Math.abs(x-points[i][0])+Math.abs(y-points[i][1]),0)};
 }
 // Keep a double table as one destination while retaining its printed range.
 function destinations(selection){
  if(!Array.isArray(selection))return [];
  const groups=[];
  for(const raw of selection){
   const codes=F.tables(raw);
   if(!codes.length)continue;
   const overlap=groups.filter(group=>group.some(k=>codes.includes(k)));
   if(!overlap.length){groups.push(codes);continue;}
   const first=groups.indexOf(overlap[0]);
   const merged=[...new Set([...codes,...overlap.flat()])].sort();
   for(const group of overlap)groups.splice(groups.indexOf(group),1);
   groups.splice(first,0,merged);
  }
  return groups.map(F.tableLabel);
 }
 function restoreRoute(saved){
  const choices=destinations(saved?.choices), start=saved?.start===entrance||F.pos[saved?.start]?saved.start:entrance;
  // Mesas já visitadas quando a rota foi traçada ficam fora do percurso guardado.
  const skip=destinations(saved?.skip);
  const pending=choices.filter(c=>!skip.includes(c));
  const result=saved?.optimized?plan(start,pending):null;
  return {choices,start,skip,result:result?.stops.length?result:null};
 }
 function plan(start,selection){
  if(!xy(start))start=entrance;
  const groups=destinations(selection).map(k=>F.tables(k));
  const stops=groups.filter(codes=>!codes.includes(start)).map(codes=>codes[0]);
  const n=stops.length, costs=stops.map(a=>stops.map(b=>leg(a,b).length)), first=stops.map(a=>leg(start,a).length);
  const measure=order=>order.reduce((s,j,i)=>s+(i?costs[order[i-1]][j]:first[j]),0);
  let order=[];
  if(n&&n<=12){
   const full=(1<<n)-1, prev=new Int16Array((full+1)*n).fill(-1), score=new Float64Array((full+1)*n).fill(Infinity);
   for(let j=0;j<n;j++)score[(1<<j)*n+j]=first[j];
   for(let mask=1;mask<=full;mask++)for(let i=0;i<n;i++)if((mask&(1<<i))&&Number.isFinite(score[mask*n+i]))for(let j=0;j<n;j++)if(!(mask&(1<<j))){
    const idx=(mask|(1<<j))*n+j, value=score[mask*n+i]+costs[i][j];
    if(value<score[idx]){score[idx]=value;prev[idx]=i;}
   }
   let end=0;for(let j=1;j<n;j++)if(score[full*n+j]<score[full*n+end])end=j;
   for(let mask=full;end>=0;){order.push(end);const p=prev[mask*n+end];mask^=1<<end;end=p;}
   order.reverse();
  }else if(n){
   const left=new Set(stops.map((_,i)=>i));
   while(left.size){
    const last=order.at(-1), dist=last===undefined?first:costs[last];
    const next=[...left].reduce((a,b)=>dist[a]<=dist[b]?a:b);
    order.push(next);left.delete(next);
   }
   for(let pass=0;pass<4;pass++){
    let changed=false;
    for(let i=0;i<n-1;i++)for(let j=i+1;j<n;j++){
     const a=order[i],b=order[j], preceding=i?costs[order[i-1]]:first,next=order[j+1];
     const gain=preceding[a]-preceding[b]+(next===undefined?0:costs[b][next]-costs[a][next]);
     if(gain>1e-6){order.splice(i,j-i+1,...order.slice(i,j+1).reverse());changed=true;}
    }
    if(!changed)break;
   }
  }
  const original=stops.map((_,i)=>i);if(measure(order)>measure(original))order=original;
  return {start,stops:order.map(i=>stops[i]),length:measure(order),baseline:measure(original),exact:n<=12};
 }
 const minutes=(t)=>/^\d\d:\d\d$/.test(t??"")?Number(t.slice(0,2))*60+Number(t.slice(3)):null;
 function conflicts(events){
  const timed=events.filter(e=>e.date&&minutes(e.time)!==null);
  const out=[];
  for(let i=0;i<timed.length;i++)for(let j=i+1;j<timed.length;j++){
   const a=timed[i],b=timed[j];if(a.date!==b.date)continue;
   const x=minutes(a.time),y=minutes(b.time),ex=minutes(a.end),ey=minutes(b.end);
   if(x===y||(x<y&&ex!==null&&y<ex)||(y<x&&ey!==null&&x<ey))out.push([a,b]);
  }
  return out;
 }
 function cents(value){
  const raw=String(value??"").trim();if(raw==="")return null;
  const fmt=raw.includes(",")?raw.replace(/\./g,"").replace(",","."):raw;
  if(!/^\d{1,7}(?:\.\d{1,2})?$/.test(fmt))return undefined;
  return Math.round(Number(fmt)*100);
 }
 // Lista de paradas num fragmento de link: tipos abreviados, ids separados por vírgula.
 const kinds=[["obra:","o:"],["artista:","a:"],["evento:","e:"]];
 function packList(ids){
  const out=[];
  for(const id of new Set(ids)){
   const kind=kinds.find(([long])=>String(id).startsWith(long));
   if(kind)out.push(encodeURIComponent(kind[1]+id.slice(kind[0].length)).replace(/%20/g,"+").replace(/%3A/g,":").replace(/%7C/g,"|"));
  }
  return out.join(",");
 }
 function unpackList(raw){
  const ids=[];
  for(const part of String(raw??"").split(",")){
   let value;
   try{value=decodeURIComponent(part.replace(/\+/g,"%20"));}catch{continue;}
   const kind=kinds.find(([,short])=>value.startsWith(short));
   if(!kind||value.length<=kind[1].length||value.length>300)continue;
   ids.push(kind[0]+value.slice(kind[1].length));
  }
  return [...new Set(ids)].slice(0,200);
 }
 const url=(base,kind,id)=>{const u=new URL(base);u.search="";u.hash=kind+"="+encodeURIComponent(id);return u.href;};

 // "Meu dia": sessões salvas do dia na hora marcada e, até a próxima delas, as mesas salvas na ordem da rota.
 // A malha é esquemática: não estima minutos de caminhada; só sugere sair com uma folga fixa antes da sessão.
 const lead=15*60*1000;
 function dayPlan({now=Date.now(),day=F.spDay(new Date(now)),sessions=[],places=[],start=entrance}={}){
  const todays=sessions.filter(s=>s.date===day);
  const timed=todays.filter(s=>F.startAt(s)!==null).sort(F.ordered);
  const live=timed.filter(s=>F.startAt(s)<=now&&F.endAt(s)>now);
  const coming=timed.filter(s=>F.startAt(s)>now).map(s=>({session:s,leaveAt:Math.max(now,F.startAt(s)-lead)}));
  const past=timed.filter(s=>F.endAt(s)<=now);
  const untimed=todays.filter(s=>F.startAt(s)===null);
  // Pulseira: o aviso vale para hoje e para os próximos dias, enquanto a sessão não começou.
  const wristbands=sessions.filter(s=>s.accessKind==="pulseira"&&s.date>=day&&(F.startAt(s)??Infinity)>now).sort(F.ordered);
  const pending=places.filter(p=>!p.visited);
  const tablesOf=p=>(p.tables??[p.table]).filter(Boolean).flatMap(t=>F.tables(t));
  const placed=pending.filter(p=>tablesOf(p).length),unplaced=pending.filter(p=>!tablesOf(p).length);
  const route=plan(start,placed.map(p=>(p.tables??[p.table]).filter(Boolean)[0]));
  const used=new Set();
  const stops=[];
  for(const code of route.stops){
   const group=F.tables(destinations(placed.map(p=>(p.tables??[p.table]).filter(Boolean)[0])).find(label=>F.tables(label).includes(code))??code);
   const items=placed.filter(p=>!used.has(p)&&tablesOf(p).some(k=>group.includes(k)));
   for(const p of items)used.add(p);
   if(items.length)stops.push({table:F.tableLabel(group),items});
  }
  // Partida já é uma das mesas: ela abre a lista.
  const here=placed.filter(p=>!used.has(p));
  if(here.length)stops.unshift({table:F.tableLabel(tablesOf(here[0])),items:here});
  const next=coming[0]??null;
  return {live,window:{until:next?next.leaveAt:null,next:next?.session??null,stops},coming,untimed,unplaced,past,wristbands,
   empty:!timed.length&&!untimed.length&&!pending.length};
 }
 return {dayPlan,entrance,xy,leg,plan,destinations,restoreRoute,conflicts,cents,url,packList,unpackList};
})();
if(typeof module!=="undefined")module.exports=Pocket;
