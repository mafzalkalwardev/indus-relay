import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {once} from 'node:events';
import https from 'node:https';
import http from 'node:http';
import {randomUUID} from 'node:crypto';
import {startHosted} from './hosted.mjs';

test('hosted mode rejects missing configuration',()=>{
 assert.throws(()=>startHosted({}),/HTTPS/);
 assert.throws(()=>startHosted({RELAY_PUBLIC_ORIGIN:'https://example.org'}),/volume/);
 assert.throws(()=>startHosted({RELAY_PUBLIC_ORIGIN:'https://example.org',RELAY_VOLUME:tmpdir()}),/TOKEN/);
});
test('trusted TLS edge, two separate cookie jars, consent, restart and deletion',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'relay-https-'));
 let backend,edge;
 const close=s=>new Promise(r=>s?.listening?s.close(r):r());
 t.after(async()=>{await close(edge);await close(backend);rmSync(dir,{recursive:true,force:true})});
 execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-days','1','-subj','/CN=localhost','-addext','subjectAltName=IP:127.0.0.1','-keyout','key','-out','cert'],{cwd:dir,stdio:'ignore'});
 const cert=readFileSync(join(dir,'cert'));
 edge=https.createServer({cert,key:readFileSync(join(dir,'key'))},(req,res)=>{
  const upstream=http.request({host:'127.0.0.1',port:backend.address().port,path:req.url,method:req.method,headers:req.headers},r=>{res.writeHead(r.statusCode,r.headers);r.pipe(res)});
  upstream.on('error',()=>{res.writeHead(502);res.end()});
  req.pipe(upstream);
 });
 edge.listen(0,'127.0.0.1');await once(edge,'listening');
 const domain='127.0.0.1:'+edge.address().port,origin='https://'+domain,token=randomUUID();
 const reserve=http.createServer();reserve.listen(0,'127.0.0.1');await once(reserve,'listening');
 const config={RAILWAY_PUBLIC_DOMAIN:domain,RAILWAY_VOLUME_MOUNT_PATH:dir,PORT:reserve.address().port,RELAY_SETUP_TOKEN:token};
 await close(reserve);
 async function boot(){backend=startHosted(config,'127.0.0.1');await once(backend,'listening')}
 await boot();
 function client(){
  let cookie='';
  return async(path,data,status=200,source=origin)=>{
   const r=await new Promise((resolve,reject)=>{
    const req=https.request(origin+'/api/'+path,{ca:cert,agent:false,method:data?'POST':'GET',headers:{cookie,origin:source,'content-type':'application/json'}},resolve);
    req.on('error',reject);req.end(data?JSON.stringify(data):undefined);
   });
   let raw='';for await(const chunk of r)raw+=chunk;
   assert.equal(r.statusCode,status,path);
   const sc=r.headers['set-cookie']?.[0];
   if(sc){assert.match(sc,/HttpOnly; SameSite=Strict;.*; Secure/);cookie=sc.split(';')[0]}
   return JSON.parse(raw);
  };
 }
 const owner=client(),guest=client(),password=randomUUID();
 assert.equal((await owner('health')).product,'indus-relay');
 await owner('setup',{token,name:'Host',email:'host@example.test',password});
 await owner('licenses',{},403,'https://untrusted.example');
 const {key}=await owner('licenses',{label:'Pilot',capacity:1,days:1},201);
 const {user}=await guest('register',{name:'Guest',email:'guest@example.test',password,license:key});
 const {room,invite}=await owner('rooms',{title:'Pilot session'},201),path='rooms/'+room.id;
 await guest('join',{invite});
 await guest(path+'/messages',{body:'early',nonce:randomUUID()},403);
 await owner(path+'/decision',{action:'approve',userId:user.id});
 await guest(path+'/messages',{body:'hello',nonce:randomUUID()},201);
 assert.equal((await owner(path)).room.messages[0].body,'hello');
 await close(backend);await boot();
 assert.equal((await owner('setup')).initialized,true);
 await owner(path+'/messages',{body:'received',nonce:randomUUID()},201);
 assert.equal((await guest(path)).room.messages[1].body,'received');
 await guest(path+'/end',{});
 await close(backend);await boot();
 assert.deepEqual((await owner(path)).room.messages,[]);
});
