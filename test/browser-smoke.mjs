// Run explicitly: node test/browser-smoke.mjs (requires chromium on PATH).
import {spawn} from 'node:child_process';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import assert from 'node:assert/strict';
import {createApp} from '../server/app.mjs';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const temp=await mkdtemp(join(tmpdir(),'relay-browser-'));
const {server}=createApp({setupToken:'browser-test-token',staticRoot:resolve('public')});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+server.address().port;
const chrome=spawn(process.env.CHROMIUM||'chromium',['--headless=new','--no-sandbox','--disable-dev-shm-usage','--no-proxy-server','--remote-debugging-port=9228','--user-data-dir='+temp,'about:blank'],{stdio:'ignore'});
let ws;const errors=[];let seq=0;const pending=new Map();
async function until(fn,ms=10000){const deadline=Date.now()+ms;let last;while(Date.now()<deadline){try{last=await fn();if(last)return last}catch(e){last=e}await sleep(120)}throw new Error('Timed out: '+String(last))}
async function send(method,params={},sessionId){const id=++seq;return new Promise((res,rej)=>{pending.set(id,{res,rej});ws.send(JSON.stringify({id,method,params,...(sessionId?{sessionId}:{})}));setTimeout(()=>{if(pending.delete(id))rej(new Error('CDP timeout '+method))},10000).unref()})}
try{
 const version=await until(async()=>{const r=await fetch('http://127.0.0.1:9228/json/version');return r.json()});
 ws=new WebSocket(version.webSocketDebuggerUrl);await new Promise((res,rej)=>{ws.addEventListener('open',res,{once:true});ws.addEventListener('error',rej,{once:true})});
 ws.addEventListener('message',event=>{const msg=JSON.parse(event.data);if(msg.id){const p=pending.get(msg.id);if(p){pending.delete(msg.id);if(msg.error)p.rej(new Error(msg.error.message));else p.res(msg.result)}}if(msg.method==='Runtime.exceptionThrown')errors.push(msg.params.exceptionDetails.text)});
 async function page(width,height){
  const {browserContextId}=await send('Target.createBrowserContext');
  const {targetId}=await send('Target.createTarget',{url:'about:blank',browserContextId});
  const {sessionId}=await send('Target.attachToTarget',{targetId,flatten:true});
  const call=(m,p={})=>send(m,p,sessionId);
  await call('Runtime.enable');await call('Page.enable');await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});await call('Page.navigate',{url:origin});
  const evalJS=async expression=>{const r=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw new Error('Browser eval: '+r.exceptionDetails.text);return r.result.value};
  const wait=expression=>until(()=>evalJS(expression));
  const click=async selector=>{await wait('!!document.querySelector('+JSON.stringify(selector)+')');return evalJS('document.querySelector('+JSON.stringify(selector)+').click();true')};
  const submit=async (selector,values)=>{await wait('!!document.querySelector('+JSON.stringify(selector)+')');const src=JSON.stringify({selector,values});return evalJS('(()=>{const {selector,values}='+src+';const form=document.querySelector(selector);for(const [k,v] of Object.entries(values)){const input=form.elements[k];input.value=v;input.dispatchEvent(new Event("input",{bubbles:true}))}form.requestSubmit();return true})()')};
  const text=selector=>evalJS('document.querySelector('+JSON.stringify(selector)+')?.textContent');
  const screenshot=async name=>{await sleep(400);await evalJS('document.fonts.ready.then(()=>true)');const {data}=await call('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});await writeFile('docs/media/'+name+'.png',Buffer.from(data,'base64'))};
  const size=async(w,h)=>call('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:1,mobile:false});
  return {call,evalJS,wait,click,submit,text,screenshot,size};
 }
 const owner=await page(1440,900);
 await owner.wait('!!document.querySelector("form[data-form=setup]")');
 await owner.submit('form[data-form=setup]',{token:'browser-test-token',name:'Amina Khan',email:'amina@example.test',password:'browser-test-passphrase'});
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
 await owner.screenshot('desktop');await guest.screenshot('phone');
 await owner.click('[data-action=end-room]');await owner.click('[data-action=confirm-end]');
 await guest.wait('document.body.innerText.includes("Its message content has been removed.")');
 assert.equal(await guest.evalJS('!!document.querySelector(".message-thread")'),false);
 assert.equal(errors.length,0,'browser exceptions: '+errors.join('; '));
 console.log('PASS: actual two-user browser flow, 320/768/1024/1440 no horizontal overflow, screenshot capture, message removal and no browser exceptions.');
}finally{ws?.close();chrome.kill('SIGTERM');await new Promise(r=>server.close(r));await sleep(350);await rm(temp,{recursive:true,force:true}).catch(()=>{})}
