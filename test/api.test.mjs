import test from 'node:test';
import assert from 'node:assert/strict';
import {createApp} from '../server/app.mjs';
import {randomUUID} from 'node:crypto';
const pass='test-strong-passphrase-not-production';
async function fixture(t){
 const app=createApp({setupToken:'only-test-setup-token'});
 await new Promise(r=>app.server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+app.server.address().port;
 t.after(()=>new Promise(r=>app.server.close(r)));
 function client(){let cookie='';return async(path,method='GET',data={},extra={})=>{
 const headers={...extra};if(cookie)headers.cookie=cookie;if(method==='POST'){headers['Content-Type']='application/json';headers.Origin=extra.Origin||url}
 const r=await fetch(url+path,{method,headers,body:method==='POST'?JSON.stringify(data):undefined});const sc=r.headers.get('set-cookie');if(sc)cookie=sc.split(';')[0];return {status:r.status,headers:r.headers,data:await r.json()}
 }}
 const owner=client(),guest=client(),other=client();
 const setup=()=>owner('/api/setup','POST',{token:'only-test-setup-token',name:'Owner',email:'owner@example.test',password:pass});
 const license=async(capacity=2,days=30)=>(await owner('/api/licenses','POST',{label:'Office test',capacity,days})).data;
 const register=(c,email,key,name='Member')=>c('/api/register','POST',{name,email,password:pass,license:key});
 return {app,owner,guest,other,setup,license,register};
}
test('setup gate, secure cookie, login, session logout and no plaintext passwords',async t=>{
 const {app,owner,setup}=await fixture(t);
 assert.equal((await owner('/api/setup')).data.initialized,false);
 assert.equal((await owner('/api/setup','POST',{token:'bad'})).status,403);
 const result=await setup();assert.equal(result.status,200);assert.match(result.headers.get('set-cookie'),/HttpOnly; SameSite=Strict/);
 assert.equal((await owner('/api/me')).data.user.role,'admin');assert.equal((await setup()).status,409);
 const u=app.store.get('SELECT * FROM users');assert.notEqual(u.password_hash,pass);assert.equal(u.password_hash.length,161);
 assert.equal((await owner('/api/logout','POST')).status,200);assert.equal((await owner('/api/me')).status,401);
 assert.equal((await owner('/api/login','POST',{email:'owner@example.test',password:'incorrect-password'})).status,401);
 assert.equal((await owner('/api/login','POST',{email:'owner@example.test',password:pass})).status,200);
});
test('licenses enforce capacity, rotate keys and revoke active sessions',async t=>{
 const {app,owner,guest,other,setup,license,register}=await fixture(t);await setup();const l=await license(1);
 assert.ok(l.key.startsWith('RL-'));assert.notEqual(app.store.get('SELECT key_hash FROM licenses WHERE id=?',l.id).key_hash,l.key);
 const rotate=await owner('/api/licenses/'+l.id+'/rotate','POST');assert.equal(rotate.status,200);assert.notEqual(rotate.data.key,l.key);
 assert.equal((await register(guest,'guest@example.test',l.key)).status,403);
 assert.equal((await register(guest,'guest@example.test',rotate.data.key)).status,200);
 assert.equal((await register(other,'other@example.test',rotate.data.key)).status,403);
 assert.equal((await guest('/api/licenses')).status,403);
 const room=(await guest('/api/rooms','POST',{title:'Team room'})).data.room;
 assert.equal((await owner('/api/licenses/'+l.id+'/revoke','POST')).status,200);
 assert.equal((await guest('/api/me')).status,401);assert.equal(app.store.get('SELECT status FROM rooms WHERE id=?',room.id).status,'closed');
 assert.equal((await guest('/api/login','POST',{email:'guest@example.test',password:pass})).status,401);
});
test('explicit join, deny unapproved messages, approve and send both ways, isolate and erase',async t=>{
 const {app,owner,guest,other,setup,license,register}=await fixture(t);await setup();const l=await license();
 await register(guest,'guest@example.test',l.key,'Guest');await register(other,'other@example.test',l.key,'Another');
 const {room,invite}=(await owner('/api/rooms','POST',{title:'Presentation team'})).data;
 const path='/api/rooms/'+room.id;
 assert.equal((await guest(path)).status,404);assert.equal((await other(path)).status,404);
 const pending=await guest('/api/join','POST',{invite});assert.equal(pending.data.room.access,'pending');assert.deepEqual(pending.data.room.messages,[]);
 const guestId=(await guest('/api/me')).data.user.id;
 const m={body:'Authorized test message',nonce:randomUUID()};
 assert.equal((await guest(path+'/messages','POST',m)).status,403);
 assert.equal((await owner(path+'/messages','POST',m)).status,403);
 assert.equal((await guest(path+'/decision','POST',{userId:guestId,action:'approve'})).status,404);
 assert.equal((await owner(path+'/decision','POST',{userId:guestId,action:'approve'})).status,200);
 assert.equal((await guest(path)).data.room.status,'active');
 const sent=await guest(path+'/messages','POST',m);assert.equal(sent.status,201);
 assert.equal((await guest(path+'/messages','POST',m)).data.id,sent.data.id);
 assert.equal((await owner(path)).data.room.messages[0].body,m.body);
 assert.equal((await owner(path+'/messages','POST',{body:'Acknowledged',nonce:randomUUID()})).status,201);
 assert.deepEqual((await guest(path)).data.room.messages.map(x=>x.body),[m.body,'Acknowledged']);
 assert.equal((await other(path+'/messages','POST',m)).status,404);
 assert.equal((await guest(path+'/end','POST')).status,200);
 assert.equal((await owner(path)).data.room.status,'closed');
 assert.deepEqual((await guest(path)).data.room.messages,[]);
 assert.equal(app.store.get('SELECT COUNT(*) count FROM messages').count,0);
 assert.equal((await owner(path+'/messages','POST',{body:'Late',nonce:randomUUID()})).status,403);
 const audit=JSON.stringify((await owner('/api/audit')).data);assert.ok(!audit.includes(m.body));assert.ok(audit.includes('room_ended'));
});
test('expiry, invite rotation, rejection and acceptance boundaries',async t=>{
 const {app,owner,guest,setup,license,register}=await fixture(t);await setup();const l=await license();await register(guest,'g@example.test',l.key);
 const {room,invite}=(await owner('/api/rooms','POST',{title:'Room number 2'})).data;const path='/api/rooms/'+room.id;
 const rotated=await owner(path+'/invite','POST');assert.equal((await guest('/api/join','POST',{invite})).status,404);
 assert.equal((await guest('/api/join','POST',{invite:rotated.data.invite})).status,200);
 const guestId=(await guest('/api/me')).data.user.id;
 assert.equal((await owner(path+'/decision','POST',{userId:guestId,action:'reject'})).status,200);
 assert.equal((await guest(path)).data.room.access,'rejected');
 app.store.run('UPDATE rooms SET invite_expires=? WHERE id=?',Date.now()-1,room.id);
 assert.equal((await guest('/api/join','POST',{invite:rotated.data.invite})).status,404);
 app.store.run('UPDATE rooms SET expires=? WHERE id=?',Date.now()-1,room.id);
 assert.equal((await owner(path)).data.room.status,'closed');
});
test('CSRF, role access, input limits, and headers',async t=>{
 const {owner,setup}=await fixture(t);await setup();
 const res=await owner('/api/rooms','POST',{title:'Bad origin'},{Origin:'https://untrusted.example'});
 assert.equal(res.status,403);
 assert.equal((await owner('/api/rooms','POST',{title:'x'})).status,400);
 assert.equal((await owner('/api/licenses','POST',{label:'Bad cap',capacity:200,days:365})).status,400);
 assert.equal((await owner('/api/rooms','POST',{title:'x'.repeat(18000)})).status,413);
 const health=await owner('/api/health');assert.equal(health.status,200);assert.equal(health.data.product,'indus-relay');assert.equal(health.headers.get('x-frame-options'),'DENY');assert.match(health.headers.get('content-security-policy'),/frame-ancestors 'none'/);
});
