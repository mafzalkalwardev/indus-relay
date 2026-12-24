// Real Electron runtime test only. Isolated temporary data; no user workspace, external network or packaged user app.
import {app} from 'electron';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {startLocalWorkspace} from './runtime.mjs';
import {createWorkspaceWindow} from './window.mjs';
const root=dirname(fileURLToPath(import.meta.url));
app.enableSandbox();
app.on('window-all-closed',()=>{});
const tmp=await mkdtemp(join(tmpdir(),'relay-electron-smoke-'));app.setPath('userData',tmp);
let runtime,window;
try{
 await app.whenReady();
 runtime=await startLocalWorkspace({runtimeRoot:join(root,'runtime'),database:join(tmp,'test.sqlite')});
 window=createWorkspaceWindow({getOrigin:()=>runtime.origin,partition:'relay-smoke'});
 await window.loadURL(runtime.origin);
 const check=js=>window.webContents.executeJavaScript(js);
 const wait=async js=>{for(let i=0;i<150;i++){if(await check(js))return;await new Promise(r=>setTimeout(r,100))}throw Error('Browser condition timed out: '+js)};
 await wait('!!document.querySelector("form[data-form=setup]")');
 assert.equal(await check('typeof process'), 'undefined');
 assert.equal(await check('typeof require'), 'undefined');
 assert.equal(await check('typeof relayConnection'), 'undefined');
 assert.equal(await check('document.title.includes("INDUS RELAY")'),true);
 const setupData={token:runtime.setupToken,name:'Desktop Test',email:'desktop-test@example.test',password:'desktop-test-passphrase'};
 await check('(()=>{const f=document.querySelector("form[data-form=setup]"),v='+JSON.stringify(setupData)+';for(const [k,value] of Object.entries(v))f.elements[k].value=value;f.requestSubmit();return true})()');
 await wait('!!document.querySelector("[data-action=nav-licenses]")');
 const me=await check('fetch("/api/me").then(r=>r.json())');assert.equal(me.user.role,'admin');
 await check('window.open("https://example.invalid");true');
 assert.equal(window.webContents.getURL().startsWith(runtime.origin),true);
 assert.equal(window.webContents.getLastWebPreferences().sandbox,true);
 assert.equal(window.webContents.getLastWebPreferences().contextIsolation,true);
 assert.equal(window.webContents.getLastWebPreferences().nodeIntegration,false);
 window.destroy();window=null;
 const old=runtime.origin;await runtime.stop();runtime=null;
 await assert.rejects(fetch(old+'/api/health'));
 console.log('PASS: Electron window, first-run UI, owner setup, renderer isolation, blocked pop-up, local listener shutdown.');
}catch(e){console.error(e);process.exitCode=1}
finally{if(window&&!window.isDestroyed())window.destroy();if(runtime)await runtime.stop().catch(()=>{});await rm(tmp,{recursive:true,force:true}).catch(()=>{});app.exit(process.exitCode||0)}
