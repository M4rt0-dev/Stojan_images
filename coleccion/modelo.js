'use strict';
const Album=(()=>{
 const original=collection.chapters.map((name,i)=>({id:'b'+i,name}));
 const extra={id:'mine',name:'Mis fotos'};
 const clean=s=>s.trim().replace(/\s+/g,' ');
 const norm=s=>clean(s).normalize('NFC').toLocaleLowerCase('es');
 const uuid=prefix=>prefix+'_'+crypto.randomUUID();
 const categories=doc=>[...original,extra,...doc.cats];
 function nameOf(doc,value,except){
  const name=clean(value);
  if(!name||name.length>42)throw new Error('Escribe un nombre de entre 1 y 42 caracteres.');
  if(['todas','todas las fotos'].includes(norm(name))||categories(doc).some(c=>c.id!==except&&norm(c.name)===norm(name)))
   throw new Error('Ya existe una categoría con ese nombre. Elige otro.');
  return name;
 }
 function create(doc,value){
  const id=uuid('c'), name=nameOf(doc,value);
  doc.cats.push({id,name});return id;
 }
 function rename(doc,id,value){
  const cat=doc.cats.find(c=>c.id===id);
  if(!cat)throw new Error('Solo se pueden renombrar las categorías que has creado.');
  cat.name=nameOf(doc,value,id);
 }
 function validate(state){
  const {revision,doc}=state;
  const fail=()=>{throw new Error('El catálogo guardado no es válido. Revisa los datos antes de editar.')};
  if(!Number.isSafeInteger(revision)||revision<0||!doc||!Array.isArray(doc.cats)||!Array.isArray(doc.photos)||!doc.links||Array.isArray(doc.links)||typeof doc.links!=='object')fail();
  const removed=doc.removed??[],pending=doc.pendingDeletes??[];
  if(!Array.isArray(removed)||new Set(removed).size!==removed.length||
     removed.some(id=>!Number.isSafeInteger(id)||!Object.hasOwn(collection.item,id)))fail();
  if(!Array.isArray(pending)||new Set(pending).size!==pending.length||
     pending.some(f=>typeof f!=='string'||!/^p_[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\.(jpg|png|gif|webp)$/.test(f)))fail();
  const omitted=new Set(removed);
  const ids=new Set(collection.all.filter(id=>!omitted.has(id)).map(String)), cats=new Set(original.slice(1).map(c=>c.id).concat('mine'));
  for(const c of doc.cats){
   if(!/^c_[a-f0-9-]{36}$/.test(c.id)||cats.has(c.id)||typeof c.name!=='string'||!clean(c.name)||c.name.length>42)fail();
   cats.add(c.id);
  }
  for(const a of doc.photos){
   if(!/^p_[a-f0-9-]{36}$/.test(a.id)||ids.has(a.id)||!['jpg','png','gif','webp'].includes(a.ext)||
    typeof a.title!=='string'||!a.title.trim()||a.title.length>70||
    !Number.isSafeInteger(a.w)||!Number.isSafeInteger(a.h)||a.w<1||a.h<1)fail();
   ids.add(a.id);
  }
  if(pending.some(f=>ids.has(f.split('.')[0])))fail();
  for(const [id,list] of Object.entries(doc.links))
   if(!ids.has(id)||!Array.isArray(list)||list.some(k=>!cats.has(k))||new Set(list).size!==list.length)fail();
  return state;
 }
 function has(doc,id,cat){
  return (collection.item[id]&&'b'+collection.item[id].sec===cat)||
    (doc.links[id]?.includes(cat)??false);
 }
 function add(doc,ids,cat){
  if(!categories(doc).slice(1).some(c=>c.id===cat))throw new Error('Elige una categoría de destino.');
  let count=0;
  for(const id of ids){
   if(has(doc,id,cat))continue;
   (doc.links[id]??=[]).push(cat);count++;
  }
  if(!count)throw new Error('Las fotos que has elegido ya están en esta categoría.');
  return count;
 }
 // Las referencias se retiran antes de borrar archivos para no dejar fotos rotas.
 function remove(doc,ids,cloud){
  const wanted=new Set(ids),uploaded=doc.photos.filter(p=>wanted.has(p.id));
  const originals=collection.all.filter(id=>wanted.has(id)&&!doc.removed?.includes(id));
  if(!wanted.size||wanted.size!==uploaded.length+originals.length)
   throw new Error('Alguna imagen ya no está en este libro. Vuelve a abrir el editor.');
  doc.photos=doc.photos.filter(p=>!wanted.has(p.id));
  if(originals.length)doc.removed=[...(doc.removed||[]),...originals];
  for(const id of wanted)delete doc.links[id];
  const files=uploaded.map(p=>p.id+'.'+p.ext);
  if(cloud&&files.length)doc.pendingDeletes=[...(doc.pendingDeletes||[]),...files];
  return files;
 }
 function derive(doc){
  const cats=categories(doc), keys=cats.map(c=>c.id), chapters=cats.map(c=>c.name);
  const removed=new Set(doc.removed||[]),item={},pieces=[];
  const originalIds=collection.all.filter(id=>!removed.has(id)),all=[...originalIds];
  // Si desaparece la primera versión, promocionar la siguiente en la misma página.
  for(const id of originalIds){
   const a=collection.item[id],group=a.group.filter(v=>!removed.has(v));
   item[id]={...a,group,base:group[0],ver:group.indexOf(id)+1};
  }
  const spreads=collection.pieces.map(p=>({...p,ids:p.ids.flatMap(base=>{
   const live=collection.item[base].group.find(id=>!removed.has(id));
   return live===undefined?[]:[live];
  })})).filter(p=>p.ids.length);
  for(const a of doc.photos){
   const sec=keys.indexOf(doc.links[a.id]?.[0]||'mine');
   item[a.id]={id:a.id,w:a.w,h:a.h,title:a.title,ext:a.ext,base:a.id,group:[a.id],ver:1,sec};
   all.push(a.id);
  }
  const sections=cats.map(({id:key},c)=>{
   const native=originalIds.filter(x=>item[x].sec===c);
   pieces.push(...spreads.filter(p=>p.c===c));
   const added=all.filter(id=>!native.includes(id)&&(doc.links[id]?.includes(key)||(!doc.links[id]?.length&&item[id].id&&key==='mine')));
   for(const id of added){
    const prev=pieces.at(-1),first=prev?.ids[0];
    if(prev?.extra&&prev.c===c&&prev.ids.length===1&&item[first].w<=item[first].h&&item[id].w<=item[id].h)
     prev.ids.push(id);
    else pieces.push({c,ids:[id],extra:true});
   }
   return native.concat(added);
  });
  return {all,item,pieces,chapters,keys,sections};
 }
 return {derive,create,rename,clean,uuid,validate,has,add,remove};
})();

// Paquetes originales cargados bajo demanda. Solo se ejecutan rutas del catálogo integrado.
const StojanAssets=(()=>{
 const packs=new Map(), ready=new Map(), cache=new Map();
 function register(name,data){
  if(ready.has(name))ready.get(name)(data);
 }
 function pack(name){
  if(!/^(hi|lo)-[0-9]+$/.test(name))throw new Error('Paquete desconocido.');
  if(!packs.has(name))packs.set(name,new Promise((resolve,reject)=>{
   const script=document.createElement('script');
   ready.set(name,data=>{ready.delete(name);resolve(data)});
   script.src='../datos/'+name+'.js';
   script.onload=script.onerror=()=>{
    if(ready.delete(name)){
     packs.delete(name);reject(new Error('Falta el paquete '+name+'.js. Comprueba la carpeta datos.'));
    }
    script.remove();
   };
   document.head.append(script);
  }));
  return packs.get(name);
 }
 async function blob(id,type='hi'){
  const base=collection.item[id];
  if(!base)return Almacen.blob(item[id]);
  const s=(await pack(base[type]))[id];
  let bytes;
  if(Uint8Array.fromBase64)bytes=Uint8Array.fromBase64(s);
  else{
   const raw=atob(s);
   bytes=new Uint8Array(raw.length);
   for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
  }
  return new Blob([bytes],{type:'image/webp'});
 }
 function uri(id,type='hi'){
  const k=collection.item[id]?type+id:id;
  if(!cache.has(k))cache.set(k,blob(id,type).then(b=>URL.createObjectURL(b)).catch(e=>{cache.delete(k);throw e}));
  return cache.get(k);
 }
 function paint(im,id,type='hi'){
  const stamp=String(id);im.dataset.photo=stamp;
  const failed=()=>{if(im.dataset.photo===stamp){im.alt='Imagen no disponible. Revisa la conexión o la carpeta datos.';im.classList.add('missing')}};
  im.onerror=failed;
  if(!collection.item[id]&&Almacen.cloud){im.src=Almacen.publicURL(item[id]);return}
  uri(id,type).then(u=>{if(im.dataset.photo===stamp)im.src=u}).catch(failed);
 }
 function release(id){
  for(const k of [id,'hi'+id,'lo'+id]){
   const u=cache.get(k);
   cache.delete(k);
   if(u)u.then(url=>URL.revokeObjectURL(url)).catch(()=>{});
  }
 }
 return {register,blob,uri,paint,release};
})();
