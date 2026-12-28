'use strict';
const editor=$('editor'), qfiles=[], picked=new Set();
let tab='upload', busy=false, fetchVersion=0, visible=[], email='', destination='mine';

let reviewing=false, directDelete=false, albumReady=false;

function message(text='',err=false){
 $('edMsg').hidden=!text;
 $('edMsg').textContent=text;
 $('edMsg').classList.toggle('error',err);
}
async function task(work){
 if(busy)return;
 busy=true;message();
 editor.setAttribute('aria-busy','true');
 $('edBody').inert=true;$('edFooter').inert=true;$('logout').disabled=true;$('leaveEditor').disabled=true;
 try{await work()}
 catch(e){
  message(e.message||'No se pudo completar la operación.',true);
  if(!Almacen.canEdit())showWorkspace();
 }
 finally{
  busy=false;
  editor.setAttribute('aria-busy','false');
  $('edBody').inert=false;$('edFooter').inert=false;$('logout').disabled=false;$('leaveEditor').disabled=false;
 }
}
function refreshCount(){
 const uploading=tab==='upload',n=uploading?qfiles.length:picked.size;
 $('picked').textContent=n+(n===1?' foto':' fotos');
 $('commit').disabled=!n;
 $('commit').classList.toggle('danger',tab==='remove');
 if(tab==='remove'){
  $('commit').textContent=reviewing?(n===1?'Eliminar imagen':'Eliminar '+n+' imágenes'):'Revisar selección';
  return;
 }
 $('commit').textContent=uploading?(Almacen.cloud?'Publicar en el libro':'Guardar en el libro'):'Añadir a la categoría';
}
function options(){
 const dst=$('target'),src=$('source'),previous=src.value;
 dst.replaceChildren();src.replaceChildren(new Option('Todas las fotos','*'),new Option('Solo subidas','+'));
 chapters.forEach((v,i)=>{
  if(i)dst.add(new Option(v,keys[i]));
  src.add(new Option(v,keys[i]));
 });
 dst.value=keys.includes(destination)&&destination!=='b0'?destination:'mine';
 destination=dst.value;
 src.value=keys.includes(previous)||previous==='+'?previous:'*';
}
function switchTab(which){
 if((tab==='remove')!==(which==='remove'))picked.clear();
 reviewing=false;$('deleteReview').hidden=true;$('deletePreview').replaceChildren();
 $('switcher').hidden=false;$('cancelDelete').hidden=true;$('picked').hidden=false;
 tab=which;
 $('editTitle').textContent=tab==='remove'?'Eliminar imágenes':'Editar el álbum';
 for(const [key,btn,pane] of [['upload','tabUpload','uploadPane'],['book','tabBook','bookPane'],['cats','tabCats','catsPane']]){
  $(btn).setAttribute('aria-pressed',String(tab===key));$(pane).hidden=tab!==key;
 }
 $('tabDelete').setAttribute('aria-pressed',String(tab==='remove'));
 $('bookPane').hidden=tab!=='book'&&tab!=='remove';
 $('pickerHelp').textContent=tab==='remove'?'Selecciona las imágenes que quieres quitar de todo el álbum. Podrás revisarlas antes de confirmar.':'Elige las imágenes que quieras añadir. Conservarán sus categorías actuales.';
 $('pendingBox').hidden=!state.doc.pendingDeletes?.length;
 $('destination').hidden=tab==='cats'||tab==='remove';$('edFooter').hidden=tab==='cats'||!Almacen.canEdit();
 if(tab==='cats')listCats();
 if(tab==='book'||tab==='remove')drawPicker();
 if(tab==='upload')drawQueue();
 refreshCount();$('edBody').scrollTop=0;message();
}
function showWorkspace(){
 const edit=Almacen.canEdit();
 $('mode').textContent=Almacen.cloud?
  (edit?'Publicación activa · Las fotos y sus datos serán públicos.':'Álbum público · Solo el propietario puede editar.'):
  'Modo local · Los cambios solo se guardan en este navegador. Para compartirlos, configura Supabase.';
 $('connect').hidden=edit;$('workspace').hidden=!edit;
 $('logout').hidden=!Almacen.cloud||!edit;
 $('edFooter').hidden=true;
 if(edit){
  options();switchTab(tab);
  if(directDelete&&tab==='remove'){
   directDelete=false;
   if(picked.size)reviewDelete();
   else message('La imagen ya no está en el álbum.',true);
  }
 }
}
async function loadAlbum(inside=false){
 const v=++fetchVersion;
 const next=Album.validate(await Almacen.read());
 if(v!==fetchVersion)return;
 if(!inside&&(editor.open||index.open||viewer.open||($('zip').disabled&&all.length)))return;
 if(!albumReady||next.revision!==state.revision)refreshBook(next);
 albumReady=true;$('app').inert=false;$('loading').hidden=true;
}
async function openEditor(which='upload',key,id){
 if(!albumReady||editor.open||busy||($('zip').disabled&&all.length))return;
 reviewing=false;directDelete=which==='remove'&&id!==undefined;
 $('editTitle').textContent=which==='remove'?'Eliminar imágenes':'Editar el álbum';
 tab=which;destination=key||(pages[at]?.c?keys[pages[at].c]:'mine');
 picked.clear();if(id!==undefined)picked.add(id);
 if(id!==undefined&&Album.has(state.doc,id,destination))
  destination=keys.slice(1).reverse().find(k=>!Album.has(state.doc,id,k))||'mine';
 $('edFooter').hidden=$('workspace').hidden=$('connect').hidden=$('logout').hidden=true;
 $('mode').textContent='Abriendo el álbum…';
 $('quickForm').hidden=true;$('newCat').setAttribute('aria-expanded','false');
 $('quickName').value=$('catName').value=$('search').value=$('code').value='';
 $('source').value='*';loginStep('login');
 editor.showModal();
 await task(async()=>{
  await loadAlbum(true);
  showWorkspace();
 });
 if($('workspace').hidden&&$('connect').hidden)$('mode').textContent='No se ha podido abrir el editor. Vuelve a intentarlo.';
}
function clearQueue(){
 for(const entry of qfiles)URL.revokeObjectURL(entry.preview);
 qfiles.length=0;$('queue').replaceChildren();$('files').value='';
}
function finish(){
 reviewing=directDelete=false;$('deletePreview').replaceChildren();
 clearInterval(retryTimer);clearQueue();picked.clear();$('picker').replaceChildren();
 clearCredentials();Almacen.cancelRecovery();
 email=$('mail').value=$('loginEmail').value=$('resetEmail').value='';
 editor.close();
}
editor.oncancel=e=>{e.preventDefault();if(!busy)finish()};
$('leaveEditor').onclick=()=>{if(!busy)finish()};
$('upload').onclick=()=>openEditor('upload');
$('manage').onclick=()=>openEditor('cats');
$('fromIndex').onclick=()=>{
 if($('zip').disabled&&all.length)return;
 const key=keys[filter];index.close();return openEditor('cats',key);
};
$('categorizeOne').onclick=()=>{
 const id=all[light];skipReturn=true;viewer.close();return openEditor('book',null,id);
};
$('deleteOne').onclick=()=>{
 if(!viewer.open||busy)return;
 const id=all[light];
 if(!item[id])return;
 skipReturn=true;viewer.close();return openEditor('remove',null,id);
};
$('tabDelete').onclick=()=>switchTab('remove');
$('tabUpload').onclick=()=>switchTab('upload');
$('tabBook').onclick=()=>switchTab('book');
$('tabCats').onclick=()=>switchTab('cats');
$('target').onchange=()=>{
 destination=$('target').value;
 if(tab==='book')drawPicker();message();
};
$('newCat').onclick=()=>{
 const form=$('quickForm');form.hidden=!form.hidden;
 $('newCat').setAttribute('aria-expanded',String(!form.hidden));if(!form.hidden)$('quickName').focus();
};
let lastRecipient='',retryAt=0,retryTimer;
function updateRetry(){
 const destination=$('mail').value.trim().toLowerCase();
 const seconds=destination===lastRecipient?Math.max(0,Math.ceil((retryAt-Date.now())/1000)):0;
 $('sendAccess').disabled=$('resend').disabled=seconds>0;
 $('sendAccess').textContent=seconds?'Nuevo correo en '+seconds+' s':'Enviar correo de acceso';
 $('resend').textContent=seconds?'Reenviar en '+seconds+' s':'Pedir otro correo';
 if(Date.now()>=retryAt)clearInterval(retryTimer);
}
function clearCredentials(){
 $('code').value=$('newPassword').value=$('confirmPassword').value=$('loginPassword').value='';
}
function loginStep(step){
 clearCredentials();
 $('accessTitle').textContent={login:'Acceso de edición',mail:'Cambiar o recuperar contraseña',code:'Verifica tu correo',reset:'Nueva contraseña'}[step];
 $('loginForm').hidden=step!=='login';
 $('mailForm').hidden=$('mailHint').hidden=step!=='mail';
 $('codeForm').hidden=step!=='code';
 $('resetForm').hidden=step!=='reset';
 $('backLogin').hidden=step==='login';
 $('edBody').scrollTop=0;
 clearInterval(retryTimer);updateRetry();
 if((step==='mail'||step==='code')&&Date.now()<retryAt)retryTimer=setInterval(updateRetry,1000);
}
$('loginForm').onsubmit=e=>{
 e.preventDefault();
 return task(async()=>{
  email=$('loginEmail').value.trim();
  message('Comprobando el acceso…');
  const attempt=Almacen.login(email,$('loginPassword').value);
  clearCredentials();
  await attempt;
  try{await loadAlbum(true)}catch(error){await Almacen.logout().catch(()=>{});throw error}
  showWorkspace();
 });
};
$('recover').onclick=()=>{
 $('mail').value=$('loginEmail').value.trim();loginStep('mail');message();$('mail').focus();
};
$('backLogin').onclick=()=>{
 Almacen.cancelRecovery();
 $('loginEmail').value=$('mail').value.trim();loginStep('login');message();$('loginEmail').focus();
};
function sendLogin(){
 if(busy||!$('mail').reportValidity())return;
 updateRetry();if($('sendAccess').disabled)return;
 return task(async()=>{
  email=$('mail').value.trim();
  message('Enviando el correo de acceso…');
  await Almacen.send(email);
  lastRecipient=email.toLowerCase();retryAt=Date.now()+60000;
  loginStep('code');
  message('Correo enviado a '+email+'. Usa solo el más reciente.');
 });
}
$('mail').oninput=updateRetry;
$('mailForm').onsubmit=e=>{e.preventDefault();return sendLogin()};
$('resend').onclick=sendLogin;
$('useExisting').onclick=()=>{
 if(!$('mail').reportValidity())return;
 email=$('mail').value.trim();loginStep('code');message();$('code').focus();
};
$('another').onclick=()=>{loginStep('mail');message();$('mail').focus()};
$('codeForm').onsubmit=e=>{
 e.preventDefault();
 return task(async()=>{
  const value=$('code').value.trim();$('code').value='';
  message('Verificando tu correo…');await Almacen.verify(email,value);
  $('resetEmail').value=email;loginStep('reset');message();
 });
};
$('resetForm').onsubmit=e=>{
 e.preventDefault();
 return task(async()=>{
  if($('newPassword').value!==$('confirmPassword').value){
   clearCredentials();throw new Error('Las contraseñas no coinciden. Escríbelas de nuevo.');
  }
  message('Guardando la contraseña…');
  const update=Almacen.resetPassword($('newPassword').value);
  clearCredentials();await update;
  $('loginEmail').value=email;loginStep('login');
  message('Contraseña guardada para los siete álbumes. Inicia sesión con ella.');
 });
};
$('logout').onclick=()=>task(async()=>{
 try{await Almacen.logout()}finally{finish();notify('Sesión de edición cerrada en este dispositivo.')}
});
async function publish(doc,entries=[]){
 const expected=state.revision;
 Album.validate({revision:expected+1,doc});
 ++fetchVersion;
 const next=await Almacen.write(expected,doc,entries,(i,n)=>message('Subiendo foto '+i+' de '+n+'…'));
 refreshBook(next);
}
async function addCategory(input){
 const doc=structuredClone(state.doc);
 const key=Album.create(doc,input.value);
 await publish(doc);destination=key;input.value='';
 $('quickForm').hidden=true;$('newCat').setAttribute('aria-expanded','false');
 options();switchTab(tab);message('Categoría creada · '+chapters[keys.indexOf(key)]);
}
for(const [form,field] of [['quickForm','quickName'],['catForm','catName']]){
 $(form).onsubmit=e=>{e.preventDefault();task(()=>addCategory($(field)))};
}
function action(text,fn,c='minor'){
 const b=node('button',c);b.type='button';b.textContent=text;b.onclick=fn;return b;
}
function listCats(){
 const list=$('catList');list.replaceChildren();
 const custom=state.doc.cats.map(c=>keys.indexOf(c.id));
 for(const [label,indices] of [['Mis categorías',custom],['Categorías del libro',keys.map((k,i)=>i).filter(i=>i&&!custom.includes(i))]]){
  if(!indices.length)continue;
  const h=node('h3');h.textContent=label;list.append(h);
  for(const i of indices){
   const key=keys[i],row=node('div','cat-row'),buttons=node('div','cat-buttons'),name=node('div','cat-name');
   const title=node('strong'),meta=node('span');title.textContent=chapters[i];meta.textContent=sections[i].length+(sections[i].length===1?' foto':' fotos');
   name.append(title,meta);row.append(name,buttons);
   function go(which){destination=key;options();switchTab(which)}
   if(custom.includes(i))buttons.append(action('Renombrar',()=>{
    const input=node('input');input.value=chapters[i];input.maxLength=42;input.setAttribute('aria-label','Nuevo nombre');
    name.replaceChildren(input);buttons.replaceChildren(action('Cancelar',listCats),action('Guardar',()=>task(async()=>{
     const doc=structuredClone(state.doc);
     Album.rename(doc,key,input.value);await publish(doc);options();listCats();message('Nombre actualizado.');
    }),'action'));input.focus();input.select();
   }));
   if(sections[i].length)buttons.append(action('Ver',()=>{finish();openIndex(i)}));
   buttons.append(action('Del libro',()=>go('book'),'action'),action('Subir',()=>go('upload'),'action'));
   list.append(row);
  }
 }
}
function drawPicker(){
 const box=$('picker'),source=$('source').value;
 const normalized=s=>s.toLocaleLowerCase('es').normalize('NFD').replace(/[\u0300-\u036f]/g,'');
 const search=normalized($('search').value.trim());
 const pool=source==='*'?all:source==='+'?state.doc.photos.map(a=>a.id):sections[keys.indexOf(source)]||[];
 for(const id of picked)if(!item[id]||(tab!=='remove'&&Album.has(state.doc,id,destination)))picked.delete(id);
 visible=[];box.replaceChildren();
 for(const id of pool){
  const name=titleOf(id);
  if(!normalized(name).includes(search))continue;
  const done=tab!=='remove'&&Album.has(state.doc,id,destination);
  if(!done)visible.push(id);
  const el=node('label','pick'+(done?' assigned':'')),check=node('input'),im=new Image(),caption=node('span');
  check.type='checkbox';check.checked=done||picked.has(id);check.disabled=done;
  check.onchange=()=>{if(check.checked)picked.add(id);else picked.delete(id);refreshCount()};
  im.alt='';im.loading='lazy';im.decoding='async';StojanAssets.paint(im,id,'lo');
  caption.textContent=name+(done?' · Ya está aquí':'');el.append(check,im,caption);box.append(el);
 }
 if(!box.children.length)box.textContent=all.length?'Sin resultados.':'Este álbum aún no tiene fotos.';
 refreshCount();
}
$('source').onchange=drawPicker;$('search').oninput=drawPicker;
$('selectAll').onclick=()=>{for(const id of visible)picked.add(id);drawPicker()};
$('unselect').onclick=()=>{picked.clear();drawPicker()};

function drawQueue(){
 const list=$('queue');list.replaceChildren();
 qfiles.forEach((entry,i)=>{
  const row=node('div','queued'),input=node('input'),img=new Image();
  img.src=entry.preview;img.alt='';
  input.value=entry.title;input.maxLength=70;input.placeholder='Título de la foto';
  input.setAttribute('aria-label','Título de la foto '+(i+1));input.oninput=()=>{entry.title=input.value};
  const b=action('Quitar',()=>{
   URL.revokeObjectURL(entry.preview);qfiles.splice(i,1);drawQueue();
  });
  row.append(img,input,b);list.append(row);
 });
 refreshCount();
}
async function inspectFile(file){
 const types={'image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/gif':'gif'};
 if(!Object.hasOwn(types,file.type))throw new Error('formato no admitido');
 if(!file.size||file.size>10*1024*1024)throw new Error('archivo vacío o mayor de 10 MB');
 const bytes=new Uint8Array(await file.slice(0,12).arrayBuffer());
 const magic=String.fromCharCode(...bytes);
 const ext=magic.startsWith('\xff\xd8\xff')?'jpg':magic.startsWith('\x89PNG\r\n\x1a\n')?'png':
  /^GIF8[79]a/.test(magic)?'gif':magic.startsWith('RIFF')&&magic.slice(8)==='WEBP'?'webp':'';
 if(ext!==types[file.type])throw new Error('el contenido no coincide con el tipo de archivo');
 const preview=URL.createObjectURL(file),im=new Image();
 try{
  im.src=preview;await im.decode();
  if(!im.naturalWidth||!im.naturalHeight)throw new Error();
  return {file,preview,ext,title:file.name.replace(/\.[^.]+$/,'').replace(/[_-]+/g,' ').slice(0,70),w:im.naturalWidth,h:im.naturalHeight};
 }catch{URL.revokeObjectURL(preview);throw new Error('no se pudo leer la imagen')}
}
function enqueue(files){
 return task(async()=>{
  const errors=[];
  for(const [i,file] of files.entries()){
   message('Leyendo foto '+(i+1)+' de '+files.length+'…');
   try{qfiles.push(await inspectFile(file))}catch(e){errors.push(file.name+' · '+e.message)}
  }
  drawQueue();
  message(errors.length?errors.slice(0,3).join(' / ')+(errors.length>3?' y '+(errors.length-3)+' más.':''):'',true);
 });
}
$('drop').onclick=()=>$('files').click();
$('files').onchange=e=>{const files=Array.from(e.target.files);e.target.value='';enqueue(files)};
$('drop').ondragover=e=>{e.preventDefault();$('drop').classList.add('over')};
$('drop').ondragleave=()=>$('drop').classList.remove('over');
$('drop').ondrop=e=>{e.preventDefault();$('drop').classList.remove('over');enqueue(Array.from(e.dataTransfer.files))};

async function saveSelection(){
 const doc=structuredClone(state.doc),entries=[];
 let ids=[...picked],key=destination;
 // Si se ha escrito un nombre nuevo, guardar categoría y fotos en un único cambio.
 if(!$('quickForm').hidden&&$('quickName').value.trim())key=Album.create(doc,$('quickName').value);
 if(tab==='upload'){
  for(const {file,title,w,h,ext} of qfiles){
   const photo={id:Album.uuid('p'),title:Album.clean(title)||'Sin título',w,h,ext};
   doc.photos.push(photo);entries.push({photo,file});
  }
  ids=entries.map(e=>e.photo.id);
 }
 const count=Album.add(doc,ids,key);
 message('Guardando los cambios…');await publish(doc,entries);
 const i=keys.indexOf(key);
 finish();showId(ids[0],false,i);focusArt(ids[0]);
 notify(count+(count===1?' foto añadida a «':' fotos añadidas a «')+chapters[i]+'».');
}
// La selección se mantiene separada de «Del libro» y se revisa antes de confirmar.
function reviewDelete(){
 if(tab!=='remove'||!Almacen.canEdit()||!picked.size)return;
 if([...picked].some(id=>!item[id]))throw new Error('Las imágenes han cambiado. Revisa la selección.');
 const count=picked.size,uploads=[...picked].filter(id=>item[id].ext).length;
 $('deleteTitle').textContent=count===1?'¿Eliminar esta imagen?':'¿Eliminar estas '+count+' imágenes?';
 $('deleteEffect').textContent='Se quitarán del libro, de todas sus categorías y de la descarga ZIP.';
 $('deleteStorage').hidden=!uploads;
 $('deleteStorage').textContent=Almacen.cloud?
  (uploads===1?'Se borrará el archivo subido a Supabase.':'Se borrarán los '+uploads+' archivos subidos a Supabase.')+' Esta acción no se puede deshacer.':
  'Los archivos subidos se borrarán de este navegador. Esta acción no se puede deshacer.';
 $('deleteOriginal').hidden=uploads===count;
 const box=$('deletePreview');box.replaceChildren();
 for(const id of picked){
  const card=node('div','review-card'),img=new Image(),info=node('div'),title=node('strong'),meta=node('span');
  img.alt='';img.loading='lazy';StojanAssets.paint(img,id,'lo');
  title.textContent=titleOf(id);meta.textContent=item[id].ext?'Subida':'Original del libro';
  info.append(title,meta);card.append(img,info);box.append(card);
 }
 reviewing=true;$('switcher').hidden=$('bookPane').hidden=$('picked').hidden=$('pendingBox').hidden=true;
 $('deleteReview').hidden=$('cancelDelete').hidden=false;
 $('edBody').scrollTop=0;message();refreshCount();
 requestAnimationFrame(()=>{if(reviewing&&editor.open)$('cancelDelete').focus({preventScroll:true})});
}
$('cancelDelete').onclick=()=>{if(!busy){switchTab('remove');$('tabDelete').focus()}};
async function completeDiscard(names){
 if(!names.length)return;
 await Almacen.discard(names);
 const doc=structuredClone(state.doc);
 doc.pendingDeletes=doc.pendingDeletes.filter(f=>!names.includes(f));
 if(!doc.pendingDeletes.length)delete doc.pendingDeletes;
 await publish(doc);
}
function warnCleanup(){
 message('Se han quitado las imágenes del libro, pero falta confirmar el borrado en Supabase. Pulsa «Completar borrado».',true);
}
$('retryDelete').onclick=()=>task(async()=>{
 if(!Almacen.canEdit())throw new Error('Inicia sesión con la cuenta de edición.');
 await loadAlbum(true);
 const names=state.doc.pendingDeletes||[];
 await completeDiscard(names);$('pendingBox').hidden=true;
 options();switchTab(tab);message('Borrado completado.');
});
async function deleteSelection(){
 if(!Almacen.canEdit()||!reviewing||tab!=='remove'||!picked.size)
  throw new Error('Vuelve a abrir el editor para confirmar la eliminación.');
 const ids=[...picked],doc=structuredClone(state.doc);
 const files=Album.remove(doc,ids,Almacen.cloud);
 message('Eliminando del álbum…');
 // Guardar primero con control de revisión. Si hay conflicto, no tocar los archivos.
 await publish(doc);
 picked.clear();reviewing=false;$('commit').disabled=true;
 $('picker').replaceChildren();$('deletePreview').replaceChildren();
 if(Almacen.cloud&&files.length){
  message('Borrando archivos de Supabase…');
  try{await completeDiscard(files)}
  catch(e){showWorkspace();warnCleanup();return}
 }
 finish();
 notify(ids.length===1?'Imagen eliminada del álbum.':ids.length+' imágenes eliminadas del álbum.');
}
$('commit').onclick=event=>{
 if(busy||!Almacen.canEdit())return;
 // Un doble clic en «Revisar selección» nunca sirve también como confirmación.
 if(tab==='remove'&&reviewing&&event?.detail>1)return;
 if(tab==='remove')return reviewing?task(deleteSelection):reviewDelete();
 if(tab==='upload'||tab==='book')return task(saveSelection);
};
function backgroundRefresh(){
 if(editor.open||index.open||viewer.open||($('zip').disabled&&all.length)||busy)return;
 loadAlbum().catch(e=>{
  if(albumReady){notify(e.message||'No se han podido leer los cambios guardados.');return}
  $('loadingText').textContent='No se ha podido abrir el álbum. Comprueba tu conexión.';
  $('retryAlbum').hidden=false;
 });
}
$('retryAlbum').onclick=()=>{
 $('loadingText').textContent='Abriendo el álbum…';$('retryAlbum').hidden=true;backgroundRefresh();
};
backgroundRefresh();
window.addEventListener('focus',backgroundRefresh);
window.addEventListener('pageshow',e=>{if(e.persisted)backgroundRefresh()});
