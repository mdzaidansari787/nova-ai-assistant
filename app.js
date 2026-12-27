(() => {
'use strict';
const $=s=>document.querySelector(s), app=$('#app'), prompt=$('#prompt'), scroll=$('#scroll');
const URL='https://nova-ai-brain.zaiduu1911.workers.dev/api/chat';
const KEY='omnix_conversations_v1', THEME='omnix_theme_v1';
let chats=[], active=null, busy=false, photo='', research=false, recognition=null, toastTimer;
try { const a=JSON.parse(localStorage.getItem(KEY)||'[]'); if(Array.isArray(a)) chats=a; } catch {}
const id=()=>globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2);
function save(){try{localStorage.setItem(KEY,JSON.stringify(chats.slice(0,30)));}catch{toast('Storage full. Some history may not be saved.');}}
function toast(s){const e=$('#toast');e.textContent=s;e.style.display='block';clearTimeout(toastTimer);toastTimer=setTimeout(()=>e.style.display='none',3000);}
function status(s,thinking=false){$('#status').textContent='● '+s;app.classList.toggle('thinking',thinking);}
function current(){return chats.find(c=>c.id===active);}
function bottom(){scroll.scrollTop=scroll.scrollHeight;}
function mode(){const home=!current()?.messages?.length;app.classList.toggle('home',home);$('#welcome').hidden=!home;}
function resize(){prompt.style.height='auto';prompt.style.height=Math.min(prompt.scrollHeight,120)+'px';}
function clearPhoto(){photo='';$('#file').value='';$('#thumb').removeAttribute('src');$('#preview').hidden=true;}
function renderText(el,s){el.replaceChildren();const parts=String(s).split(/(https?:\/\/[^\s<>\[\]]+)/g);for(const p of parts){if(/^https?:\/\//.test(p)){const url=p.replace(/[.,;:!?)]+$/,'');const a=document.createElement('a');a.href=url;a.textContent=url;a.target='_blank';a.rel='noopener noreferrer';el.append(a,document.createTextNode(p.slice(url.length)));}else el.append(document.createTextNode(p));}}
function add(role,text,img){const row=document.createElement('div');row.className='message '+(role==='user'?'user':'assistant');let body;if(role==='user'){body=row;if(img){const im=document.createElement('img');im.src=img;im.alt='Attached photo';row.append(im);}row.append(document.createTextNode(text));}else{const logo=document.createElement('span');logo.className='mini';logo.textContent='✦';const wrap=document.createElement('div');wrap.className='answer';const name=document.createElement('b');name.textContent='OMNIX';body=document.createElement('div');renderText(body,text);wrap.append(name,body);row.append(logo,wrap);}$('#messages').append(row);bottom();return body;}
function render(){const m=$('#messages');m.replaceChildren();for(const x of current()?.messages||[])add(x.role,x.content,x.image);mode();bottom();}
function close(){ $('#sidebar').hidden=true;$('#overlay').hidden=true; }
function history(){const h=$('#history');h.replaceChildren();for(const c of chats){const b=document.createElement('button');b.textContent=c.title||'New chat';b.onclick=()=>{if(busy)return;active=c.id;clearPhoto();prompt.value='';resize();render();close();};h.append(b);const del=document.createElement('button');del.textContent='Delete: '+(c.title||'New chat');del.onclick=()=>{if(busy||!confirm('Delete this chat?'))return;chats=chats.filter(x=>x.id!==c.id);if(active===c.id){active=null;render();}save();history();};h.append(del);}}
$('#menu').onclick=()=>{prompt.blur();history();$('#sidebar').hidden=false;$('#overlay').hidden=false;};$('#close').onclick=close;$('#overlay').onclick=close;
$('#new').onclick=()=>{if(busy)return;active=null;prompt.value='';resize();clearPhoto();render();close();};
function theme(dark){document.body.classList.toggle('dark',dark);try{localStorage.setItem(THEME,dark?'dark':'light');}catch{}}
try{theme(localStorage.getItem(THEME)==='dark');}catch{}
$('#theme').onclick=()=>theme(!document.body.classList.contains('dark'));
$('#research').onclick=()=>{research=!research;$('#research').setAttribute('aria-pressed',String(research));};
$('#attach').onclick=()=>$('#file').click();$('#remove').onclick=clearPhoto;
$('#file').onchange=async e=>{const f=e.target.files[0];if(!f)return;if(!f.type.startsWith('image/')||f.size>15*1024*1024){toast('Choose an image under 15 MB.');clearPhoto();return;}try{const bitmap=await createImageBitmap(f);const scale=Math.min(1,1280/Math.max(bitmap.width,bitmap.height));const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();photo=canvas.toDataURL('image/jpeg',.82);$('#thumb').src=photo;$('#preview').hidden=false;}catch{toast('Could not read image. Try JPEG or PNG.');clearPhoto();}};
function setBusy(v){busy=v;for(const s of ['#send','#mic','#attach','#research','#new'])$(s).disabled=v;status(v?'Thinking':'Ready',v);}
async function send(value){let text=String(value||'').trim();if(busy||(!text&&!photo))return;if(!text)text='Describe and explain this image.';if(recognition){try{recognition.stop();}catch{}}const image=photo;let c=current();if(!c){c={id:id(),title:text.slice(0,42),messages:[]};active=c.id;chats.unshift(c);}const previous=c.messages.slice(-8).map(m=>({role:m.role,content:m.content}));c.messages.push({role:'user',content:text,...(image?{image}:{})});prompt.value='';resize();clearPhoto();prompt.blur();mode();add('user',text,image);const answer=add('assistant','Thinking…');setBusy(true);save();let result='';
try{const r=await fetch(URL,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({message:text,history:previous,image,research})});if(!r.ok){let msg='Request failed ('+r.status+')';try{msg=(await r.json()).error||msg;}catch{}throw Error(msg);}if(!r.body)throw Error('Empty response');const reader=r.body.getReader(),decoder=new TextDecoder();let buf='';function line(l){if(!l.startsWith('data:'))return;const raw=l.slice(5).trim();if(!raw||raw==='[DONE]')return;let d;try{d=JSON.parse(raw);}catch{return;}if(d.error)throw Error(d.error);if(d.status){status(d.status,true);if(!result)answer.textContent=d.status+'…';}const token=d.response??d.choices?.[0]?.delta?.content??d.delta?.text??d.text??'';if(typeof token==='string'&&token){result+=token;renderText(answer,result);status('Responding',true);bottom();}}
while(true){const {value,done}=await reader.read();if(done)break;buf+=decoder.decode(value,{stream:true});const lines=buf.split('\n');buf=lines.pop()||'';for(const l of lines)line(l);}buf+=decoder.decode();if(buf)line(buf);if(!result.trim())throw Error('No answer received.');c.messages.push({role:'assistant',content:result});save();
}catch(e){answer.textContent=(result?result+'\n\n':'')+'Error: '+e.message;toast('Request failed.');}finally{setBusy(false);bottom();}}
$('#form').onsubmit=e=>{e.preventDefault();send(prompt.value);};prompt.oninput=resize;prompt.onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();send(prompt.value);}};
document.querySelectorAll('[data-prompt]').forEach(b=>b.onclick=()=>send(b.dataset.prompt));

function voiceUI(on){
  $('#mic').classList.toggle('listening',on);
  $('#mic').setAttribute('aria-pressed',String(on));
  $('#voiceIndicator').hidden=!on;
  if(on)status('Listening',true);
  else if(!busy)status('Ready');
}
$('#mic').onclick=()=>{
  const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
  if(!SR){toast('Voice input is not supported in this browser.');return;}
  if(busy)return;
  if(recognition){recognition.stop();return;}
  const rec=new SR();recognition=rec;
  rec.lang='en-IN';rec.interimResults=false;rec.continuous=false;
  rec.onstart=()=>voiceUI(true);
  rec.onresult=e=>{
    prompt.value=(prompt.value+' '+e.results[0][0].transcript).trim();
    resize();prompt.focus();
  };
  rec.onerror=e=>{if(e.error!=='aborted')toast('Voice input: '+e.error);};
  rec.onend=()=>{if(recognition===rec)recognition=null;voiceUI(false);};
  try{rec.start();}catch{recognition=null;voiceUI(false);toast('Microphone unavailable.');}
};

let maxViewportHeight=window.innerHeight;
function viewport(){
  const v=window.visualViewport;
  const h=v?.height||window.innerHeight;
  if(document.activeElement!==prompt)maxViewportHeight=Math.max(window.innerHeight,h);
  const top=v?.offsetTop||0;
  app.style.setProperty('--height',h+'px');
  app.style.setProperty('--top',top+'px');
  const keyboard=document.activeElement===prompt &&
    (maxViewportHeight-h>100 || window.innerHeight-h>100);
  app.classList.toggle('keyboard',keyboard);
}
window.visualViewport?.addEventListener('resize',viewport);
window.visualViewport?.addEventListener('scroll',viewport);
window.addEventListener('resize',viewport);
prompt.addEventListener('focus',viewport);
prompt.addEventListener('blur',()=>requestAnimationFrame(viewport));
// Keep the keyboard from closing before the send click is delivered.
$('#send').addEventListener('pointerdown',e=>{if(document.activeElement===prompt)e.preventDefault();});
document.addEventListener('keydown',e=>{if(e.key==='Escape')close();});
viewport();render();
})();
