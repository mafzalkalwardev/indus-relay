const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('relayConnection',{
 connect:(origin)=>ipcRenderer.invoke('relay:connect',typeof origin==='string'?origin:'')
});
