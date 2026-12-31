(function(){
const get=(k,d)=>{try{return localStorage.getItem(k)||d}catch(e){return d}}, set=(k,v)=>{try{localStorage.setItem(k,v)}catch(e){}};
const el=(p,tag,text,fn)=>{const e=p.appendChild(document.createElement(tag));if(text)e.textContent=text;if(fn)e.onclick=fn;return e};
const latin=d=>{let t='';for(let i=0;i<d.length;i+=8192)t+=String.fromCharCode.apply(null,d.subarray(i,i+8192));return t};
/* recent actions */
const oldToast=window.toast;
window.toast=function(msg){const l=JSON.parse(get('gmeLog','[]'));l.unshift([Date.now(),String(msg)]);set('gmeLog',JSON.stringify(l.slice(0,30)));return oldToast.apply(this,arguments)};
/* mod conflicts */
const key=n=>n.toLowerCase().replace(/\//g,'\\');
window.gmeCompare=function(){
  const input=document.createElement('input');input.type='file';
  input.onchange=async()=>{const f=input.files[0];if(!f)return;const m=gmeOpen(_t('Mod conflicts: ','تعارض المودات: ')+f.name);
    try{const h=new DataView(await f.slice(0,16).arrayBuffer()),magic=String.fromCharCode(...new Uint8Array(h.buffer,0,4));
      const count=h.getUint32(8),start=h.getUint32(12);
      if(!/^BIG[F4]$/.test(magic)||start>f.size||count>500000)throw Error(_t('not a BIG file','ليس ملف BIG'));
      const d=new Uint8Array(await f.slice(0,start).arrayBuffer()),v=new DataView(d.buffer),other=new Map();
      for(let i=0,p=16;i<count;i++){const off=v.getUint32(p),size=v.getUint32(p+4);let e=p+8;while(d[e])e++;other.set(key(latin(d.subarray(p+8,e))),[off,size]);p=e+1}
      const info=el(m,'p','…');let diff=0,same=0;
      for(let i=0;i<entries.length&&m.isConnected;i++){const o=other.get(key(entries[i].name));if(!o)continue;
        const a=gmeLoad(i),b=new Uint8Array(await f.slice(o[0],o[0]+o[1]).arrayBuffer());
        if(a.length===b.length&&a.every((x,k)=>x===b[k]))same++;else{diff++;el(m,'button','⚔️ '+entries[i].name+'\n'+a.length+' B ↔ '+b.length+' B')}}
      info.textContent=_t('Conflicting files: ','ملفات متعارضة: ')+diff+' • '+_t('Identical: ','متطابقة: ')+same;
    }catch(e){el(m,'p',e.message)}};
  input.click();
};
/* INI check + AI fix */
function lint(t){const out=[],seen={},lines=t.split(/\r?\n/);let last='';
  lines.forEach((raw,n)=>{const l=raw.replace(/;.*|\/\/.*/,'');if(!l.trim())return;last=l.trim();
    if((l.split('"').length-1)%2)out.push(_t('Unclosed quote, line ','علامة اقتباس غير مغلقة، سطر ')+(n+1));
    const d=l.match(/^(Object|Weapon|Armor|Upgrade|Science|CommandButton|CommandSet|Locomotor|FXList|ParticleSystem)\s+(\S+)\s*$/);
    if(d){const k=d[1]+' '+d[2];if(seen[k])out.push(_t('Duplicate definition: ','تعريف مكرر: ')+k+' ('+(n+1)+')');seen[k]=1}});
  if(last&&!/^End$/i.test(last)&&!/^#/.test(last)&&/^\s*End\s*$/mi.test(t))out.push(_t('The file does not finish with End','الملف لا ينتهي بـ End'));
  return out}
async function aiFix(i,text,m,btn){
  const k=get('gmeKey','');if(!k){settings();return}
  if(text.length>30000)return toast(_t('File is too large for AI fixing','الملف أكبر من أن يصححه الذكاء الاصطناعي'));
  if(!confirm(_t('This file will be sent to Anthropic using your API key (paid). Continue?','سيُرسل هذا الملف إلى Anthropic باستخدام مفتاح API الخاص بك (خدمة مدفوعة). متابعة؟')))return;
  btn.disabled=true;btn.textContent='⏳';
  try{const r=await fetch('https://api.anthropic.com/v1/messages',{method:'POST',headers:{'content-type':'application/json','x-api-key':k,'anthropic-version':'2023-06-01','anthropic-dangerous-direct-browser-access':'true'},
      body:JSON.stringify({model:'claude-sonnet-5-6',max_tokens:20000,system:'Fix only clear syntax errors in this C&C Generals INI file (missing End, typos in keywords, broken quotes). Keep values, comments and formatting. Return only the full file.',messages:[{role:'user',content:text}]})});
    const j=await r.json();if(!r.ok)throw Error(j.error&&j.error.message||r.status);
    if(j.stop_reason!=='end_turn')throw Error(j.stop_reason);
    const fixed=j.content.filter(c=>c.type==='text').map(c=>c.text).join('').replace(/^```\w*\n|\n```\s*$/g,'');
    if([...fixed].some(c=>c.charCodeAt(0)>255))throw Error(_t('Unsupported characters in reply','الرد يحوي رموزاً غير مدعومة'));
    const a=text.split(/\r?\n/),b=fixed.split(/\r?\n/);
    btn.textContent=_t('Review, then apply','راجع ثم طبّق');
    const box=el(m,'textarea');box.value=fixed;box.style.cssText='width:100%;height:45vh;direction:ltr';
    el(m,'p',_t('Lines: ','الأسطر: ')+a.length+' → '+b.length);
    el(m,'button','✅ '+_t('Apply','تطبيق'),()=>{const e=entries[i];e.data=Uint8Array.from(box.value.replace(/\r?\n/g,text.includes('\r\n')?'\r\n':'\n'),c=>c.charCodeAt(0)&255);
      e.modified=true;e.lazy=false;render();m.parentNode.remove();toast(_t('Applied. Now save the BIG.','تم التطبيق. احفظ ملف BIG الآن.'))});
  }catch(e){btn.disabled=false;btn.textContent='🤖';toast('AI: '+e.message)}}
window.gmeIni=function(){
  const m=gmeOpen(_t('INI check','فحص INI'));
  entries.forEach((e,i)=>{if(ext(e.name)!=='.ini')return;
    el(m,'button','📄 '+e.name,()=>{const d=gmeOpen(e.name),t=latin(gmeLoad(i)),p=lint(t);
      el(d,'p',p.length?p.join('\n'):_t('No basic errors found ✅','لا أخطاء أساسية ✅')).style.whiteSpace='pre-wrap';
      const b=el(d,'button','🤖 '+_t('Fix with AI','صحّح بالذكاء الاصطناعي'),()=>aiFix(i,t,d,b))})});
  if(!m.firstChild)el(m,'p',_t('No INI files','لا توجد ملفات INI'));
};
/* settings tab */
const themes={military:['#12170f','#1e2718','#d9b44a','#eef1e6'],night:['#0c1117','#17212b','#4da3ff','#e8eef5'],desert:['#221a10','#33271a','#f0a24b','#f6ecdd'],light:['#f4f6f8','#ffffff','#1769c2','#17202a']};
function theme(n){const c=themes[n]||themes.military,s=document.documentElement.style;['bg','panel','accent','text'].forEach((k,i)=>s.setProperty('--g-'+k,c[i]));set('gmeTheme',n)}
function settings(){const m=gmeOpen(_t('App settings','إعدادات التطبيق'));
  el(m,'h3','🌐 '+_t('Language','اللغة'));[['ar','العربية'],['en','English']].forEach(([c,n])=>el(m,'button',n,()=>{setLanguage(c);settings()}));
  el(m,'h3','🎨 '+_t('Theme','الثيم'));const names=[_t('Military','عسكري'),_t('Night blue','أزرق ليلي'),_t('Desert','صحراوي'),_t('Light','فاتح')];
  Object.keys(themes).forEach((k,i)=>el(m,'button',(get('gmeTheme','military')===k?'● ':'○ ')+names[i],()=>{theme(k);settings()}));
  el(m,'h3','🤖 '+_t('Anthropic API key (stored on this device)','مفتاح Anthropic API (يُحفظ على هذا الجهاز)'));
  const inp=el(m,'input');inp.type='password';inp.value=get('gmeKey','');inp.onchange=()=>set('gmeKey',inp.value.trim());inp.style.width='100%';
  el(m,'h3','🕘 '+_t('Recent actions','آخر الإجراءات'));
  JSON.parse(get('gmeLog','[]')).forEach(([t,msg])=>el(m,'p',new Date(t).toLocaleString(getAppLanguage())+' — '+msg))}
function tab(){const n=document.getElementById('gmeNav'),b=el(n,'button','⚙️',settings);el(b,'span',_t('Settings','الإعدادات'))}
const oldSet=window.setLanguage;window.setLanguage=function(c){oldSet(c);tab()};tab();
const top_=document.getElementById('gmeTop');el(top_,'button','⚔️',gmeCompare);el(top_,'button','📝',gmeIni);
theme(get('gmeTheme','military'));
el(document.head,'style',`
body,.app,.body{background:var(--g-bg)!important;color:var(--g-text)!important}
.body *:not(input):not(button){background-color:transparent!important;color:inherit}
.menuBar,.classicTools,.classicPath,.status,#gmeNav,#gmeTop,#gmeView header{background:var(--g-panel)!important;color:var(--g-text)!important;border-color:transparent!important}
.menuBar *,.classicTools *,#gmeTop div *{color:var(--g-text)!important}
.classicTools button,.classicTools .tool{background:var(--g-bg)!important;border:0!important;border-radius:14px!important}
#gmeTop{border-bottom:2px solid var(--g-accent)!important}#gmeTop i{background:var(--g-accent)}#gmeTop button{padding:4px;font-size:20px}
#gmeNav .on{color:var(--g-accent)}#gmeNav button{color:var(--g-text)}
#gmeView{background:var(--g-bg);color:var(--g-text)}#gmeView main button{background:var(--g-panel);color:var(--g-text);border-radius:12px;padding:12px}`);
})();
