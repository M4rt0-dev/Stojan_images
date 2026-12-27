'use strict';
const editor=$('editor'), qfiles=[], picked=new Set();
let tab='upload', busy=false, fetchVersion=0, visible=[], email='', destination='mine';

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
 tab=which;
 for(const [key,btn,pane] of [['upload','tabUpload','uploadPane'],['book','tabBook','bookPane'],['cats','tabCats','catsPane']]){
  $(btn).setAttribute('aria-pressed',String(tab===key));$(pane).hidden=tab!==key;
 }
 $('destination').hidden=tab==='cats';$('edFooter').hidden=tab==='cats'||!Almacen.canEdit();
 if(tab==='cats')listCats();
 if(tab==='book')drawPicker();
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
 if(edit){options();switchTab(tab)}
}
async function loadAlbum(inside=false){
 const v=++fetchVersion;
 const next=Album.validate(await Almacen.read());
 if(v!==fetchVersion)return;
 if(!inside&&(editor.open||index.open||viewer.open||$('zip').disabled))return;
 if(next.revision!==state.revision)refreshBook(next);
}
async function openEditor(which='upload',key,id){
 if(editor.open||busy||$('zip').disabled)return;
 tab=which;destination=key||(pages[at]?.c?keys[pages[at].c]:'mine');
 picked.clear();if(id!==undefined)picked.add(id);
 if(id!==undefined&&Album.has(state.doc,id,destination))
  destination=keys.slice(1).reverse().find(k=>!Album.has(state.doc,id,k))||'mine';
 $('edFooter').hidden=$('workspace').hidden=$('connect').hidden=$('logout').hidden=true;
 $('mode').textContent='Abriendo el álbum…';
 $('quickForm').hidden=true;$('newCat').setAttribute('aria-expanded','false');
 $('quickName').value=$('catName').value=$('search').value=$('code').value='';
 $('source').value='*';loginStep(false);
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
 clearInterval(retryTimer);clearQueue();picked.clear();$('picker').replaceChildren();$('code').value='';editor.close();
}
editor.oncancel=e=>{e.preventDefault();if(!busy)finish()};
$('leaveEditor').onclick=()=>{if(!busy)finish()};
$('upload').onclick=()=>openEditor('upload');
$('manage').onclick=()=>openEditor('cats');
$('fromIndex').onclick=()=>{
 if($('zip').disabled)return;
 const key=keys[filter];index.close();return openEditor('cats',key);
};
$('categorizeOne').onclick=()=>{
 const id=all[light];skipReturn=true;viewer.close();return openEditor('book',null,id);
};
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
function loginStep(hasMail){
 $('mailForm').hidden=$('mailHint').hidden=hasMail;
 $('codeForm').hidden=!hasMail;
 $('code').value='';
 $('edBody').scrollTop=0;
 clearInterval(retryTimer);updateRetry();
 if(Date.now()<retryAt)retryTimer=setInterval(updateRetry,1000);
}
function sendLogin(){
 if(busy||!$('mail').reportValidity())return;
 updateRetry();if($('sendAccess').disabled)return;
 return task(async()=>{
  email=$('mail').value.trim();
  message('Enviando el correo de acceso…');
  await Almacen.send(email);
  lastRecipient=email.toLowerCase();retryAt=Date.now()+60000;
  loginStep(true);
  message('Correo enviado a '+email+'. Usa solo el más reciente.');
 });
}
$('mail').oninput=updateRetry;
$('mailForm').onsubmit=e=>{e.preventDefault();return sendLogin()};
$('resend').onclick=sendLogin;
$('useExisting').onclick=()=>{
 if(!$('mail').reportValidity())return;
 email=$('mail').value.trim();loginStep(true);message();$('code').focus();
};
$('another').onclick=()=>{loginStep(false);message();$('mail').focus()};
$('codeForm').onsubmit=e=>{
 e.preventDefault();task(async()=>{
  const value=$('code').value.trim();$('code').value='';
  message('Comprobando el acceso…');await Almacen.verify(email,value);clearInterval(retryTimer);
  await loadAlbum(true);showWorkspace();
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
 for(const id of picked)if(Album.has(state.doc,id,destination))picked.delete(id);
 visible=[];box.replaceChildren();
 for(const id of pool){
  const name=titleOf(id);
  if(!normalized(name).includes(search))continue;
  const done=Album.has(state.doc,id,destination);
  if(!done)visible.push(id);
  const el=node('label','pick'+(done?' assigned':'')),check=node('input'),im=new Image(),caption=node('span');
  check.type='checkbox';check.checked=done||picked.has(id);check.disabled=done;
  check.onchange=()=>{if(check.checked)picked.add(id);else picked.delete(id);refreshCount()};
  im.alt='';im.loading='lazy';im.decoding='async';StojanAssets.paint(im,id,'lo');
  caption.textContent=name+(done?' · Ya está aquí':'');el.append(check,im,caption);box.append(el);
 }
 if(!box.children.length)box.textContent='Sin resultados.';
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
$('commit').onclick=()=>task(saveSelection);
function backgroundRefresh(){
 if(editor.open||index.open||viewer.open||$('zip').disabled||busy)return;
 loadAlbum().catch(e=>notify(e.message||'No se han podido leer los cambios guardados.'));
}
backgroundRefresh();
window.addEventListener('focus',backgroundRefresh);
