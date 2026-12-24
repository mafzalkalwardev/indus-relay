// Isolated preload. No desktop API is exposed to workspace scripts.
const {ipcRenderer}=require('electron');
window.addEventListener('DOMContentLoaded',()=>{
  const panel=()=>document.querySelector('#cue-slot [data-view="display"]:not([hidden])');
  let previous='';
  function sync(){
    const node=panel();
    const source=node?.closest('.cues')?.querySelector('.cue-status')?.textContent;
    const text=node?.querySelector('.cue-output')?.textContent;
    const format=node?.querySelector('.cue-output')?.dataset.format||'';
    const next=source && text ? JSON.stringify([source,text,format]) : '';
    if(previous===next)return;
    previous=next;
    ipcRenderer.send('presenter:update',next?source:null,next?text:null,format);
  }
  new MutationObserver(sync).observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['hidden','data-format']});
  sync();
  ipcRenderer.on('presenter:disconnect',()=>panel()?.closest('.cues')?.querySelector('[data-op="stop"]:not([hidden])')?.click());
});