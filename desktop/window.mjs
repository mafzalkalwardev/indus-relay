import {BrowserWindow} from 'electron';
import {allowedNavigation,workspaceWebPreferences} from './policy.mjs';
export function denyPermissions(webContents){
 const ses=webContents.session;
 ses.setPermissionRequestHandler((_webContents,_permission,callback)=>callback(false));
 ses.setPermissionCheckHandler(()=>false);
 ses.setDisplayMediaRequestHandler((_request,callback)=>callback(null));
}
export function guardWindow(window,isAllowed){
 const wc=window.webContents;
 denyPermissions(wc);
 wc.setWindowOpenHandler(()=>({action:'deny'}));
 for(const name of ['will-navigate','will-redirect'])wc.on(name,(event,url)=>{if(!isAllowed(event.url||url))event.preventDefault()});
 wc.on('will-attach-webview',event=>event.preventDefault());
}
export function createWorkspaceWindow({getOrigin,show=false,icon,partition='persist:relay-desktop'}={}){
 const win=new BrowserWindow({title:'INDUS RELAY',width:1280,height:850,minWidth:360,minHeight:520,show,autoHideMenuBar:false,backgroundColor:'#f5f5f0',icon,webPreferences:{...workspaceWebPreferences,partition}});
 guardWindow(win,url=>allowedNavigation(url,getOrigin?.()));
 return win;
}
