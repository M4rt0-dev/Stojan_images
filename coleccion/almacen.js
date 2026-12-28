'use strict';
// Dos destinos independientes. Un fallo de conexión jamás cambia el destino elegido.
const Almacen = (()=>{
 const cfg=window.STOJAN_CONFIG;
 const url=cfg?.url?.trim().replace(/\/+$/,'') || '', key=cfg?.key?.trim() || '';
 const slug=collection.book.slug;
 if(!['taira','mabel','dylan','owen','ruth','levy','cedric','violet'].includes(slug))throw new Error('Álbum desconocido.');
 const cloud=!!(url||key||!cfg), bucket=slug+'-fotos';
 const endpoint='/rest/v1/albumes_personajes?personaje=eq.'+slug;
 const ok=/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url)&&/^sb_publishable_[a-zA-Z0-9_-]+$/.test(key);
 const empty=()=>({revision:0,doc:{cats:[],photos:[],links:{}}});
 const conflict=()=>new Error('El álbum ha cambiado en otra pestaña. Vuelve a abrir el editor para ver la última versión.');
 const filename=p=>p.id+'.'+p.ext;
 let db,session,refreshing,recovery;
 function openDB(){
  if(!db)db=new Promise((resolve,reject)=>{
   const path=location.pathname.replace(/\/index\.html$/,'/');
   const req=indexedDB.open('albumes.v1:'+slug+':'+path,1);
   req.onupgradeneeded=()=>req.result.createObjectStore('album');
   req.onerror=()=>reject(new Error('Activa el almacenamiento de este navegador para editar el álbum.'));
   req.onsuccess=()=>resolve(req.result);
  }).catch(e=>{db=null;throw e});
  return db;
 }
 async function localRead(k){
  const conn=await openDB();
  return new Promise((resolve,reject)=>{
   const req=conn.transaction('album').objectStore('album').get(k);
   req.onsuccess=()=>resolve(req.result);
   req.onerror=()=>reject(req.error);
  });
 }
 async function localWrite(expected,next,entries){
  const conn=await openDB();
  return new Promise((resolve,reject)=>{
   const tx=conn.transaction('album','readwrite'), store=tx.objectStore('album');
   const check=store.get('catalog');
   let error;
   tx.oncomplete=()=>resolve(next);
   tx.onabort=()=>reject(error||new Error('No se pudo guardar. Comprueba el espacio disponible y los permisos del navegador.'));
   check.onsuccess=()=>{
    if((check.result?.revision??0)!==expected){error=conflict();tx.abort();return}
    try{
     for(const {photo,file} of entries)store.add(file,photo.id);
     for(const p of check.result?.doc.photos||[]){
      if(!next.doc.photos.some(a=>a.id===p.id))store.delete(p.id);
     }
     store.put(next,'catalog');
    }catch(e){error=e;tx.abort()}
   };
  });
 }
 async function request(path,{method='GET',body,token,headers={}}={}){
  if(!ok)throw new Error('Revisa la URL del proyecto y la clave publicable de Supabase en config.js.');
  const binary=body instanceof Blob;
  const h={apikey:key,...headers};
  if(token)h.Authorization='Bearer '+token;
  if(body!==undefined)h['Content-Type']=binary?body.type:'application/json';
  let response;
  try{
   response=await fetch(url+path,{method,headers:h,cache:'no-store',redirect:'error',body:binary?body:JSON.stringify(body),signal:AbortSignal.timeout(binary?120000:30000)});
  }catch{throw new Error('No se ha podido confirmar la operación con Supabase. Comprueba tu conexión y vuelve a abrir el editor.')}
  const text=await response.text();
  let data;
  try{data=JSON.parse(text)}catch{data=null}
  if(!response.ok){
   if(response.status===429){
    if(path==='/auth/v1/verify')throw new Error('Demasiados intentos. Espera unos minutos antes de verificar el acceso de nuevo.');
    if(path==='/auth/v1/otp')throw new Error('Supabase ha limitado los envíos. Usa el último correo si sigue sin abrir o espera antes de pedir otro.');
    throw new Error('Demasiadas solicitudes. Vuelve a intentarlo en unos minutos.');
   }
   if(path==='/functions/v1/album-login'){
    if(response.status>=500)throw new Error('El servicio de acceso no está disponible. Vuelve a intentarlo en unos minutos.');
    throw new Error('No se pudo iniciar sesión. Revisa tu usuario y contraseña.');
   }
   if(path==='/auth/v1/user'&&method==='PUT'){
    if(data?.error_code==='same_password')throw new Error('Elige una contraseña distinta de la anterior.');
    if(data?.error_code==='weak_password')throw new Error('Elige una contraseña más fuerte que no hayas utilizado antes.');
    if(response.status===401||response.status===403)throw new Error('La verificación ha caducado. Vuelve a pedir un correo.');
    throw new Error('No se pudo guardar la contraseña. Comprueba los requisitos o vuelve a solicitar el correo.');
   }
   if(path==='/auth/v1/verify'){
    if(data?.error_code==='otp_expired'){
     const msg=body?.token_hash
       ?'El enlace ya no sirve. Si pulsaste «Sign in», el acceso se gastó al abrirlo. Pide otro correo y copia el enlace nuevo sin abrirlo.'
       :'El código ha caducado o ya se usó. Prueba el del último correo o pide otro.';
     throw new Error(msg);
    }
    if(response.status>=500)throw new Error('Supabase no ha podido verificar el acceso. Vuelve a intentarlo más tarde.');
    throw new Error('No se pudo verificar el acceso. Comprueba el correo y usa el enlace completo o el código más reciente.');
   }
   if(path==='/auth/v1/otp')throw new Error('No se pudo enviar el correo. Revisa la cuenta de edición y el servicio de correo de Supabase.');
   if(response.status===401||response.status===403)throw new Error('Acceso denegado. Revisa tu sesión y la configuración de permisos.');
   if(path.startsWith('/storage/')&&method==='DELETE')throw new Error('No se pudo completar el borrado en Supabase.');
   if(path.startsWith('/storage/'))throw new Error('No se pudo subir el archivo. Comprueba su tamaño y los permisos de Storage.');
   throw new Error('Supabase ha devuelto un error ('+response.status+'). Revisa config.js y supabase.sql.');
  }
  return data;
 }
 async function auth(action,body){
  return request('/auth/v1/'+action,{method:'POST',body});
 }
 function token(){
  if(!session)return Promise.reject(new Error('Inicia sesión con la cuenta de edición.'));
  if(session.expires_at>Date.now()/1000+90)return Promise.resolve(session.access_token);
  if(!refreshing)refreshing=auth('token?grant_type=refresh_token',{refresh_token:session.refresh_token})
   .then(s=>{session=s;return s.access_token})
   .catch(()=>{session=null;throw new Error('Sesión caducada. Vuelve a iniciar sesión.')})
   .finally(()=>{refreshing=null});
  return refreshing;
 }
 // Se acepta el enlace oficial sin navegar a su destino ni enviar datos a otros dominios.
 function verificationBody(email,value){
  const raw=value.trim();
  if(/^[0-9]{6,12}$/.test(raw))return {email,token:raw,type:'email'};
  const invalid=new Error('Pega el enlace completo de «Sign in» del correo para este álbum o escribe el código numérico.');
  let link;
  try{link=new URL(raw)}catch{throw invalid}
  if(link.hostname==='localhost'||link.hostname==='127.0.0.1'||link.hash.includes('access_token=')){
   throw new Error('Esa dirección aparece después de abrir el enlace. Pide otro correo y copia la dirección de «Sign in» sin abrirla.');
  }
  if(!ok||link.origin!==url||link.username||link.password||link.pathname!=='/auth/v1/verify'||link.hash)throw invalid;
  const tokens=link.searchParams.getAll('token'),types=link.searchParams.getAll('type');
  if(types.length!==1||!['magiclink','email'].includes(types[0])||tokens.length!==1||
    !/^[a-zA-Z0-9_-]{20,300}$/.test(tokens[0]))throw invalid;
  return {token_hash:tokens[0],type:'email'};
 }
 async function revoke(s){
  if(s?.access_token)await request('/auth/v1/logout?scope=local',{method:'POST',token:s.access_token});
 }
 async function authenticate(email,s,reset){
  if(!s?.access_token)throw new Error('No se pudo iniciar sesión. Vuelve a intentarlo.');
  try{
   if(!s.user?.id||(reset&&s.user.email?.toLowerCase()!==email.trim().toLowerCase()))
    throw new Error('Usa el correo del propietario del álbum.');
   if(reset){
    // Esta consulta solo permite leer la fila del propio editor. Nunca activa la edición.
    const rows=await request('/rest/v1/stojan_editor?select=owner_id',{token:s.access_token});
    if(rows?.length!==1||rows[0].owner_id!==s.user.id)throw new Error('Usa el correo del propietario del álbum.');
    recovery=s;
   }else{
    const allowed=await request('/rest/v1/rpc/stojan_is_editor',{method:'POST',token:s.access_token,body:{}});
    if(allowed!==true)throw new Error('Solo el propietario puede editar este álbum.');
    session=s;
   }
  }catch(e){
   await revoke(s).catch(()=>{});
   throw e;
  }
 }
 async function login(username,password){
  username=username.trim();
  if(!/^[a-zA-Z0-9_]{3,32}$/.test(username)||!password)
   throw new Error('No se pudo iniciar sesión. Revisa tu usuario y contraseña.');
  const result=await request('/functions/v1/album-login',{method:'POST',body:{username,password}});
  return authenticate(null,result,false);
 }
 async function verify(email,value){
  await cancelRecovery();
  return authenticate(email,await auth('verify',verificationBody(email,value)),true);
 }
 async function cancelRecovery(){
  const s=recovery;recovery=null;
  await revoke(s).catch(()=>{});
 }
 async function resetPassword(password){
  if(!recovery)throw new Error('Vuelve a verificar tu correo.');
  if([...password].length<12||!password.trim())throw new Error('Usa al menos 12 caracteres.');
  if(new TextEncoder().encode(password).length>72)throw new Error('La contraseña es demasiado larga. Usa un máximo de 72 bytes.');
  const result=await request('/auth/v1/user',{method:'PUT',token:recovery.access_token,body:{password}});
  if(result?.id!==recovery.user.id)throw new Error('No se ha podido confirmar el cambio. Intenta iniciar sesión.');
  await cancelRecovery();
 }
 async function logout(){
  const s=session;session=null;
  await revoke(s);
 }
 async function read(){
  if(!cloud)return await localRead('catalog')||empty();
  const rows=await request(endpoint+'&select=revision,doc');
  if(rows?.length!==1)throw new Error('No se encontró el álbum. Comprueba que has ejecutado supabase.sql.');
  return rows[0];
 }
 async function write(expected,doc,entries=[],progress=()=>{}){
  const next={revision:expected+1,doc};
  if(!cloud)return localWrite(expected,next,entries);
  // Los nombres son únicos por intento. Nunca se sobrescribe una foto existente.
  const sent=[];
  let committing=false;
  try{
   for(const {photo,file} of entries){
    progress(sent.length+1,entries.length);
    await request('/storage/v1/object/'+bucket+'/'+filename(photo),{method:'POST',token:await token(),body:file});
    sent.push(filename(photo));
   }
   const access=await token();
   committing=true;
   const rows=await request(endpoint+'&revision=eq.'+expected+'&select=revision,doc',
    {method:'PATCH',body:next,token:access,headers:{Prefer:'return=representation'}});
   if(Array.isArray(rows)&&!rows.length){committing=false;throw conflict()}
   if(rows?.[0]?.revision!==next.revision)throw new Error('No se ha podido confirmar el cambio. Recarga el libro antes de repetirlo.');
   return rows[0];
  }catch(e){
   // Ante una respuesta incierta al guardar, nunca borrar imágenes posiblemente publicadas.
   if(!committing&&sent.length)try{
    await request('/storage/v1/object/'+bucket,{method:'DELETE',token:await token(),body:{prefixes:sent}});
   }catch{console.warn('Hay archivos pendientes de revisar en Storage.')}
   throw e;
  }
 }
 // Se puede volver a intentar si se interrumpe la conexión tras actualizar el libro.
 async function discard(files){
  if(!cloud||!files.length)return;
  if(!session)throw new Error('Inicia sesión con la cuenta de edición.');
  for(let i=0;i<files.length;i+=100){
   const current=await read(),prefixes=files.slice(i,i+100);
   if(prefixes.some(f=>!/^p_[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\.(jpg|png|gif|webp)$/.test(f)||
     !current.doc.pendingDeletes?.includes(f)||current.doc.photos.some(p=>filename(p)===f)))
    throw conflict();
   const result=await request('/storage/v1/object/'+bucket,{method:'DELETE',token:await token(),body:{prefixes}});
   // Un reintento puede no devolver objetos si ya se eliminaron.
   const deleted=new Set(Array.isArray(result)?result.map(row=>row.name):[]);
   for(const name of prefixes)if(!deleted.has(name)){
    const check=await request('/storage/v1/object/list/'+bucket,{method:'POST',token:await token(),
      body:{prefix:'',search:name,limit:10,offset:0}});
    if(!Array.isArray(check)||check.some(row=>row.name===name))throw new Error('El archivo aún está en Supabase.');
   }
  }
 }
 const publicURL=p=>url+'/storage/v1/object/public/'+bucket+'/'+filename(p);
 async function blob(p){
  if(!cloud){
   const b=await localRead(p.id);
   if(!b)throw new Error('Falta el archivo local de la foto.');
   return b;
  }
  const r=await fetch(publicURL(p),{signal:AbortSignal.timeout(120000)});
  if(!r.ok)throw new Error('No se pudo descargar la foto.');
  return r.blob();
 }
 return {cloud,empty,read,write,discard,blob,publicURL,login,verify,resetPassword,cancelRecovery,logout,canEdit:()=>!cloud||!!session,
  send:email=>auth('otp',{email,create_user:false})};
})();
