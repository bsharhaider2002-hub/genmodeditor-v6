(function(){
const q=id=>document.getElementById(id), open_=id=>q(id)&&q(id).classList.contains('show');
const TXT=['.ini','.txt','.xml','.lua','.csv','.wnd','.inc','.str','.csf'];
/* unsaved changes */
let snap='', strSnap='';
const sig=()=>entries.map(e=>e.name+(e.modified?'*':'')).join('|');
const mark=()=>{snap=sig()};
const editorDirty=()=>(open_('textModal')&&currentText>=0&&!q('code').readOnly&&q('code').value.replace(/\r/g,'')!==new TextDecoder().decode(entries[currentText].data).replace(/\r/g,''))
  ||(open_('strModal')&&JSON.stringify(stringItems)!==strSnap);
const dirty=()=>editorDirty()||sig()!==snap;
const ask=()=>confirm(_t('You have unsaved changes. Leave without saving?','لديك تعديلات غير محفوظة. هل تريد الخروج دون حفظ؟'));
function after(name,fn){const old=window[name];window[name]=function(){const r=old&&old.apply(this,arguments);fn.apply(this,arguments);return r}}
function guard(name,test){const old=window[name];if(old)window[name]=function(){if(!test()||ask())return old.apply(this,arguments)}}
['onBigIndexOpened','onTextOpened','onBigResaved'].forEach(n=>after(n,mark));
after('onSaveResult',ok=>ok&&mark()); after('onTextSaveResult',ok=>{if(ok){mark()}});
after('openString',()=>{strSnap=JSON.stringify(stringItems)});
after('saveString',()=>{strSnap=JSON.stringify(stringItems)});
guard('closeText',editorDirty); guard('closeString',editorDirty); guard('openBig',dirty); guard('sample',dirty);
after('sample',mark);
window.onBackupResult=(ok,msg)=>{window.gmeHideProgress();toast(msg)};
window.gmeBack=function(){
  if(q('gmeView')){q('gmeView').remove();return false}
  if(q('dlgHost').innerHTML){closeDialog();return false}
  if(open_('sheet')){closeSheet();return false}
  if(open_('textModal')){closeText();return false}
  if(open_('strModal')){closeString();return false}
  return !dirty()||ask();
};
/* overlay */
function view(title){q('gmeView')&&q('gmeView').remove();const d=document.createElement('div');d.id='gmeView';
  d.innerHTML='<header><b></b><button>✕</button></header><main></main>';d.querySelector('b').textContent=title;
  d.querySelector('button').onclick=()=>d.remove();document.body.appendChild(d);return d.querySelector('main')}
function load(i){const e=entries[i],lazy=e.lazy;if(lazy)ensureAndroidBigEntry(i);const d=e.data;if(lazy&&!e.modified){e.data=new Uint8Array(0);e.lazy=true}return d}
/* search inside files */
window.gmeSearch=function(){
  const s=(prompt(_t('Search inside all files:','البحث داخل كل الملفات:'))||'').toLowerCase();if(!s)return;
  const m=view(s),info=m.appendChild(document.createElement('p'));let i=0,n=0;
  (function step(){
    if(!m.isConnected)return;
    const end=Date.now()+80;
    for(;i<entries.length&&n<200&&Date.now()<end;i++){const k=i,x=ext(entries[k].name);if(!TXT.includes(x))continue;
      try{const d=load(k),lines=x==='.csf'?parseCSF(d).items.map(t=>t.label+' = '+t.text):new TextDecoder().decode(d).split('\n');
        lines.forEach((l,j)=>{if(n<200&&l.toLowerCase().includes(s)){n++;const b=m.appendChild(document.createElement('button'));
          b.textContent=entries[k].name+' : '+(j+1)+'\n'+l.trim().slice(0,120);
          b.onclick=()=>{q('gmeView').remove();x==='.csf'||x==='.str'?openString(k):openText(k,false)}}})}catch(e){}}
    info.textContent=_t('Results: ','النتائج: ')+n+(i<entries.length&&n<200?' …':'');
    if(i<entries.length&&n<200)setTimeout(step,0);
  })();
};
/* TGA / DDS / W3D / hex viewers */
function canvas(m,w,h){const c=m.appendChild(document.createElement('canvas'));c.width=w;c.height=h;return c}
function tga(d,v){const type=d[2],w=v.getUint16(12,true),h=v.getUint16(14,true),bpp=d[16]>>3;
  if(![2,3,10,11].includes(type)||![1,3,4].includes(bpp)||w*h>16e6)throw Error('TGA');
  const out=new ImageData(w,h);let p=18+d[0],n=0;
  const put=o=>{const x=n%w,y=(d[17]&32)?(n/w|0):h-1-(n/w|0),j=(y*w+x)*4,g=bpp===1;
    out.data.set([d[o+(g?0:2)],d[o+(g?0:1)],d[o],bpp===4?d[o+3]:255],j);n++};
  while(n<w*h&&p<d.length){if(type<9){put(p);p+=bpp;continue}
    const c=d[p++],len=(c&127)+1;for(let k=0;k<len&&n<w*h;k++){put(p);if(!(c&128))p+=bpp}if(c&128)p+=bpp}
  return out}
function dds(d,v){const h=v.getUint32(12,true),w=v.getUint32(16,true),f=String.fromCharCode(...d.subarray(84,88));
  if(!/DXT[135]/.test(f)||w*h>16e6)throw Error('DDS');
  const out=new ImageData(w,h);let p=128;
  const rgb=c=>[(c>>11)*255/31,(c>>5&63)*255/63,(c&31)*255/31];
  for(let y=0;y<h;y+=4)for(let x=0;x<w;x+=4){const al=p;if(f!=='DXT1')p+=8;
    const a=v.getUint16(p,true),b=v.getUint16(p+2,true),bits=v.getUint32(p+4,true);p+=8;
    const c=[rgb(a),rgb(b)],four=f!=='DXT1'||a>b;
    c[2]=c[0].map((z,k)=>four?(2*z+c[1][k])/3:(z+c[1][k])/2);c[3]=four?c[0].map((z,k)=>(z+2*c[1][k])/3):[0,0,0];
    for(let t=0;t<16;t++){const X=x+t%4,Y=y+(t>>2);if(X>=w||Y>=h)continue;const id=bits>>>(2*t)&3;let A=!four&&id===3?0:255;
      if(f==='DXT3')A=(d[al+(t>>1)]>>(t%2*4)&15)*17;
      if(f==='DXT5'){const a0=d[al],a1=d[al+1],bit=16+3*t;let k=0;for(let z=0;z<3;z++)k|=(d[al+((bit+z)>>3)]>>((bit+z)%8)&1)<<z;
        A=k===0?a0:k===1?a1:a0>a1?((8-k)*a0+(k-1)*a1)/7:k===6?0:k===7?255:((6-k)*a0+(k-1)*a1)/5}
      out.data.set([...c[id],A],(Y*w+X)*4)}}
  return out}
function w3d(d,v,m){const meshes=[],tex=[];
  (function walk(p,end){while(p+8<=end){const id=v.getUint32(p,true),raw=v.getUint32(p+4,true),len=raw&0x7fffffff,s=p+8,e=Math.min(end,s+len);
    if(id===0){meshes.push({v:[],t:[]});walk(s,e)}
    else if(id===2&&meshes.length)for(let o=s;o+12<=e;o+=12)meshes.at(-1).v.push([0,4,8].map(k=>v.getFloat32(o+k,true)));
    else if(id===32&&meshes.length)for(let o=s;o+32<=e;o+=32)meshes.at(-1).t.push([0,4,8].map(k=>v.getUint32(o+k,true)));
    else if(id===50)tex.push(new TextDecoder().decode(d.subarray(s,e)).replace(/\0.*/,''));
    else if(raw>>>31)walk(s,e);
    p=s+len}})(0,d.length);
  const all=meshes.flatMap(x=>x.v);if(!all.length)throw Error('W3D');
  const lo=[0,1,2].map(k=>all.reduce((a,p)=>Math.min(a,p[k]),1e9)),hi=[0,1,2].map(k=>all.reduce((a,p)=>Math.max(a,p[k]),-1e9));
  const c=canvas(m,360,360),g=c.getContext('2d');let ry=.7,rx=-1.1,z=300/Math.max(...hi.map((h,k)=>h-lo[k]),1e-6),last;
  function draw(){g.clearRect(0,0,360,360);g.strokeStyle='#ffc94a';g.lineWidth=.5;g.beginPath();
    meshes.forEach(ms=>{const P=ms.v.map(p=>{const [x,y,h]=p.map((n,k)=>n-(lo[k]+hi[k])/2);const X=x*Math.cos(ry)-y*Math.sin(ry),Y=x*Math.sin(ry)+y*Math.cos(ry);
        return [180+X*z,180-(Y*Math.cos(rx)-h*Math.sin(rx))*z]});
      ms.t.forEach(t=>{if(t.every(i=>P[i])){g.moveTo(...P[t[0]]);g.lineTo(...P[t[1]]);g.lineTo(...P[t[2]]);g.lineTo(...P[t[0]])}})});g.stroke()}
  c.style.touchAction='none';c.onpointerdown=e=>last=e;c.onpointerup=()=>last=null;
  c.onpointermove=e=>{if(!last)return;ry+=(e.clientX-last.clientX)/90;rx+=(e.clientY-last.clientY)/90;last=e;draw()};draw();
  m.appendChild(document.createElement('p')).textContent=_t('Meshes: ','الأجزاء: ')+meshes.length+' • '+_t('Textures: ','الخامات: ')+(tex.join(', ')||'-')}
function show(i){const e=entries[i],x=ext(e.name),m=view(e.name);
  try{const d=load(i),v=new DataView(d.buffer,d.byteOffset,d.byteLength);
    try{if(x==='.tga'||x==='.dds'){const im=(x==='.tga'?tga:dds)(d,v);canvas(m,im.width,im.height).getContext('2d').putImageData(im,0,0);return}
      if(x==='.w3d'){w3d(d,v,m);return}}catch(err){m.textContent=''}
    let t='';for(let o=0;o<Math.min(d.length,4096);o+=8){const r=[...d.subarray(o,o+8)];
      t+=o.toString(16).padStart(6,'0')+'  '+r.map(b=>b.toString(16).padStart(2,'0')).join(' ').padEnd(24)+' '+r.map(b=>b>31&&b<127?String.fromCharCode(b):'.').join('')+'\n'}
    m.appendChild(document.createElement('pre')).textContent=t;
  }catch(err){m.textContent=err.message}}
window.gmeOpen=view;window.gmeLoad=load;
const oldText=window.openText;window.openText=function(i,ro){return TXT.includes(ext(entries[i].name))?oldText(i,ro):show(i)};
/* BIG health check */
function problem(x,d){
  const v=new DataView(d.buffer,d.byteOffset,d.byteLength),head=n=>String.fromCharCode(...d.subarray(0,n));
  const short=_t('truncated data','البيانات ناقصة'),bad=_t('wrong header','ترويسة غير صحيحة');
  if(!d.length)return _t('empty file','ملف فارغ');
  if(x==='.dds'){if(d.length<128||head(4)!=='DDS ')return bad;
    const f=String.fromCharCode(...d.subarray(84,88));
    if(/DXT[135]/.test(f)&&d.length<128+Math.ceil(v.getUint32(16,true)/4)*Math.ceil(v.getUint32(12,true)/4)*(f==='DXT1'?8:16))return short}
  if(x==='.tga'){if(d.length<18||![1,2,3,9,10,11].includes(d[2]))return bad;
    const b=(d[16]+7)>>3,n=v.getUint16(12,true)*v.getUint16(14,true);let p=18+d[0]+(d[1]?v.getUint16(5,true)*((d[7]+7)>>3):0);
    if(d[2]<9)p+=n*b;else for(let k=0;k<n;){if(p>=d.length)return short;const c=d[p++],l=(c&127)+1;p+=c&128?b:l*b;k+=l}
    if(p>d.length)return short}
  if(x==='.wav'&&head(4)!=='RIFF')return bad;
  if(x==='.bmp'&&head(2)!=='BM')return bad;
  if(x==='.w3d'){const walk=(p,end)=>{while(p<end){if(p+8>end)return false;const raw=v.getUint32(p+4,true),e=p+8+(raw&0x7fffffff);
      if(e>end||(raw>>>31&&!walk(p+8,e)))return false;p=e}return true};if(!walk(0,d.length))return short}
  if(x==='.csf')parseCSF(d);
  if(['.ini','.str','.txt','.wnd'].includes(x)&&d.includes(0)&&!(d[0]===255&&d[1]===254))return _t('binary bytes in a text file','رموز غير نصية داخل ملف نصي');
  return ''}
window.gmeCheck=function(){
  const m=view(_t('Archive check','فحص الأرشيف')),info=m.appendChild(document.createElement('p')),seen=new Set();let i=0,bad=0,total=0;
  const report=(name,why)=>{bad++;m.appendChild(document.createElement('button')).textContent='⚠️ '+name+'\n'+why};
  (function step(){
    if(!m.isConnected)return;
    const end=Date.now()+80;
    for(;i<entries.length&&Date.now()<end;i++){const name=entries[i].name;if(name.endsWith('/.folder'))continue;total++;
      const key=name.toLowerCase().replace(/\//g,'\\');if(seen.has(key))report(name,_t('duplicate name','اسم مكرر'));seen.add(key);
      try{const why=problem(ext(name),load(i));if(why)report(name,why)}catch(e){report(name,_t('could not be read: ','تعذّرت قراءته: ')+e.message)}}
    info.textContent=_t('Checked: ','تم فحص: ')+total+' • '+_t('Problems: ','المشاكل: ')+bad+(i<entries.length?' …':bad?'':' ✅');
    if(i<entries.length)setTimeout(step,0);
  })();
};
/* header, bottom tabs, about */
const top_=document.querySelector('.classicTop');
top_.id='gmeTop';top_.innerHTML='<i>★</i><div><b>Generals Mod Editor</b><small>BIG · CSF · INI · W3D</small></div><button>🔎</button>';
top_.querySelector('button').onclick=()=>gmeSearch();
const chk=top_.appendChild(document.createElement('button'));chk.textContent='🩺';chk.onclick=()=>gmeCheck();
const nav=document.createElement('nav');nav.id='gmeNav';document.querySelector('.app').appendChild(nav);
function about(){const m=view(_t('About','حول'));m.innerHTML='<h2>★ Generals Mod Editor 6.0</h2><p></p><p></p>';
  const p=m.querySelectorAll('p');p[0].textContent=_t('Edit Generals mods: BIG archives, CSF/STR texts, INI files; view TGA, DDS and W3D.','تعديل مودات Generals: أرشيفات BIG ونصوص CSF/STR وملفات INI، مع عرض TGA وDDS وW3D.');
  p[1].textContent=_t('Developer: BH','المطوّر: BH')}
function tabs(){nav.innerHTML='<button class="on">🛠️<span></span></button><button>ℹ️<span></span></button>';
  const b=nav.children;b[0].lastChild.textContent=_t('Work','العمل');b[1].lastChild.textContent=_t('About','حول');
  b[0].onclick=()=>q('gmeView')&&q('gmeView').remove();b[1].onclick=about}
tabs();after('setLanguage',tabs);mark();
const st=document.createElement('style');st.textContent=`
#gmeTop{display:flex!important;align-items:center;gap:10px;padding:10px 12px!important;height:auto!important;background:linear-gradient(120deg,#1f2a1c,#4a5a2a)!important;border-bottom:3px solid #ffc94a!important}
#gmeTop i{font:22px sans-serif;color:#1f2a1c;background:#ffc94a;border-radius:10px;padding:4px 9px}#gmeTop div{flex:1;color:#fff}#gmeTop small{display:block;color:#cfd8b8}
#gmeTop button{background:none;border:0;font-size:22px}
#gmeNav{display:flex;background:#101712;border-top:1px solid #4a5a2a;padding-bottom:env(safe-area-inset-bottom)}#gmeNav button{flex:1;background:none;border:0;color:#aab;padding:6px;font-size:18px}#gmeNav span{display:block;font-size:12px}#gmeNav .on{color:#ffc94a}
#gmeView{position:fixed;inset:0;z-index:9000;background:#08121a;color:#eef4f8;display:flex;flex-direction:column}#gmeView header{display:flex;justify-content:space-between;padding:10px;background:#1f2a1c}
#gmeView main{flex:1;overflow:auto;padding:10px}#gmeView main button{display:block;width:100%;text-align:left;white-space:pre-wrap;background:#13202b;color:#eee;border:0;margin:4px 0;padding:8px}
#gmeView canvas{max-width:100%;background:#222}#gmeView pre{font-size:11px;direction:ltr}`;document.head.appendChild(st);
})();
