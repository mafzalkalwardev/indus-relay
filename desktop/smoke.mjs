import {attachPresenter} from './presenter.mjs';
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
async function runSmoke(){
const tmp=await mkdtemp(join(tmpdir(),'relay-electron-smoke-'));app.setPath('userData',tmp);
let runtime,window;
try{
 await app.whenReady();
 runtime=await startLocalWorkspace({runtimeRoot:join(root,'runtime'),database:join(tmp,'test.sqlite')});
 window=createWorkspaceWindow({getOrigin:()=>runtime.origin,partition:'relay-smoke'});
 const presenter=attachPresenter(window,()=>runtime.origin);
 await window.loadURL(runtime.origin);
 assert.equal(await presenter.show(),false);
 const check=js=>window.webContents.executeJavaScript(js);
 const wait=async js=>{for(let i=0;i<150;i++){if(await check(js))return;await new Promise(r=>setTimeout(r,100))}throw Error('Browser condition timed out: '+js)};
 await wait('!!document.querySelector("form[data-form=setup]")');
 assert.equal(await check('typeof process'), 'undefined');
 assert.equal(await check('typeof require'), 'undefined');
 assert.equal(await check('typeof relayConnection'), 'undefined');
 assert.equal(await check('document.title.includes("INDUS RELAY")'),true);

 const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 let second;
 async function page(width,height){
  const w=width===390?(second=createWorkspaceWindow({getOrigin:()=>runtime.origin,partition:'guest'})):window;
  if(w===second)await w.loadURL(runtime.origin);
  const evalJS=js=>w.webContents.executeJavaScript(js);
  const wait=async js=>{for(let i=0;i<100;i++){if(await evalJS(js))return;await sleep(130)}throw Error('Timeout waiting for '+js)};
  const size=async(width,height)=>{
   w.webContents.enableDeviceEmulation({screenPosition:'desktop',screenSize:{width,height},viewSize:{width,height},deviceScaleFactor:1,scale:1});
   await wait('innerWidth==='+width);
  };
  await size(width,height);
  const click=async selector=>{await wait('!!document.querySelector('+JSON.stringify(selector)+')');return evalJS('document.querySelector('+JSON.stringify(selector)+').click();true')};
  const submit=async (selector,values)=>{await wait('!!document.querySelector('+JSON.stringify(selector)+')');const src=JSON.stringify({selector,values});return evalJS('(()=>{const {selector,values}='+src+';const form=document.querySelector(selector);for(const [k,v] of Object.entries(values)){const input=form.elements[k];input.value=v;input.dispatchEvent(new Event("input",{bubbles:true}))}form.requestSubmit();return true})()')};
  const text=selector=>evalJS('document.querySelector('+JSON.stringify(selector)+')?.textContent');

  return {click,submit,text,evalJS,wait,size};
 }
 const owner=await page(1440,900);
 await owner.wait('!!document.querySelector("form[data-form=setup]")');
 await owner.submit('form[data-form=setup]',{token:runtime.setupToken,name:'Amina Khan',email:'amina@example.test',password:'browser-test-passphrase'});
 await owner.wait('document.body.innerText.includes("Sessions") && !!document.querySelector("[data-action=nav-licenses]")');
 await owner.click('[data-action=nav-licenses]');await owner.click('[data-action=create-license]');await owner.submit('form[data-form=create-license]',{label:'Design team',capacity:'1',days:'30'});
 await owner.wait('!!document.querySelector("#secret-key")');const key=await owner.text('#secret-key');assert.ok(key.startsWith('RL-'));await owner.click('[data-action=close-dialog]');
 await owner.click('[data-action=nav-sessions]');await owner.click('[data-action=create-room]');await owner.submit('form[data-form=create-room]',{title:'Design review'});
 await owner.wait('!!document.querySelector("#invite-code")');const invite=await owner.text('#invite-code');assert.ok(invite.length>=12);
 const guest=await page(390,844);
 await guest.click('[data-action=auth-register]');await guest.submit('form[data-form=register]',{name:'Bilal Shah',email:'bilal@example.test',password:'browser-test-guest-passphrase',license:key});
 await guest.wait('!!document.querySelector("[data-action=join-room]")');await guest.click('[data-action=join-room]');await guest.submit('form[data-form=join-room]',{invite});
 await guest.wait('document.body.innerText.includes("Awaiting approval")');assert.equal(await guest.evalJS('!!document.querySelector("#message-body")'),false);
 await owner.wait('!!document.querySelector("[data-action=approve]")');await owner.click('[data-action=approve]');
 await owner.wait('!!document.querySelector("#message-body")');await guest.wait('!!document.querySelector("#message-body")');
 await owner.submit('form[data-form=message]',{body:'Hi Bilal — could we review the homepage copy before the meeting?'});
 await guest.wait('document.querySelector(".message-thread")?.innerText.includes("homepage copy")');
 await guest.submit('form[data-form=message]',{body:'Absolutely. I have the revised draft ready and will walk through it with you.'});
 await owner.wait('document.querySelector(".message-thread")?.innerText.includes("revised draft")');
 await owner.submit('form[data-form=message]',{body:'Perfect. Let’s check the headline and accessibility notes first.'});
 await guest.wait('document.querySelector(".message-thread")?.innerText.includes("accessibility notes")');
 for(const width of [320,768,1024,1440]){await owner.size(width,900);await sleep(200);assert.equal(await owner.evalJS('document.documentElement.scrollWidth<=innerWidth'),true,'horizontal overflow at '+width)}
 
 const until=async fn=>{for(let i=0;i<120;i++){if(await fn())return;await sleep(100)}throw Error('Presenter timeout '+fn)};
 const cue=async (page,op)=>{
   const selector='#cue-slot [data-op='+op+']';
   await page.wait('document.querySelector("'+selector+'")?.closest("[hidden]")===null');
   await page.click(selector);
 };
 await cue(guest,'request');
 await cue(owner,'accept');
 await until(()=>presenter.available);
 assert.ok(!presenter.window);
 assert.equal(await presenter.show(),true);
 const view=presenter.window;
 const inspect=code=>view.webContents.executeJavaScript(code);
 await guest.evalJS('document.querySelector("#cue-slot textarea").value="Hello <strong>team</strong>"');
 await cue(guest,'send');
 await until(()=>inspect('document.querySelector("main").textContent==="Hello <strong>team</strong>"'));
 assert.equal(await inspect('document.querySelector("main").childElementCount'),0);
 await owner.click('.follow');
 await guest.click('[data-move=right]');
 await until(()=>inspect('document.querySelector("main").style.textAlign==="right"'));
 await owner.click('.follow');
 await until(()=>inspect('document.querySelector("main").style.textAlign===""'));
 console.log('PASS native formatting opt-in and reset');
 await inspect('document.querySelector("#pin").click()');
 await until(()=>view.isAlwaysOnTop());
 await inspect('document.querySelector("#opacity").value=80;document.querySelector("#opacity").dispatchEvent(new Event("input"))');
 if(process.platform==='win32')await until(()=>Math.abs(view.getOpacity()-0.8)<0.02);
 await inspect('document.querySelector("#size").value=54;document.querySelector("#size").dispatchEvent(new Event("input"))');
 assert.equal(await inspect('getComputedStyle(document.querySelector("main")).fontSize'),'54px');
 await inspect('document.querySelector("#hide").click()').catch(()=>{});
 await until(()=>view.isDestroyed());
 assert.equal(await presenter.show(),true);
 await until(()=>presenter.window.webContents.executeJavaScript('document.querySelector("main").textContent.includes("Hello")'));
 await presenter.window.webContents.executeJavaScript('document.querySelector("#stop").click()').catch(()=>{});
 await until(()=>!presenter.window);
 await guest.wait('document.querySelector("#cue-slot [data-op=request]").hidden===false');
 console.log('PASS native presenter consent, mobile delivery, pin, opacity, size, hide, reopen and disconnect');
 await owner.click('[data-action=end-room]');await owner.click('[data-action=confirm-end]');
 await guest.wait('document.body.innerText.includes("Its message content has been removed.")');
 assert.equal(await guest.evalJS('!!document.querySelector(".message-thread")'),false);

 second.destroy();
 console.log('PASS: enrollment, consent, two-way delivery, responsive widths and session closure');
 const me=await check('fetch("/api/me").then(r=>r.json())');assert.equal(me.user.role,'admin');
 assert.equal(await check('window.open("https://example.invalid") === null'),true);
 assert.equal(window.webContents.getURL().startsWith(runtime.origin),true);
 window.destroy();window=null;
 const old=runtime.origin;await runtime.stop();runtime=null;
 await assert.rejects(fetch(old+'/api/health'));
 console.log('PASS: Electron window, first-run UI, owner setup, renderer isolation, blocked pop-up, local listener shutdown.');
}catch(e){console.error(e);process.exitCode=1}
finally{if(window&&!window.isDestroyed())window.destroy();if(runtime)await runtime.stop().catch(()=>{});await rm(tmp,{recursive:true,force:true}).catch(()=>{});app.exit(process.exitCode||0)}
}
runSmoke().catch(error=>{console.error(error);app.exit(1)});
