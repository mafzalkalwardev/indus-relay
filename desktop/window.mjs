import {fileURLToPath} from 'node:url';
import {BrowserWindow,desktopCapturer,dialog} from 'electron';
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
// The connection dialog keeps denyPermissions. Only the active workspace
// can ask, and each actual capture requires a fresh native choice.
function workspaceMedia(win,getOrigin) {
 const wc=win.webContents, ses=wc.session;
 let prompting=false;
 const trusted=origin=>!win.isDestroyed() && !wc.isDestroyed() && win.isVisible() &&
   getOrigin()===origin && allowedNavigation(wc.getURL(),origin);
 ses.setPermissionRequestHandler(async (source,permission,callback,details)=>{
   const origin=getOrigin();
   if(source!==wc || !trusted(origin) || prompting || !win.isFocused() ||
      !details.isMainFrame || !allowedNavigation(details.requestingUrl,origin)) return callback(false);
   // The display handler below enforces a user gesture and actual source choice.
   if(permission==='display-capture') return callback(true);
   const types=details.mediaTypes;
   if(permission!=='media'||!types?.length||!types.every(t=>['audio','video'].includes(t))) return callback(false);
   prompting=true;
   let allow=false;
   try {
     const devices=types.map(t=>t==='audio'?'microphone':'camera').join(' and ');
     const result=await dialog.showMessageBox(win,{type:'question',title:'Call permissions',
       message:'Allow this call to use your '+devices+'?',detail:origin,
       buttons:['Cancel','Allow once'],defaultId:0,cancelId:0});
     allow=result.response===1 && trusted(origin);
   } catch {} finally { prompting=false; }
   callback(allow);
 });
 ses.setDisplayMediaRequestHandler(async (request,callback)=>{
   const origin=getOrigin();
   if(prompting || !trusted(origin) || !win.isFocused() || request.frame!==wc.mainFrame ||
      !request.userGesture || !request.videoRequested || request.audioRequested) return callback({});
   prompting=true;
   let selected;
   try {
     const windows=await desktopCapturer.getSources({types:['window'],thumbnailSize:{width:320,height:180}});
     for (const source of windows) {
       if(!trusted(origin)) break;
       const result=await dialog.showMessageBox(win,{type:'question',title:'Select one window',
         message:'Share this window?',detail:source.name+'\nWith the participant at '+origin,
         icon:source.thumbnail,buttons:['Cancel','Next window','Share this window'],defaultId:0,cancelId:0});
       if(result.response===2) { selected=source; break; }
       if(result.response!==1) break;
     }
   } catch {} finally { prompting=false; }
   callback(selected && trusted(origin) && request.frame===wc.mainFrame ? {video:selected} : {});
 });
}
export function createWorkspaceWindow({getOrigin,show=false,icon,partition='persist:relay-desktop'}={}){
 const win=new BrowserWindow({title:'INDUS RELAY',width:1280,height:850,minWidth:360,minHeight:520,show,autoHideMenuBar:false,backgroundColor:'#f5f5f0',icon,webPreferences:{...workspaceWebPreferences,preload:fileURLToPath(new URL("./receiver.cjs",import.meta.url)),partition}});
 guardWindow(win,url=>allowedNavigation(url,getOrigin?.()));
 workspaceMedia(win,getOrigin);
 return win;
}
