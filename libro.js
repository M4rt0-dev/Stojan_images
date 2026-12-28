
'use strict';
let state=Almacen.empty();
let {all,item,pieces,chapters,keys,sections}=Album.derive(state.doc);
const $=id=>document.getElementById(id);
const icon=i=>'<svg aria-hidden="true" class="icon"><use href="#i-'+i+'"/></svg>';
const pad=n=>String(n).padStart(2,'0');
const selected=new Map();
const book=$('book'), index=$('index'), viewer=$('viewer'), area=$('window'),big=$('big');
const reduce=matchMedia('(prefers-reduced-motion: reduce)');
let single=false, pages=[],at=0, focusId=all[0],light=0,enlarged=false, activePage,filter=-1;
const narrow=()=>window.innerWidth/window.innerHeight<1.035 || innerWidth<510;
const choice=(id,p)=>p?.extra?id:(selected.get(id)??id);
const titleOf=id=>item[id].title+(item[id].group.length>1?' · Versión '+item[id].ver:'');
const fileName=id=>'Stojan-'+String(all.indexOf(id)+1).padStart(String(all.length).length,'0')+'-'+item[id].title.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-zA-Z0-9]+/g,'-').replace(/^-+|-+$/g,'') + '.' + (item[id].ext||'webp');
let toastTimer;
function notify(msg){
 const t=$('toast');t.hidden=false;t.textContent=msg;
 clearTimeout(toastTimer);toastTimer=setTimeout(()=>{t.hidden=true},5500);
}
function refreshBook(next){
 state=Album.validate(next);
 const previous=all,oldPos=at;
 ({all,item,pieces,chapters,keys,sections}=Album.derive(state.doc));
 for(const id of previous)if(!item[id])StojanAssets.release(id);
 for(const [key,id] of selected)if(!item[key]||!item[id]||item[id].base!==key)selected.delete(key);
 if(!item[focusId]){
  const keep=single?pieces.flatMap(p=>p.ids):pieces.map(p=>p.ids[0]);
  focusId=keep[Math.min(oldPos,keep.length-1)]??null;
 }
 $('catalog').replaceChildren();
 $('zip').disabled=!all.length;
 $('imgCount').textContent=all.length+(all.length===1?' imagen':' imágenes');
 $('zip').setAttribute('aria-label',all.length===1?'Descargar una imagen en ZIP':'Descargar las '+all.length+' imágenes en ZIP');
 rebuildFilters();setMode();
 if(index.open)drawIndex(filter);
}
function node(t,c=''){const e=document.createElement(t);e.className=c;return e}
function setMode(){
 const c=pages[at]?.c;
 single=narrow();document.body.classList.toggle('single',single);
 pages=single?pieces.flatMap(p=>p.ids.map(id=>({...p,ids:[id]}))):pieces;
 $('seek').disabled=pages.length<2;
 $('seek').max=Math.max(1,pages.length);$('total').textContent=pad(pages.length);
 showId(focusId,false,c);
}
function showId(id,turn=true,c){
 const a=item[id];
 if(!a){display(0,false);return}
 const match=p=>p.ids.includes(p.extra?id:a.base);
 let page=pages.findIndex(p=>p.c===(c??a.sec)&&match(p));
 if(page<0)page=pages.findIndex(match);
 if(!pages[page]?.extra)selected.set(a.base,id);
 display(page,turn,id);
}
function titlePage(chapter){
 const leaf=$('titlepage').content.firstElementChild.cloneNode(true);
 const h=leaf.querySelector('.heading');
 if(!chapter)h.innerHTML='<h1>Stojan <em>Vhallar</em></h1><div class="house">Gryffindor</div>';
 else if(chapter>=collection.chapters.length){
   const number=node('div','chapter'),heading=node('h2','user-title');
   number.textContent='Capítulo '+pad(chapter);heading.textContent=chapters[chapter];
   if(heading.textContent.length>16)heading.className+=' long';
   h.replaceChildren(number,heading);
 }else{
   const titles=[["Portada", ""], ["A", "lápiz"], ["En", "color"], ["El castillo", ""], ["Junto al fuego", ""], ["El", "dragón"], ["", "Aventuras"], ["Un día", "libre"], ["Hermanos", "Vhallar"], ["Ruth y Stojan", ""], ["Los tres", ""], ["Entre", "amigos"], ["En", "píxeles"], ["Videojuego", ""], ["Ficha de", "personaje"]];
   const words=titles[chapter];
   h.innerHTML='<div class="chapter">Capítulo '+['','I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII','XIII','XIV','XV'][chapter]+'</div><h2>'+words[0]+' <em>'+words[1]+'</em></h2>';
 }
 return leaf;
}
function makeFigure(id,hero=false,extra=false){
 const a=item[id],land=a.w>a.h,fig=node('figure',hero?'hero':'');
 const btn=node('button','art'),im=new Image();
 let [w,h]=single?(hero?[84,96]:[86.4,110]):(hero?[44,56.9]:(land?[92.4,52.3]:[43,53.35]));
 const width=Math.min(w,h*a.w/a.h);
 btn.style.width=width+'cqw';btn.style.height=(width*a.h/a.w)+'cqw';
 btn.setAttribute('aria-label','Ampliar '+titleOf(id));btn.title='Ampliar · '+titleOf(id);
 im.alt='Stojan Vhallar · '+titleOf(id);StojanAssets.paint(im,id);im.draggable=false;
 btn.append(im);btn.insertAdjacentHTML('beforeend','<span class="lens">'+icon('add')+'</span>');
 btn.onclick=()=>openImage(id);
 fig.append(btn);
 if(!hero){
  const cap=node('figcaption');cap.textContent=a.title;cap.title=a.title;
  if(a.ext)cap.className='custom-caption';
  if(!extra&&a.group.length>1){
   const variant=node('button','ver');
   variant.innerHTML=icon('stack')+'Versión '+a.ver+' de '+a.group.length;
   variant.title='Cambiar de versión';
   variant.setAttribute('aria-label','Cambiar de versión, ahora '+a.ver+' de '+a.group.length);
   variant.onclick=()=>{showId(a.group[a.ver%a.group.length],false);activePage.querySelector('.ver').focus({preventScroll:true})};
   cap.append(variant);
  }
  if(a.title.length>23&&!land)cap.style.fontSize=single?'4.8cqw':'1.8cqw';fig.append(cap)
 }
 return fig
}
function spread(p){
 const el=node('div','spread'),id=choice(p.ids[0],p),land=item[id].w>item[id].h;
 if(land)el.classList.add('land');
 if(!single&&p.ids.length===1&&!land)el.append(titlePage(p.c));
 if(single&&!p.c)el.insertAdjacentHTML('beforeend','<h1 class="mobile-title">Stojan <em>Vhallar</em></h1>');
 if(single&&land){
  const label=node('div','printed'),text=node('span');
  label.innerHTML=$('titlepage').content.querySelector('.ornament').innerHTML;
  text.textContent=chapters[p.c];label.append(text);el.append(label);
 }
 for(const i of p.ids)el.append(makeFigure(choice(i,p),!p.c,p.extra));
 if(single&&!p.c)el.insertAdjacentHTML('beforeend','<div class="mobile-house">'+icon('star')+'Gryffindor'+icon('star')+'</div>');
 return el
}
function turnSheet(old,now,dir){
 if(!old||reduce.matches||!old.animate)return;
 if(single){
   now.animate([{opacity:.32,transform:'translateX('+dir*4+'%)'},{opacity:1,transform:'translateX(0)'}],{duration:245,easing:'ease-out'});return;
 }
 const anim={duration:460,easing:'cubic-bezier(.36,.03,.24,1)',fill:'forwards'};
 function plate(source,other,rotate){
  const cover=node('div','fold'+(other?' other':''));
  cover.inert=true;cover.setAttribute('aria-hidden','true');
  cover.append(source);book.append(cover);
  cover.animate(rotate,anim).finished.then(()=>cover.remove()).catch(()=>cover.remove());
 }
 const rear=dir>0,rot=x=>'rotateY('+x*dir+'deg)';
 plate(old.cloneNode(true),rear,[{opacity:1},{opacity:1,offset:.49},{opacity:0,offset:.5},{opacity:0}]);
 plate(old,!rear,[{transform:rot(0)},{transform:rot(-90),offset:.5},{transform:rot(-180)}]);
 plate(now.cloneNode(true),rear,[{transform:rot(180)},{transform:rot(90),offset:.5},{transform:rot(0)}])
}
function display(n,turn=true,id=null){
 if(!pages.length){
  at=0;focusId=null;activePage=null;
  const empty=node('div','empty-book'),title=node('h2'),invite=node('button','action');
  title.textContent='Álbum vacío';invite.textContent='Subir fotos';invite.onclick=()=>openEditor('upload');
  empty.append(title,invite);book.replaceChildren(empty);
  $('where').textContent='Índice';$('status').textContent='Álbum vacío';
  $('ribbon').hidden=true;$('num').textContent='00';$('seek').value=1;
  $('seek').setAttribute('aria-valuetext','Sin imágenes');$('seek').style.setProperty('--p','0%');
  $('prev').disabled=$('next').disabled=true;return;
 }
 $('next').disabled=false;
 n=Math.max(0,Math.min(pages.length-1,n));
 const dir=Math.sign(n-at),p=pages[n],old=activePage;
 at=n;focusId=id??choice(p.ids[0],p);
 activePage=spread(p);book.replaceChildren(activePage);
 if(turn&&dir)turnSheet(old,activePage,dir);
 $('ribbon').hidden=n!==0;
 $('where').textContent=chapters[p.c];$('num').textContent=pad(n+1);$('seek').value=n+1;
 $('seek').style.setProperty('--p',n/Math.max(1,pages.length-1)*100+'%');
 $('seek').setAttribute('aria-valuetext',chapters[p.c]+', '+(n+1)+' de '+pages.length);
 $('prev').disabled=n===0;
 let last=n===pages.length-1;
 $('next').innerHTML=icon(last?'return':'next');
 $('next').title=last?'Volver a la portada':'Página siguiente (→)';
 $('next').setAttribute('aria-label',$('next').title);
 $('status').textContent=chapters[p.c]+', '+(n+1)+' de '+pages.length+'. '+p.ids.map(v=>titleOf(choice(v,p))).join(' y ');
}
function step(n){if(!pages.length||n<0&&!at)return;display((at+n)%pages.length)}
$('prev').onclick=()=>step(-1);$('next').onclick=()=>step(1);
$('home').onclick=()=>display(0);
$('seek').oninput=e=>display(+e.target.value-1,false);
function drawIndex(c=-1){
 filter=c;
 for(const btn of $('filters').children)btn.setAttribute('aria-pressed',String(+btn.dataset.idx===c));
 const box=$('catalog');box.replaceChildren();
 for(const [j,label] of chapters.entries()){
  if(c!==-1&&c!==j||j===0&&!sections[0].length)continue;
  const h=node('h3');h.textContent=label;box.append(h);
  const group=sections[j];
  if(!group.length){
   const empty=node('button','action empty-cat');
   empty.textContent='Añadir fotos';empty.onclick=()=>{index.close();openEditor('upload',keys[j])};
   box.append(empty);continue;
  }
  const grid=node('div','tiles'+(group.filter(x=>item[x].w>item[x].h).length>=group.length/2?' wides':''));
  for(const id of group){
   const a=item[id],btn=node('button','tile'),im=new Image();
   btn.id='img'+j+'-'+id;im.alt='';if(a.w===a.h)im.style.aspectRatio='1';if(a.w<a.h&&grid.className.includes('wides'))im.style.objectFit='contain';im.loading='lazy';im.decoding='async';StojanAssets.paint(im,id,'lo');
   const caption=node('span');caption.textContent=titleOf(id);btn.append(im,caption);
   if(pages[at].c===j&&pages[at].ids.some(v=>choice(v,pages[at])===id))btn.setAttribute('aria-current','page');
   btn.onclick=()=>{index.close();showId(id,false,j);focusArt(id)};
   grid.append(btn);
  }
  box.append(grid)
 }
 box.scrollTop=0
}
function focusArt(id){
 const p=pages[at],target=p.ids.indexOf(p.extra?id:item[id].base);
 activePage.querySelectorAll('.art')[target]?.focus({preventScroll:true});
}
function rebuildFilters(){
 $('filters').replaceChildren();
 ['Todas',...chapters.slice(1)].forEach((v,i)=>{
  const b=node('button');b.textContent=v;b.dataset.idx=i||-1;b.onclick=()=>drawIndex(+b.dataset.idx);$('filters').append(b);
 });
}
function openIndex(c=-1){
 drawIndex(c);index.showModal();$('done').focus({preventScroll:true});
 if(at>0)$('img'+pages[at].c+'-'+focusId)?.scrollIntoView({block:'center'});
}
$('toc').onclick=()=>openIndex();$('done').onclick=()=>index.close();
$('where').onclick=()=>openIndex(pages[at]?.c||-1);
function zoom(on){
 enlarged=on;area.classList.toggle('enlarged',on);
 $('zoom').innerHTML=icon(on?'sub':'add');$('zoom').title=on?'Ajustar a la pantalla':'Ampliar';
 $('zoom').setAttribute('aria-label',$('zoom').title);
 if(on){
  const a=item[all[light]],fit=Math.min(area.clientWidth,area.clientHeight*a.w/a.h);
  area.style.setProperty('--large',Math.round(Math.max(area.clientWidth,fit*2.15))+'px');
  area.scrollLeft=(area.scrollWidth-area.clientWidth)/2;area.scrollTop=(area.scrollHeight-area.clientHeight)*.28;
 }else{area.scrollTop=0;area.scrollLeft=0}
}
let viewVersion=0,skipReturn=false;
function selectImage(i){
 light=(i+all.length)%all.length;grab=null;
 const id=all[light], version=++viewVersion;
 zoom(false);big.removeAttribute('src');$('save').removeAttribute('href');
 big.alt='Stojan Vhallar · '+titleOf(id);
 $('detail').textContent=titleOf(id);$('save').download=fileName(id);
 StojanAssets.uri(id).then(href=>{
  if(version===viewVersion){big.src=href;$('save').href=href}
 }).catch(()=>{if(version===viewVersion)$('detail').textContent='No se pudo cargar la imagen.'});
 $('counter').textContent=pad(light+1)+' / '+all.length;
}
function openImage(id){selectImage(all.indexOf(id));viewer.showModal();$('exit').focus({preventScroll:true})}
$('exit').onclick=()=>viewer.close();
viewer.addEventListener('close',()=>{
 viewVersion++;
 big.removeAttribute('src');$('save').removeAttribute('href');
 if(skipReturn){skipReturn=false;return}
 const id=all[light],p=pages[at];
 if(!p.ids.some(v=>choice(v,p)===id)){
  showId(id,false,p.c);focusArt(id)
 }else focusId=id
});
$('before').onclick=()=>selectImage(light-1);$('after').onclick=()=>selectImage(light+1);
$('zoom').onclick=()=>zoom(!enlarged);
let grab;
area.onpointerdown=e=>{
 if(!enlarged||e.pointerType!=='mouse'||e.button)return;
 grab={x:e.clientX,y:e.clientY,s:area.scrollLeft,t:area.scrollTop,moved:false};big.setPointerCapture(e.pointerId)
};
area.onpointermove=e=>{
 if(!grab||!enlarged||!e.buttons)return;
 const x=grab.x-e.clientX,y=grab.y-e.clientY;
 if(Math.hypot(x,y)>3)grab.moved=true;
 if(grab.moved){area.scrollLeft=grab.s+x;area.scrollTop=grab.t+y;big.style.cursor='grabbing'}
};
area.onpointerup=()=>{big.style.cursor=''};
big.onclick=()=>{if(!grab?.moved)zoom(!enlarged);grab=null};
function swipe(el,cb){
 let x;
 el.addEventListener('touchstart',e=>{x=e.touches.length===1?e.touches[0]:null},{passive:true});
 el.addEventListener('touchend',e=>{if(!x)return;
 const a=e.changedTouches[0],dx=x.clientX-a.clientX,dy=x.clientY-a.clientY;x=null;
 if(Math.abs(dx)>44&&Math.abs(dx)>1.45*Math.abs(dy))cb(Math.sign(dx))
 },{passive:true})
}
swipe($('binding'),step);swipe(area,d=>{if(!enlarged)selectImage(light+d)});
const fs=$('screen');
if(!document.fullscreenEnabled)fs.hidden=true;
async function fullscreen(){
 try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}
 catch{fs.hidden=true}
}
fs.onclick=fullscreen;
document.addEventListener('fullscreenchange',()=>{
 let full=!!document.fullscreenElement;
 fs.innerHTML=icon(full?'shrink':'full');fs.title=full?'Salir de pantalla completa':'Pantalla completa (F)';fs.setAttribute('aria-label',fs.title)
});
document.addEventListener('keydown',e=>{
 if($('app').inert||e.ctrlKey||e.altKey||e.metaKey||index.open||$('editor').open)return;
 const k=e.key.toLowerCase(),d=['arrowleft','pageup'].includes(k)?-1:['arrowright','pagedown'].includes(k)?1:0;
 if(viewer.open){
   if(d&&!enlarged){e.preventDefault();selectImage(light+d)}
   if(k==='+'||k==='-')zoom(k==='+');
   return
 }
 if(k==='i')openIndex();
 if(k==='f'&&!fs.hidden)fullscreen();
 if(e.target===$('seek'))return;
 if(d){e.preventDefault();step(d)}
 if(k==='home'||k==='end'){e.preventDefault();display(k==='home'?0:pages.length-1)}
});
function night(){
 const sky=$('sky'),g=sky.getContext('2d'),d=Math.min(2,devicePixelRatio||1),w=innerWidth,h=innerHeight;
 sky.width=w*d;sky.height=h*d;g.scale(d,d);
 let seed=285714;const R=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 function spark(x,y,r,alpha,shine){
  g.save();g.translate(x,y);g.globalAlpha=alpha;
  g.fillStyle='#ffda91';
  if(shine){
   g.shadowBlur=r*1.65;g.shadowColor='#f0b053';
   g.beginPath();g.moveTo(0,-r);g.quadraticCurveTo(.075*r,-.06*r,r*.72,0);g.quadraticCurveTo(.075*r,.06*r,0,r);g.quadraticCurveTo(-.075*r,.06*r,-r*.72,0);g.quadraticCurveTo(-.075*r,-.06*r,0,-r);g.fill();
  }else{g.beginPath();g.arc(0,0,r,0,Math.PI*2);g.fill()}
  g.restore();
 }
 for(let i=0;i<w*h/1700;i++)spark(R()*w,R()*h,.26+R()**3*1.05,.22+R()*.48,false);
 const k=Math.min(w,h)/800;
 for(let a of [[.06,.22,6],[.12,.35,4],[.056,.79,7],[.19,.88,4],[.9,.14,4],[.975,.31,6],[.914,.69,4],[.938,.85,7],[.29,.061,4],[.75,.941,3],[.03,.6,3],[.857,.32,6]])spark(a[0]*w,a[1]*h,a[2]*k,.9,true);
 function circle(x,y,r,dr){
  g.save();g.translate(x,y);
  g.strokeStyle='#e3ba693a';g.lineWidth=.85;
  for(let n of [r,r+11*k,r+29*k]){
   g.setLineDash(n===r?[1.25,4]:[]);g.beginPath();g.arc(0,0,n,0,2*Math.PI);g.stroke()
  }
  g.setLineDash([]);
  for(let i=0;i<240;i++){
   let t=i*Math.PI/120;
   g.rotate(Math.PI/120);g.beginPath();g.moveTo(r+11*k,0);g.lineTo(r+(i%6?15:23)*k,0);g.stroke();
   if(i%30===0)spark(r+29*k,0,6*k,.72,true);
  }
  g.rotate(dr);g.strokeStyle='#e3ba6944';g.beginPath();g.ellipse(0,0,r*1.45,r*.8,0,0,Math.PI*2);g.stroke();g.restore()
 }
 circle(w*.10,h*1.23,h*.385,.63);circle(.93*w,-h*.23,h*.428,.74)
}
let resizing;
window.addEventListener('resize',()=>{clearTimeout(resizing);resizing=setTimeout(()=>{night();if(!$('app').inert&&single!==narrow())setMode();if(viewer.open&&enlarged)zoom(true)},60)});
const table=Uint32Array.from({length:256},(_,c)=>{
 for(let j=0;j<8;j++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0
});
function crc(data){
 let n=-1;for(let i=0;i<data.length;i++)n=table[(n^data[i])&255]^(n>>>8);
 return (n^-1)>>>0
}
function zipHeader(n){
 const b=new Uint8Array(n),v=new DataView(b.buffer);
 return {b,u16:(i,x)=>v.setUint16(i,x,true),u32:(i,x)=>v.setUint32(i,x,true)}
}
async function saveAll(){
 if(!all.length)return;
 let btn=$('zip');btn.disabled=true;const txt=btn.innerHTML;
 try{
  if(all.length>65535)throw new Error('Demasiadas imágenes para un ZIP.');
  const now=new Date(),date=((now.getFullYear()-1980)<<9)|((now.getMonth()+1)<<5)|now.getDate();
  const parts=[],toc=[],enc=new TextEncoder();let pos=0,sz=0;
  for(let i=0;i<all.length;i++){
    const id=all[i],a=new Uint8Array(await (await StojanAssets.blob(id)).arrayBuffer()),path=enc.encode(fileName(id)),sum=crc(a),l=zipHeader(30),c=zipHeader(46);
    l.u32(0,0x04034b50);l.u16(4,20);l.u16(6,0x800);l.u16(12,date);
    l.u32(14,sum);l.u32(18,a.length);l.u32(22,a.length);l.u16(26,path.length);
    c.u32(0,0x02014b50);c.u16(4,20);c.b.set(l.b.subarray(4),6);c.u32(42,pos);
    parts.push(l.b,path,a);toc.push(c.b,path);pos+=30+path.length+a.length;sz+=46+path.length;
    if(pos+sz>=4294967295)throw new Error('El álbum excede el tamaño de un ZIP estándar.');
    if(i%10===0){btn.textContent=Math.floor(i*100/all.length)+'%';await new Promise(r=>setTimeout(r,0))}
  }
  const end=zipHeader(22);end.u32(0,0x06054b50);end.u16(8,all.length);end.u16(10,all.length);end.u32(12,sz);end.u32(16,pos);
  const a=node('a'),temp=URL.createObjectURL(new Blob([...parts,...toc,end.b],{type:'application/zip'}));
  a.href=temp;a.download='Stojan-Vhallar-'+all.length+'.zip';index.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(temp),60000)
 }catch{btn.textContent='Error';await new Promise(r=>setTimeout(r,1700))}
 finally{btn.disabled=false;btn.innerHTML=txt}
}
$('zip').onclick=saveAll;
// Esperar al catálogo antes de mostrar originales retirados en otra sesión.
night();

