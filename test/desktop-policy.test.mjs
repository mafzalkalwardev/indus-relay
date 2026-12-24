import test from 'node:test';
import assert from 'node:assert/strict';
import {parseWorkspaceOrigin,allowedNavigation,workspaceWebPreferences,isTrustedConnectSender,probeWorkspace} from '../desktop/policy.mjs';
test('desktop accepts only a bare HTTPS origin and explicitly rejects credentials, paths and unsafe schemes',()=>{
 assert.equal(parseWorkspaceOrigin('https://relay.example.com/'),'https://relay.example.com');
 assert.equal(parseWorkspaceOrigin('https://relay.example.com:8443'),'https://relay.example.com:8443');
 for(const bad of ['http://relay.example.com','file:///etc/passwd','javascript:alert(1)','https://user:pw@relay.example.com','https://relay.example.com/chat','https://relay.example.com?secret=x','https://relay.example.com/#foo','not an address'])assert.throws(()=>parseWorkspaceOrigin(bad));
});
test('desktop navigation restricts origin and privileges',()=>{
 const origin='https://relay.example.com';
 assert.equal(allowedNavigation(origin+'/room',origin),true);
 for(const bad of ['https://other.example.com','http://relay.example.com','https://relay.example.com.evil.test','data:text/html,X','file:///tmp/foo','https://user@relay.example.com'])assert.equal(allowedNavigation(bad,origin),false);
 assert.equal(allowedNavigation('http://127.0.0.1:5555/','http://127.0.0.1:5555'),true);
 assert.equal(allowedNavigation('http://127.0.0.1:6666/','http://127.0.0.1:5555'),false);
 assert.equal(workspaceWebPreferences.nodeIntegration,false);
 assert.equal(workspaceWebPreferences.contextIsolation,true);
 assert.equal(workspaceWebPreferences.sandbox,true);
 assert.equal(workspaceWebPreferences.webSecurity,true);
 assert.equal(workspaceWebPreferences.webviewTag,false);
});
test('connect IPC grants access only to its own main-frame dialog',()=>{
 const frame={url:'file:///connect.html'},sender={mainFrame:frame},win={isDestroyed:()=>false,webContents:sender};
 assert.equal(isTrustedConnectSender({sender,senderFrame:frame},win,frame.url),true);
 assert.equal(isTrustedConnectSender({sender:{},senderFrame:frame},win,frame.url),false);
 assert.equal(isTrustedConnectSender({sender,senderFrame:{url:frame.url}},win,frame.url),false);
 assert.equal(isTrustedConnectSender({sender,senderFrame:frame},win,'file:///other.html'),false);
});

test('remote workspace health probe rejects unrelated responses without redirects',async()=>{
 let args;const request=async (url,opts)=>{args={url,opts};return {ok:true,json:async()=>({ok:true,product:'indus-relay'})}};
 assert.equal(await probeWorkspace('https://relay.example.com',request),'https://relay.example.com');assert.equal(args.url,'https://relay.example.com/api/health');assert.equal(args.opts.redirect,'error');
 await assert.rejects(probeWorkspace('https://relay.example.com',async()=>({ok:true,json:async()=>({ok:true,product:'other'})})));
 await assert.rejects(probeWorkspace('http://relay.example.com',request));
});
