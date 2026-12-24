import {attachPresenter} from './presenter.mjs';
import {app,BrowserWindow,Menu,dialog,clipboard,ipcMain} from 'electron';
import {join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {probeWorkspace,isTrustedConnectSender,workspaceWebPreferences} from './policy.mjs';
import {startLocalWorkspace} from './runtime.mjs';
import {createWorkspaceWindow,guardWindow} from './window.mjs';
app.enableSandbox();
app.setAppUserModelId('com.induswebagency.relay');
if(!app.requestSingleInstanceLock()){app.quit()}else{launch()}
function launch(){
 const appRoot=fileURLToPath(new URL('.',import.meta.url)),runtimeRoot=join(appRoot,'runtime'),connectPath=join(appRoot,'connect.html'),connectUrl=pathToFileURL(connectPath).href;
 let presenter,win,connectWindow,localRuntime,origin=null,mode=null,quitting=false,switching=false,setupPrompt=false;
 const errorText=e=>e?.message||'Unexpected desktop error.';
 const showError=(title,e)=>dialog.showErrorBox(title,errorText(e));
 const validWindow=()=>win&&!win.isDestroyed();
 async function setupToken(){
  if(!validWindow()||!localRuntime||mode!=='local'||localRuntime.store.initialized()||setupPrompt)return;
  setupPrompt=true;
  try{
   const result=await dialog.showMessageBox(win,{type:'info',title:'First-time owner setup',message:'Copy your one-time setup token',detail:'Paste this token into the owner setup form in this window. Keep it private.\n\n'+localRuntime.setupToken,buttons:['Copy token','Close'],defaultId:0,cancelId:1,noLink:true});
   if(result.response===0&&localRuntime&&mode==='local'&&!localRuntime.store.initialized())clipboard.writeText(localRuntime.setupToken);
  }finally{setupPrompt=false}
 }
 function updateMenu(){
  const currentMode=mode==='local'?'Local workspace':mode==='remote'?'Connected workspace':'Workspace';
  const template=[
   {label:'Workspace',submenu:[{label:currentMode,enabled:false},{type:'separator'},{label:'Open local workspace',enabled:mode!=='local',click:()=>switchLocal().catch(e=>showError('Could not open local workspace',e))},{label:'Connect to HTTPS workspace…',click:()=>openConnect().catch(e=>showError('Could not open connection dialog',e))},{label:'Copy local workspace address',enabled:mode==='local',click:()=>{if(localRuntime && mode==='local')clipboard.writeText(localRuntime.origin)}},{label:'Owner setup token…',enabled:mode==='local',click:()=>setupToken().catch(e=>showError('Setup token unavailable',e))},{type:'separator'},{role:'quit'}]},
   {label:'Presenter',submenu:[{label:'Show presenter window',click:async()=>{
     try{
       if(!await presenter.show())await dialog.showMessageBox(win,{type:'info',message:'Allow prompts first',detail:'Open the same session on both devices. Ask the sender to select Request to send prompts, then choose Allow prompts on this PC.'});
     }catch(e){showError('Presenter unavailable',e)}
   }}]},
   {label:'Edit',submenu:[{role:'undo'},{role:'redo'},{type:'separator'},{role:'cut'},{role:'copy'},{role:'paste'},{role:'selectAll'}]},
   {label:'View',submenu:[{role:'resetZoom'},{role:'zoomIn'},{role:'zoomOut'}]},
   {label:'Help',submenu:[{label:'About INDUS RELAY',click:()=>dialog.showMessageBox(win,{type:'info',title:'INDUS RELAY',message:'INDUS RELAY Desktop '+app.getVersion(),detail:'Private visible team collaboration. Development preview. Approved screen sharing, calls and file exchange. No remote control or unattended access.'})}]}
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
 }
 async function startLocal(){
  if(!localRuntime)localRuntime=await startLocalWorkspace({runtimeRoot,database:join(app.getPath('userData'),'workspace','relay.sqlite')});
  return localRuntime;
 }
 async function stopLocal(){if(localRuntime){const previous=localRuntime;localRuntime=null;await previous.stop()}}
 async function openOrigin(next,kind){
  const previous=origin,previousMode=mode;
  origin=next;
  try{await win.loadURL(next);mode=kind;updateMenu();win.show()}
  catch(e){origin=previous;mode=previousMode;if(previous&&validWindow())await win.loadURL(previous).catch(()=>{});throw new Error('Could not open the workspace. Check the address and trusted TLS certificate.')}
 }
 async function switchLocal(){
  if(switching)return;switching=true;
  try{const local=await startLocal();await openOrigin(local.origin,'local');if(connectWindow&&!connectWindow.isDestroyed())connectWindow.close();await setupToken();}
  finally{switching=false}
 }
 async function switchRemote(value){
  if(switching)throw new Error('Another workspace is opening. Please wait.');
  switching=true;
  try{
   const next=await probeWorkspace(value);
   await openOrigin(next,'remote');
   await stopLocal();
   return {ok:true};
  }finally{switching=false}
 }
 async function openConnect(){
  if(connectWindow&&!connectWindow.isDestroyed()){connectWindow.focus();return}
  connectWindow=new BrowserWindow({title:'Connect to a workspace',width:500,height:440,minWidth:360,minHeight:400,parent:win,modal:true,show:false,backgroundColor:'#f5f5f0',autoHideMenuBar:true,webPreferences:{...workspaceWebPreferences,partition:'relay-connect',preload:join(appRoot,'connect.cjs')}});
  guardWindow(connectWindow,url=>url===connectUrl);connectWindow.removeMenu();
  connectWindow.on('closed',()=>{connectWindow=null});
  await connectWindow.loadFile(connectPath);connectWindow.show();
 }
 ipcMain.handle('relay:connect',async(event,value)=>{
  if(!isTrustedConnectSender(event,connectWindow,connectUrl))return {ok:false,error:'Unrecognized connection request.'};
  try{const result=await switchRemote(value);setTimeout(()=>{if(connectWindow&&!connectWindow.isDestroyed())connectWindow.close()},75);return result}
  catch(e){return {ok:false,error:errorText(e)}}
 });
 app.on('second-instance',()=>{if(validWindow()){if(win.isMinimized())win.restore();win.show();win.focus()}});
 app.whenReady().then(async()=>{
  win=createWorkspaceWindow({getOrigin:()=>origin,icon:join(runtimeRoot,'public','icon-512.png')});
  presenter=attachPresenter(win,()=>origin);
  win.on('closed',()=>{win=null});
  updateMenu();
  await switchLocal();
 }).catch(e=>{showError('INDUS RELAY startup error',e);app.quit()});
 app.on('window-all-closed',()=>app.quit());
 app.on('before-quit',event=>{
  if(quitting||!localRuntime)return;
  event.preventDefault();quitting=true;
  stopLocal().catch(e=>console.error('Local workspace failed to stop:',errorText(e))).finally(()=>app.quit());
 });
}
