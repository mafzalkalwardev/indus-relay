import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createApp } from '../server/app.mjs';
import { createShares } from '../server/shares.mjs';

function fixture(t) {
  const { store, server } = createApp();
  t.after(() => server.listening ? server.close() : store.close());
  const account = name => ({ name, email:name+'@example.test', password:randomUUID() });
  const host = store.setup(account('Host'));
  const license = store.createLicense(host.user, { label:'team', days:1, capacity:2 });
  const guest = store.register({ ...account('Guest'), license:license.key });
  const other = store.register({ ...account('Other'), license:license.key });
  const { room:{ id }, invite } = store.createRoom(host.user,{ title:'Share test' });
  store.join(guest.user,{invite});
  const approve = () => store.decision(host.user,id,{userId:guest.user.id,action:'approve'});
  return { store, server, host, guest, other, id, approve, license };
}

test('approval, roles, tab binding, video only, stop, expiry and stale requests', t => {
  const {store,host,guest,other,id,approve} = fixture(t);
  let time = Date.now();
  const { exchange } = createShares(store, () => time);
  const a = randomUUID(), b = randomUUID();
  const call = (who, tab, op, share, sdp) => exchange(who.user,who.token,id,{tab,op,share,sdp});
  assert.throws(() => call(host,a,'request'));
  approve();
  assert.throws(() => call(other,b,'poll'));
  const { share } = call(host,a,'request');
  const video = 'v=0\r\nm=video 9 RTP/AVP 96\r\na=sendonly\r\n';
  assert.throws(() => call(guest,b,'request'));
  assert.throws(() => call(host,a,'accept',share));
  assert.throws(() => call(host,a,'offer',share,video));
  call(guest,b,'accept',share);
  assert.throws(() => call(host,a,'offer',share,video+'m=audio 9 RTP/AVP 0'));
  assert.throws(() => call(guest,b,'offer',share,video));
  call(host,a,'offer',share,video);
  assert.equal(call(guest,randomUUID(),'poll').role,'busy');
  assert.equal(call(guest,b,'poll').sdp,video);
  assert.throws(() => call(guest,b,'answer',share,video));
  call(guest,b,'answer',share,video.replace('sendonly','recvonly'));
  assert.ok(call(host,a,'poll').sdp);
  call(guest,b,'stop',share);
  assert.equal(call(host,a,'poll').role,'idle');
  call(host,a,'request');
  assert.throws(() => call(guest,b,'accept',share));
  time += 13000;
  assert.equal(call(guest,b,'poll').role,'idle');
  const next = call(host,a,'request');
  call(host,a,'stop',next.share);
  assert.equal(call(guest,b,'poll').role,'idle');
});

test('share endpoint enforces origin, authentication, revocation and room closure', async t => {
  const {server,store,host,guest,id,approve,license} = fixture(t);
  approve();
  await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
  const url = 'http://127.0.0.1:'+server.address().port;
  const send = async (token,origin=url) => {
    const res = await fetch(url+'/api/rooms/'+id+'/share',{
      method:'POST', headers:{ origin, cookie:'relay_session='+token, 'Content-Type':'application/json' },
      body:JSON.stringify({op:'poll',tab:randomUUID()})
    });
    await res.json();
    return res.status;
  };
  assert.equal(await send(''),401);
  assert.equal(await send(host.token,'https://example.invalid'),403);
  assert.equal(await send(guest.token),200);
  store.revokeLicense(host.user,license.id);
  assert.equal(await send(guest.token),401);
  assert.equal(await send(host.token),403);
});

test('file and call requests enforce size, names and agreed media', t => {
  const { store, host, guest, id, approve } = fixture(t);
  approve();
  const a=randomUUID(), b=randomUUID();
  const {exchange}=createShares(store);
  const send = data=>exchange(host.user, host.token, id, {tab:a,...data});
  const file={name:'sample.txt',size:5,hash:'a'.repeat(64)};
  for (const change of [{name:'../sample.txt'},{name:'test.exe'},{size:0},{size:10485761},{hash:'bad'}]) {
    assert.throws(()=>send({op:'request',kind:'file',file:{...file,...change}}));
  }
  for (const kind of ['voice','video','file']) {
    const {share}=send({op:'request',kind,file});
    exchange(guest.user,guest.token,id,{op:'accept',share,tab:b});
    assert.throws(()=>send({op:'offer',share,sdp:'v=0\\r\\nm=video 9 RTP/AVP 96\\r\\na=sendonly\\r\\n'}));
    send({op:'stop',share});
  }
});

test('three activities are independent and connection setup requires both approvals', t => {
  const { store, host, guest, id, approve } = fixture(t);
  const { exchange } = createShares(store);
  const a = randomUUID(), b = randomUUID();
  const call=(who,tab,data)=>exchange(who.user,who.token,id,{tab,...data});
  assert.throws(()=>call(guest,b,{op:'sync'}));
  approve();
  assert.throws(()=>call(host,a,{op:'request',lane:'file',kind:'voice'}));
  for (const lane of ['call','screen','file']) {
    const {share}=call(host,a,{op:'request',lane,kind:lane==='call'?'video':lane,
      file:{name:'doc.txt',hash:'a'.repeat(64),size:123}});
    assert.throws(()=>call(host,a,{op:'setup',lane,share}));
    call(guest,b,{op:'accept',lane,share});
    assert.throws(()=>call(host,randomUUID(),{op:'setup',lane,share}));
    assert.doesNotThrow(()=>call(host,a,{op:'setup',lane,share}));
  }
  const before=call(host,a,{op:'sync'});
  assert.throws(()=>call(guest,b,{op:'stop',lane:'call',share:before.file.share}));
  call(guest,b,{op:'stop',lane:'screen',share:before.screen.share});
  const after=call(host,a,{op:'sync'});
  assert.equal(after.screen.role,'idle');
  assert.deepEqual(after.file,before.file);
  assert.deepEqual(after.call,before.call);
  store.end(host.user,id);
  assert.throws(()=>call(guest,b,{op:'sync'}));
});

import { relayConfig } from '../server/ice.mjs';
test('direct by default, ephemeral relay credentials, invalid settings fail closed',()=>{
  assert.deepEqual(relayConfig({})(),{iceServers:[]});
  const env={RELAY_TURN_URLS:'turn:example.test:3478?transport=udp,turns:example.test:5349',RELAY_TURN_SECRET:randomUUID(),RELAY_TURN_ONLY:'true'};
  const config=relayConfig(env);
  const first=config(),second=config();
  assert.equal(first.iceTransportPolicy,'relay');
  assert.equal(first.iceServers[0].urls.length,2);
  assert.notEqual(first.iceServers[0].credential,second.iceServers[0].credential);
  assert.ok(!JSON.stringify(first).includes(env.RELAY_TURN_SECRET));
  assert.throws(()=>relayConfig({...env,RELAY_TURN_URLS:'https://example.com'}));
  assert.throws(()=>relayConfig({...env,RELAY_TURN_SECRET:''}));
});

import { createCues } from '../server/cues.mjs';
test('prompts require consent, bind tabs and acknowledge only the latest revision', t=>{
  const {store,host,guest,other,id,approve,license}=fixture(t);
  let time=Date.now();
  const {exchange}=createCues(store,()=>time);
  const a=randomUUID(),b=randomUUID();
  let request;
  const call=(who,tab,op,extra={})=>exchange(who.user,who.token,id,{tab,op,request,...extra});
  assert.throws(()=>call(host,a,'request'));
  approve();
  assert.throws(()=>call(other,b,'poll'));
  request=call(guest,b,'request').request;
  assert.throws(()=>call(guest,a,'accept'));
  assert.throws(()=>call(guest,b,'send',{body:'too early'}));
  assert.equal(call(host,a,'poll').role,'incoming');
  call(host,a,'decline');
  assert.throws(()=>call(host,a,'accept'));
  request=call(guest,b,'request').request;
  call(host,a,'accept');
  assert.throws(()=>call(guest,a,'send',{body:'wrong tab'}));
  assert.throws(()=>call(guest,b,'send',{body:'x'.repeat(501)}));
  call(guest,b,'send',{body:'Hello'});
  assert.equal(call(host,b,'poll').role,'busy');
  assert.equal(call(host,a,'poll').body,'Hello');
  call(host,a,'poll',{ack:1});
  assert.equal(call(guest,b,'poll').ack,1);
  call(guest,b,'send',{body:''});
  assert.equal(call(host,a,'poll',{ack:1}).body,'');
  assert.equal(call(guest,b,'poll').ack,1);
  call(host,a,'stop');
  assert.equal(call(guest,b,'poll').role,'idle');
  request=call(guest,b,'request').request;
  call(host,a,'accept');
  time+=16000;
  assert.equal(call(guest,b,'poll').role,'idle');
  request=call(guest,b,'request').request;
  call(host,a,'accept');
  store.revokeLicense(host.user,license.id);
  store.maintenance();
  assert.throws(()=>call(host,a,'poll'));
});
