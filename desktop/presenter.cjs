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
  let previous='';
  ipcRenderer.on('presenter:content',(_,source,text,f)=>{
    const signature=JSON.stringify(f);
    if(previous!==signature){
      previous=signature;
      body.style.fontSize=(f?f.size:el('size').value)+'px';
      body.style.color=f?f.color:'';
      body.style.opacity=f?f.opacity/100:1;
      body.style.textAlign=f?['left','center','right'][f.x+1]:'';
      body.style.alignContent=f?['safe start','safe center','safe end'][f.y+1]:'';
      const [r,g,b]=(f?.color||'#ffffff').slice(1).match(/../g).map(v=>parseInt(v,16));
      body.style.background=r*.299+g*.587+b*.114>145?'#0d1932':'#ffffff';
    }
    el('source').textContent=source;
    if(body.textContent!==text){body.textContent=text;body.scrollTop=0}
  });
  send("ready");
});