import {devices} from './devices.mjs';
import {createCues} from './cues.mjs';
import {relayConfig} from './ice.mjs';
import {createShares} from './shares.mjs';
import http from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import {resolve, extname, sep} from 'node:path';
import {Store} from './store.mjs';
import {secret,equal,cookieToken,sessionCookie,HttpError} from './security.mjs';
const types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.webmanifest':'application/manifest+json','.png':'image/png','.svg':'image/svg+xml','.ico':'image/x-icon','.txt':'text/plain; charset=utf-8','.xml':'application/xml; charset=utf-8','.ttf':'font/ttf'};
const baseHeaders={'X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer','Permissions-Policy':'camera=(self), microphone=(self), display-capture=(self), geolocation=()','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; form-action 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'"};
function json(res,status,data,headers={}){res.writeHead(status,{...baseHeaders,'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store',...headers});res.end(JSON.stringify(data))}
async function body(req){
 if(!(req.headers['content-type']||'').toLowerCase().startsWith('application/json'))throw new HttpError(415,'JSON body required.');
 const len=Number(req.headers['content-length']||0);if(len>16384)throw new HttpError(413,'Request too large.');
 let size=0,parts=[];for await(const chunk of req){size+=chunk.length;if(size>16384)throw new HttpError(413,'Request too large.');parts.push(chunk)}
 try{const raw=JSON.parse(Buffer.concat(parts).toString('utf8'));if(raw===null||Array.isArray(raw)||typeof raw!=='object')throw new Error();return raw}catch{throw new HttpError(400,'Invalid JSON body.')}
}
function localOrigin(req){const host=req.headers.host||'';return /^(localhost|127\.0\.0\.1)(:\d{1,5})?$/.test(host)?'http://'+host:null}
export function createApp({database=':memory:',setupToken=secret(24),publicOrigin='',staticRoot=resolve('public')}={}){
 if(publicOrigin){const u=new URL(publicOrigin);if(u.protocol!=='https:'||u.origin!==publicOrigin)throw new Error('RELAY_PUBLIC_ORIGIN must be a bare HTTPS origin.')}
 const store=new Store(database),limits=new Map();
 const shares=createShares(store), cues=createCues(store);
 const ice=relayConfig(), registry=devices(store,Boolean(publicOrigin));
 function limit(key,max,ms=60000){const t=Date.now(),old=limits.get(key);if(old&&old.until>t){if(old.count>=max)throw new HttpError(429,'Too many requests. Please wait and retry.');old.count++}else limits.set(key,{count:1,until:t+ms})}
 const upkeep=setInterval(()=>{try{store.maintenance();shares.sweep();cues.sweep();for(const [k,v] of limits)if(v.until<Date.now())limits.delete(k)}catch(e){console.error('Maintenance failed:',e.message)}},60000);upkeep.unref();
 const server=http.createServer(async(req,res)=>{
  const method=req.method||'',ip=req.socket.remoteAddress||'unknown',origin=publicOrigin||localOrigin(req);
  try{
   if(typeof req.url!=='string'||req.url.length>4096||!req.url.startsWith('/'))throw new HttpError(400,'Invalid request target.');
   let path;try{path=new URL(req.url,'http://local.invalid').pathname;decodeURIComponent(path)}catch{throw new HttpError(400,'Malformed request target.')}
   if(!origin)throw new HttpError(400,'Unrecognized host. Use the configured origin.');
   if(path.startsWith('/api/')){
    limit('all:'+ip,1200);
    if(method!=='GET'&&method!=='POST')throw new HttpError(405,'Method not allowed.');
    if(method==='POST'&&req.headers.origin!==origin)throw new HttpError(403,'Request origin is not allowed.');
    store.maintenance();
    if(method==='GET'&&path==='/api/health')return json(res,200,{ok:true,product:'indus-relay',version:'0.5.0'});
    if(method==='GET'&&path==='/api/setup')return json(res,200,{initialized:store.initialized()});
    if(method==='POST'&&['/api/setup','/api/login','/api/register'].includes(path)){
     limit('auth:'+ip,30);const b=await body(req);let result;
     if(path==='/api/setup'){if(store.initialized())throw new HttpError(409,'Workspace already initialized.');if(typeof b.token!=='string'||!equal(b.token,setupToken))throw new HttpError(403,'Invalid setup token.');result=store.setup(b)}
     else if(path==='/api/login')result=store.login(b);else result=store.register(b);
     return json(res,200,{user:result.user},{'Set-Cookie':sessionCookie(result.token,Boolean(publicOrigin))})
    }
    const token=cookieToken(req.headers.cookie),user=store.auth(token);
    if(!user)throw new HttpError(401,'Sign in with an active enrollment.');
    if(path==='/api/devices'){
     if(method==='GET')return json(res,200,registry.list(user,req.headers.cookie));
     limit('devices:'+user.id,20);
     const data=await body(req),current=store.auth(token);
     if(!current)throw new HttpError(401,'Session expired.');
     const {cookie,...result}=registry.change(current,data);
     return json(res,200,result,cookie?{'Set-Cookie':cookie}:{});
    }
    if(method==='GET'&&path==='/api/me')return json(res,200,{user});
    if(method==='POST'&&path==='/api/logout'){store.logout(token,user);return json(res,200,{ok:true},{'Set-Cookie':sessionCookie('',Boolean(publicOrigin),true)})}
    if(method==='GET'&&path==='/api/rooms')return json(res,200,{rooms:store.rooms(user)});
    if(method==='POST'&&path==='/api/rooms'){limit('create:'+user.id,12);return json(res,201,store.createRoom(user,await body(req)))}
    if(method==='POST'&&path==='/api/join'){limit('join:'+user.id,12);return json(res,200,store.join(user,await body(req)))}
    if(method==='GET'&&path==='/api/licenses')return json(res,200,{licenses:store.licenses(user)});
    if(method==='POST'&&path==='/api/licenses'){limit('licenses:'+user.id,20);store.admin(user);return json(res,201,store.createLicense(user,await body(req)))}
    if(method==='GET'&&path==='/api/audit')return json(res,200,{audit:store.auditLog(user),stats:store.stats(user)});
    const match=path.match(/^\/api\/rooms\/([a-f0-9-]{36})(?:\/(invite|decision|messages|end|share|cues))?$/);
    if(match){const [,id,action]=match;if(method==='GET'&&!action)return json(res,200,{room:store.room(user,id)});
     if(method==='POST'){limit((action==='cues'?'cues:':'roomwrite:')+user.id,action==='cues'?300:120);const b=await body(req);
      if(action==='share'||action==='cues'){
       const current=store.auth(token);
       if(!current)throw new HttpError(401,'Session expired.');
       store.maintenance();
       if(action==='cues')return json(res,200,cues.exchange(current,token,id,b,()=>registry.requireReceiver(current,req.headers.cookie)));
       const result=shares.exchange(current,token,id,b);
       if(b.op==='setup')return json(res,200,ice());
       return json(res,200,result);
      }
      if(action==='invite')return json(res,200,store.rotateInvite(user,id));
      if(action==='decision')return json(res,200,store.decision(user,id,b));
      if(action==='messages')return json(res,201,store.send(user,id,b));
      if(action==='end')return json(res,200,store.end(user,id));
     }}
    const lic=path.match(/^\/api\/licenses\/([a-f0-9-]{36})\/(rotate|revoke)$/);
    if(lic&&method==='POST'){store.admin(user);await body(req);limit('licenses:'+user.id,20);return json(res,200,lic[2]==='rotate'?store.rotateLicense(user,lic[1]):store.revokeLicense(user,lic[1]))}
    throw new HttpError(404,'Endpoint not found.');
   }
   if(method!=='GET'&&method!=='HEAD')throw new HttpError(405,'Method not allowed.');
   const rel=path==='/'?'index.html':decodeURIComponent(path.slice(1));const root=resolve(staticRoot),file=resolve(root,rel);
   if(!file.startsWith(root+sep)||!types[extname(file)]||!(await stat(file).catch(()=>null))?.isFile())throw new HttpError(404,'File not found.');
   const content=await readFile(file);res.writeHead(200,{...baseHeaders,'Content-Type':types[extname(file)],'Cache-Control':'no-cache'});res.end(method==='HEAD'?undefined:content);
  }catch(e){if(!res.headersSent){if(!(e instanceof HttpError))console.error('Request failed:',e.message);json(res,e.status||500,{error:e.status?e.message:'Internal server error.'})}else res.end()}
 });
 server.requestTimeout=12000;server.headersTimeout=8000;
 server.on('close',()=>{clearInterval(upkeep);store.close()});
 return {server,store,setupToken};
}
