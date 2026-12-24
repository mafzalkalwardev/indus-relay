import test from 'node:test';import assert from 'node:assert/strict';import {createApp} from '../server/app.mjs';import {mkdtemp,rm} from 'node:fs/promises';import {join,resolve} from 'node:path';import {tmpdir} from 'node:os';
async function boot(options){const app=createApp(options);await new Promise(r=>app.server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+app.server.address().port;return {...app,url,stop:()=>new Promise(r=>app.server.close(r))}}
test('real HTTP entrypoint serves UI, fonts, manifest, icons; no API caching',async t=>{
 const a=await boot({staticRoot:resolve('public')});t.after(a.stop);
 const files={'/':'text/html','/styles.css':'text/css','/app.js':'text/javascript','/manifest.webmanifest':'application/manifest+json','/sw.js':'text/javascript','/icon-512.png':'image/png','/icon-192.png':'image/png','/og.png':'image/png','/fonts/DMSans_400Regular.ttf':'font/ttf','/robots.txt':'text/plain'};
 for(const [path,type] of Object.entries(files)){const r=await fetch(a.url+path);assert.equal(r.status,200,path);assert.ok(r.headers.get('content-type').startsWith(type),path);assert.ok((await r.arrayBuffer()).byteLength>0,path);}
 const html=await (await fetch(a.url+'/')).text();assert.match(html,/INDUS RELAY/);assert.match(html,/noindex,nofollow/);
 const manifest=await (await fetch(a.url+'/manifest.webmanifest')).json();assert.equal(manifest.display,'standalone');assert.equal(manifest.icons.length,2);
 const api=await fetch(a.url+'/api/setup');assert.equal(api.headers.get('cache-control'),'no-store');assert.equal((await api.json()).initialized,false);
 assert.equal((await fetch(a.url+'/nonexistent')).status,404);
 assert.equal((await fetch(a.url+'/%E0%A4%A')).status,400);
});
test('owner and license metadata persist across process reopen while secrets remain hashed',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'relay-persist-'));let a; t.after(async()=>{if(a)await a.stop();await rm(dir,{recursive:true,force:true})});
 const database=join(dir,'relay.sqlite');
 a=await boot({database,setupToken:'persist-test-token'});const pass='persist-test-passphrase';
 const result=a.store.setup({name:'Owner Test',email:'owner@test.example',password:pass}),key=a.store.createLicense(result.user,{label:'Test license',capacity:1,days:30});
 await a.stop();a=null;a=await boot({database,setupToken:'other-test-token'});
 assert.equal(a.store.initialized(),true);assert.equal(a.store.auth(result.token).role,'admin');assert.equal(a.store.login({email:'owner@test.example',password:pass}).user.name,'Owner Test');
 const licenses=a.store.licenses(result.user);assert.equal(licenses.length,1);assert.equal(licenses[0].label,'Test license');assert.equal('key' in licenses[0],false);assert.notEqual(a.store.get('SELECT key_hash FROM licenses').key_hash,key.key);
});
