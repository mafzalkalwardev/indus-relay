const {ipcRenderer}=require('electron');
window.addEventListener('DOMContentLoaded',()=>{
  const el=id=>document.getElementById(id), body=document.querySelector('main');
  const send=(action,value)=>ipcRenderer.send('presenter:action',action,value);
  el('size').oninput=()=>{
    const size=el('size').value;
    body.style.fontSize=size+'px';
    el('pixels').value=size+' px';
  };
  el('opacity').oninput=()=>{
    const opacity=Number(el('opacity').value);
    el('percent').value=opacity+'%';
    send('opacity',opacity);
  };
  el('pin').onclick=()=>send('pin');
  el('hide').onclick=()=>send('hide');
  el('stop').onclick=()=>send('disconnect');
  ipcRenderer.on('presenter:pinned',(_,on)=>el('pin').setAttribute('aria-pressed',String(on)));
  ipcRenderer.on('presenter:content',(_,source,text)=>{
    el('source').textContent=source;
    if(body.textContent!==text){body.textContent=text;body.scrollTop=0}
  });
  send("ready");
});