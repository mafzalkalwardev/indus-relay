import {BrowserWindow,ipcMain} from 'electron';
import {fileURLToPath} from 'node:url';
import {allowedNavigation,isTrustedConnectSender,workspaceWebPreferences} from './policy.mjs';
import {guardWindow} from './window.mjs';

export function attachPresenter(owner,getOrigin){
  const url=new URL('./presenter.html',import.meta.url).href;
  const wc=owner.webContents;
  let win, content, ready=false;
  function close(){
    const old=win;
    win=null;
    if(old && !old.isDestroyed())old.destroy();
  }
  function reset(){content=null;close()}
  function render(){
    if(win && content && ready)
      win.webContents.send('presenter:content',...content);
  }
  function update(event,source,text){
    if(event.sender!==wc || !event.senderFrame || event.senderFrame!==wc.mainFrame ||
       !allowedNavigation(event.senderFrame.url,getOrigin()))return;
    if(typeof source!=='string'||source.length>180||typeof text!=='string'||text.length>500)return reset();
    content=[source,text];
    render();
  }
  function action(event,op,value){
    if(!isTrustedConnectSender(event,win,url))return;
    if(op==='ready'){ready=true;render();return}
    if(op==='pin'){
      win.setAlwaysOnTop(!win.isAlwaysOnTop());
      win.webContents.send('presenter:pinned',win.isAlwaysOnTop());
    }
    if(op==='opacity' && Number.isInteger(value) && value>=70 && value<=100)win.setOpacity(value/100);
    if(op==='hide')close();
    if(op==='disconnect'){
      reset();
      if(!wc.isDestroyed())wc.send('presenter:disconnect');
    }
  }
  ipcMain.on('presenter:update',update);
  ipcMain.on('presenter:action',action);
  wc.on('did-start-navigation',(_,details)=>{if(details.isMainFrame!==false)reset()});
  wc.on('render-process-gone',reset);
  owner.once('closed',()=>{
    reset();
    ipcMain.off('presenter:update',update);
    ipcMain.off('presenter:action',action);
  });
  return {
    get available(){return Boolean(content)},
    get window(){return win},
    async show(){
      if(!content || owner.isDestroyed() || !allowedNavigation(wc.getURL(),getOrigin()))return false;
      if(win){win.show();win.focus();return true}
      const view=new BrowserWindow({show:false,width:680,height:340,minWidth:390,minHeight:290,
        title:'INDUS RELAY • Presenter',backgroundColor:'#112735',
        webPreferences:{...workspaceWebPreferences,partition:'presenter-local',
          preload:fileURLToPath(new URL('./presenter.cjs',import.meta.url))}});
      ready=false;
      win=view;
      view.removeMenu();
      guardWindow(view,candidate=>candidate===url);
      view.on('closed',()=>{if(win===view)win=null});
      try{await view.loadURL(url)}catch(error){if(win!==view)return false;close();throw error}
      if(win!==view || !content)return false;
      render();
      view.show();
      return true;
    }
  };
}
