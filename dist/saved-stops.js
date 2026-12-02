"use strict";
const SavedStops = (() => {
 function resolve(snapshot, current) {
  if(current) return current;
  return snapshot.outsideGuide ? snapshot : {...snapshot, outsideGuide:true};
 }

 function open({read, write, canonicalId}) {
  let lastRead={}, items={};
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);

  // Before a write, keep the latest selections in other tabs and replay local-only
  // changes (e.g. after quota failure) if the corresponding stored entry is unchanged.
  function sync() {
   try {
    const disk=read();
    if(!disk || typeof disk!=="object" || Array.isArray(disk)) return false;
    // Ignore damaged entries instead of failing on them; the next write drops them.
    for(const [key,item] of Object.entries(disk)) if(!item || typeof item!=="object" || Array.isArray(item)) delete disk[key];
    const next={...disk};
    for(const key of new Set([...Object.keys(lastRead), ...Object.keys(items)])){
     if(same(items[key],lastRead[key]) || !same(disk[key],lastRead[key])) continue;
     if(Object.hasOwn(items,key)) next[key]=items[key];
     else delete next[key];
    }
    lastRead=disk;
    items=next;
    return true;
   }catch{return false;}
  }
  function commit(readable) {
   if(!readable) return false;
   if(same(items,lastRead)) return true;
   try {
    write(items);
    lastRead={...items};
    return true;
   }catch{return false;}
  }
  function refresh(complete, findCurrent) {
   const readable=sync();
   if(!complete) return readable;
   for(const [key,snapshot] of Object.entries(items)){
    items[key]=resolve(snapshot,findCurrent(canonicalId(key)));
   }
   return commit(readable);
  }
  function list() {
   const unique=new Map();
   for(const [key,item] of Object.entries(items)){
    const id=canonicalId(key);
    if(!unique.has(id) || key===id) unique.set(id,item);
   }
   return [...unique.values()];
  }
  function has(id) {
   const wanted=canonicalId(id);
   return Object.keys(items).some(key=>canonicalId(key)===wanted);
  }
  function set(item, selected) {
   const readable=sync();
   const id=canonicalId(item.id);
   if(selected){
    if(!has(id)) items[id]={...item,id};
   }else{
    for(const key of Object.keys(items)) if(canonicalId(key)===id) delete items[key];
   }
   return commit(readable);
  }
  sync();
  return {list,has,set,refresh,sync};
 }
 return {open};
})();
if(typeof module!=="undefined") module.exports=SavedStops;
