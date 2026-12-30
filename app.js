(() => {
'use strict';
const $=s=>document.querySelector(s), app=$('#app'), prompt=$('#prompt'), scroll=$('#scroll');
const API='https://jarvis-ai-brain.zaiduu1911.workers.dev/api/chat';
const KEY='jarvis_conversations_v1', THEME='jarvis_theme_v1', SETTINGS='jarvis_settings_v1', PROMPTS='jarvis_prompts_v1', FOLDERS='jarvis_folders_v1';
// Migrate existing OMNIX browser data once so saved chats and preferences are not lost.
for(const [oldKey,newKey] of [['omnix_conversations_v1',KEY],['omnix_theme_v1',THEME],['omnix_settings_v1',SETTINGS],['omnix_prompts_v1',PROMPTS],['omnix_folders_v1',FOLDERS]]){if(localStorage.getItem(newKey)===null&&localStorage.getItem(oldKey)!==null)localStorage.setItem(newKey,localStorage.getItem(oldKey));}
let chats=[],active=null,busy=false,photo='',research=false,recognition=null,toastTimer,selectedFolder='all';
const read=(k,d)=>{try{return JSON.parse(localStorage.getItem(k)||JSON.stringify(d));}catch{return d;}};
chats=read(KEY,[]);if(!Array.isArray(chats))chats=[];
let settings=read(SETTINGS,{instructions:''}),savedPrompts=read(PROMPTS,[]),folders=read(FOLDERS,[]);
const id=()=>crypto.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2);
function save(){try{localStorage.setItem(KEY,JSON.stringify(chats.slice(0,100)));}catch{toast('Browser storage is full. Export chats to keep a backup.');}}
function toast(s){const e=$('#toast');e.textContent=s;e.style.display='block';clearTimeout(toastTimer);toastTimer=setTimeout(()=>e.style.display='none',3200);}
function status(s,thinking=false){$('#status').textContent='● '+s;app.classList.toggle('thinking',thinking);}
function current(){return chats.find(c=>c.id===active);}
function bottom(){scroll.scrollTop=scroll.scrollHeight;}
function mode(){const home=!current()?.messages?.length;app.classList.toggle('home',home);$('#welcome').hidden=!home;}
function resize(){prompt.style.height='auto';prompt.style.height=Math.min(prompt.scrollHeight,120)+'px';}
function clearPhoto(){photo='';$('#file').value='';$('#thumb').removeAttribute('src');$('#preview').hidden=true;}
function escapeHTML(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function formatText(s){
  let t=escapeHTML(s);
  t=t.replace(/```([\w+-]*)\n?([\s\S]*?)```/g,(_,lang,code)=>'<pre><code>'+code.trim()+'</code></pre>');
  t=t.replace(/`([^`]+)`/g,'<code>$1</code>');
  t=t.replace(/^### (.*)$/gm,'<h3>$1</h3>').replace(/^## (.*)$/gm,'<h2>$1</h2>').replace(/^# (.*)$/gm,'<h1>$1</h1>');
  t=t.replace(/\*\*(.+?)\*\*/g,'<strong>$1</strong>').replace(/\*(.+?)\*/g,'<em>$1</em>');
  t=t.replace(/(^|\n)[-*] (.*)(?=\n|$)/g,'$1<li>$2</li>').replace(/(?:<li>.*<\/li>\n?)+/g,x=>'<ul>'+x+'</ul>');
  t=t.replace(/\n/g,'<br>');
  return t.replace(/(https?:\/\/[^\s<]+)/g,'<a href="$1" target="_blank" rel="noopener noreferrer">$1</a>');
}
function add(role,text,img){
 const row=document.createElement('div');row.className='message '+(role==='user'?'user':'assistant');
 if(role==='user'){if(img){const im=document.createElement('img');im.src=img;im.alt='Attached image';row.append(im);}row.append(document.createTextNode(text));}
 else{const logo=document.createElement('span');logo.className='mini';logo.textContent='✦';const wrap=document.createElement('div');wrap.className='answer';const name=document.createElement('b');name.textContent='J.A.R.V.I.S.';const body=document.createElement('div');body.className='answer-content';body.innerHTML=formatText(text);wrap.append(name,body);row.append(logo,wrap);row._answer=body;}
 $('#messages').append(row);bottom();return role==='assistant'?row._answer:row;
}
function render(){const m=$('#messages');m.replaceChildren();for(const x of current()?.messages||[])add(x.role,x.content,x.image);mode();bottom();}
function close(){ $('#sidebar').hidden=true;$('#overlay').hidden=true;}
function saveChatTitle(c,text){if(!c.title||c.title==='New chat')c.title=text.slice(0,48)||'New chat';}
function exportChat(c){const blob=new Blob([JSON.stringify(c,null,2)],{type:'application/json'});download(blob,(c.title||'jarvis-chat').replace(/[^a-z0-9-_]+/gi,'_')+'.json');}
function download(blob,name){const u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);}
function history(){
 const h=$('#history');h.replaceChildren();
 const q=$('#chatSearch').value.trim().toLowerCase();
 const list=chats.filter(c=>(selectedFolder==='all'||c.folder===selectedFolder)&&(!q||(c.title+' '+c.messages.map(m=>m.content).join(' ')).toLowerCase().includes(q)));
 for(const c of list){const wrap=document.createElement('div');wrap.className='history-item';const b=document.createElement('button');b.textContent=c.title||'New chat';b.onclick=()=>{if(busy)return;active=c.id;clearPhoto();prompt.value='';resize();render();close();};const del=document.createElement('button');del.className='delete';del.textContent='×';del.title='Delete conversation';del.onclick=()=>{if(busy||!confirm('Delete this conversation?'))return;chats=chats.filter(x=>x.id!==c.id);if(active===c.id){active=null;render();}save();history();};wrap.append(b,del);h.append(wrap);}
}
function renderFolders(){const el=$('#folders');el.replaceChildren();const all=document.createElement('button');all.textContent='All conversations';all.onclick=()=>{selectedFolder='all';history();};el.append(all);for(const f of folders){const b=document.createElement('button');b.textContent='▸ '+f;b.onclick=()=>{selectedFolder=f;history();};el.append(b);}}
function renderPrompts(){const el=$('#promptLibrary');el.replaceChildren();for(const p of savedPrompts){const b=document.createElement('button');b.textContent=p.slice(0,70);b.onclick=()=>{prompt.value=p;resize();prompt.focus();};el.append(b);}}
$('#menu').onclick=()=>{history();renderFolders();renderPrompts();$('#sidebar').hidden=false;$('#overlay').hidden=false;};
$('#close').onclick=close;$('#overlay').onclick=()=>{close();$('#settings').hidden=true;};
$('#new').onclick=()=>{if(busy)return;active=null;prompt.value='';resize();clearPhoto();render();close();};
$('#theme').onclick=()=>{const dark=!document.body.classList.contains('dark');document.body.classList.toggle('dark',dark);localStorage.setItem(THEME,dark?'dark':'light');};
document.body.classList.toggle('dark',localStorage.getItem(THEME)==='dark');
$('#research').onclick=()=>{research=!research;$('#research').setAttribute('aria-pressed',String(research));$('#modeSelect').value=research?'research':'general';toast(research?'Web research enabled':'Web research disabled');};
$('#modeSelect').onchange=()=>{research=$('#modeSelect').value==='research';$('#research').setAttribute('aria-pressed',String(research));};
document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{$('#modeSelect').value=b.dataset.mode;research=b.dataset.mode==='research';$('#research').setAttribute('aria-pressed',String(research));prompt.focus();});
$('#attach').onclick=()=>$('#file').click();$('#remove').onclick=clearPhoto;
$('#file').onchange=async e=>{const f=e.target.files[0];if(!f)return;if(!f.type.startsWith('image/')||f.size>15*1024*1024){toast('Choose an image under 15 MB.');clearPhoto();return;}try{const bitmap=await createImageBitmap(f),scale=Math.min(1,1280/Math.max(bitmap.width,bitmap.height)),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();photo=canvas.toDataURL('image/jpeg',.82);$('#thumb').src=photo;$('#preview').hidden=false;}catch{toast('Could not read image.');clearPhoto();}};
function setBusy(v){busy=v;for(const s of ['#send','#mic','#attach','#research','#new','#modeSelect'])$(s).disabled=v;status(v?'Thinking':'Ready',v);}
async function send(value){
 let text=String(value||'').trim();if(busy||(!text&&!photo))return;if(!text)text='Describe and explain this image.';
 if(recognition){try{recognition.stop();}catch{}}
 const image=photo,mode=$('#modeSelect').value;let c=current();
 if(!c){c={id:id(),title:text.slice(0,48)||'New chat',messages:[],folder:selectedFolder==='all'?'':selectedFolder};active=c.id;chats.unshift(c);}
 saveChatTitle(c,text);
 const previous=c.messages.slice(-10).map(m=>({role:m.role,content:m.content}));
 c.messages.push({role:'user',content:text,...(image?{image}:{})});
 prompt.value='';resize();clearPhoto();prompt.blur();modeUI();add('user',text,image);const answer=add('assistant','Thinking…');setBusy(true);save();
 let result='';
 try{
  const r=await fetch(API,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({message:text,history:previous,image,research:research||mode==='research',mode,customInstructions:settings.instructions})});
  if(!r.ok){let msg='Request failed ('+r.status+')';try{msg=(await r.json()).error||msg;}catch{}throw Error(msg);}
  if(!r.body)throw Error('Empty response');
  const reader=r.body.getReader(),decoder=new TextDecoder();let buf='';
  function line(l){if(!l.startsWith('data:'))return;const raw=l.slice(5).trim();if(!raw||raw==='[DONE]')return;let d;try{d=JSON.parse(raw);}catch{return;}if(d.error)throw Error(d.error);if(d.status){status(d.status,true);if(!result)answer.textContent=d.status+'…';}
   const token=d.response??d.choices?.[0]?.delta?.content??d.delta?.text??d.text??'';
   if(typeof token==='string'&&token){result+=token;answer.innerHTML=formatText(result);status('Responding',true);bottom();}
  }
  while(true){const {value,done}=await reader.read();if(done)break;buf+=decoder.decode(value,{stream:true});const lines=buf.split('\n');buf=lines.pop()||'';for(const l of lines)line(l);}
  buf+=decoder.decode();if(buf)line(buf);if(!result.trim())throw Error('No answer received.');
  c.messages.push({role:'assistant',content:result});save();
 }catch(e){answer.textContent=(result?result+'\n\n':'')+'Error: '+e.message;toast('Request failed.');}
 finally{setBusy(false);bottom();}
}
function modeUI(){const home=!current()?.messages?.length;app.classList.toggle('home',home);$('#welcome').hidden=!home;}
$('#form').onsubmit=e=>{e.preventDefault();send(prompt.value);};prompt.oninput=()=>{resize();};prompt.onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();send(prompt.value);}};
document.querySelectorAll('[data-prompt]').forEach(b=>b.onclick=()=>send(b.dataset.prompt));
$('#chatSearch').oninput=history;
$('#searchOpen').onclick=()=>{history();$('#sidebar').hidden=false;$('#overlay').hidden=false;$('#chatSearch').focus();};
$('#newFolder').onclick=()=>{const f=promptFolder();if(f&&!folders.includes(f)){folders.push(f);localStorage.setItem(FOLDERS,JSON.stringify(folders));renderFolders();}};
function promptFolder(){return window.prompt('Folder name:')?.trim();}
$('#savePrompt').onclick=()=>{const p=prompt.value.trim();if(!p){toast('Type a prompt first.');return;}savedPrompts.unshift(p);savedPrompts=[...new Set(savedPrompts)].slice(0,50);localStorage.setItem(PROMPTS,JSON.stringify(savedPrompts));renderPrompts();toast('Prompt saved.');};
$('#exportAll').onclick=()=>download(new Blob([JSON.stringify(chats,null,2)],{type:'application/json'}),'jarvis-conversations.json');
$('#settingsOpen').onclick=()=>{$('#customInstructions').value=settings.instructions||'';$('#settings').hidden=false;};
$('#settingsClose').onclick=()=>$('#settings').hidden=true;
$('#saveSettings').onclick=()=>{settings.instructions=$('#customInstructions').value.trim().slice(0,4000);localStorage.setItem(SETTINGS,JSON.stringify(settings));$('#settings').hidden=true;toast('Settings saved.');};
function voiceUI(on){$('#mic').classList.toggle('listening',on);$('#mic').setAttribute('aria-pressed',String(on));$('#voiceIndicator').hidden=!on;if(on)status('Listening',true);else if(!busy)status('Ready');}
$('#mic').onclick=()=>{const SR=window.SpeechRecognition||window.webkitSpeechRecognition;if(!SR){toast('Voice input is not supported in this browser.');return;}if(busy)return;if(recognition){recognition.stop();return;}const rec=new SR();recognition=rec;rec.lang='en-IN';rec.interimResults=false;rec.continuous=false;rec.onstart=()=>voiceUI(true);rec.onresult=e=>{prompt.value=(prompt.value+' '+e.results[0][0].transcript).trim();resize();prompt.focus();};rec.onerror=e=>{if(e.error!=='aborted')toast('Voice input: '+e.error);};rec.onend=()=>{if(recognition===rec)recognition=null;voiceUI(false);};try{rec.start();}catch{recognition=null;voiceUI(false);toast('Microphone unavailable.');}};
let maxViewportHeight=window.innerHeight;
function viewport(){const v=window.visualViewport,h=v?.height||window.innerHeight;if(document.activeElement!==prompt)maxViewportHeight=Math.max(window.innerHeight,h);app.style.setProperty('--height',h+'px');app.style.setProperty('--top',(v?.offsetTop||0)+'px');app.classList.toggle('keyboard',document.activeElement===prompt&&(maxViewportHeight-h>100||window.innerHeight-h>100));}
window.visualViewport?.addEventListener('resize',viewport);window.visualViewport?.addEventListener('scroll',viewport);window.addEventListener('resize',viewport);prompt.addEventListener('focus',viewport);prompt.addEventListener('blur',()=>requestAnimationFrame(viewport));$('#send').addEventListener('pointerdown',e=>{if(document.activeElement===prompt)e.preventDefault();});document.addEventListener('keydown',e=>{if(e.key==='Escape'){close();$('#settings').hidden=true;}});
viewport();render();renderFolders();renderPrompts();
})();