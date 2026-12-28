'use strict';
// Cada ilustración de portada pertenece solo a la edición de ese personaje.
(()=>{
 const cfg=window.STOJAN_CONFIG;
 if(!cfg?.url||!cfg.key)return;
 const cards=[...document.querySelectorAll('a[data-character]')];
 async function covers(table){
  const first=table==='stojan_album';
  const response=await fetch(cfg.url+'/rest/v1/'+table+'?select='+(first?'':'personaje,')+'removed:doc->removed',{
   headers:{apikey:cfg.key},cache:'no-store',signal:AbortSignal.timeout(12000)
  });
  if(!response.ok)return;
  for(const row of await response.json()){
   const card=cards.find(a=>a.dataset.character===(first?'stojan':row.personaje));
   if(card)card.querySelector('.volume-cover').classList.toggle('retired',
    Array.isArray(row.removed)&&row.removed.includes(Number(card.dataset.cover)));
  }
 }
 function update(){for(const table of ['stojan_album','albumes_personajes'])covers(table).catch(()=>{})}
 update();window.addEventListener('pageshow',e=>{if(e.persisted)update()});
})();
