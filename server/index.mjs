import {mkdirSync} from 'node:fs';import {dirname,resolve} from 'node:path';import {createApp} from './app.mjs';
const bind=process.env.RELAY_BIND||'127.0.0.1',port=Number(process.env.RELAY_PORT||8787),publicOrigin=process.env.RELAY_PUBLIC_ORIGIN||'';
if(bind!=='127.0.0.1'&&bind!=='localhost')throw new Error('Bind only to loopback. Use a trusted HTTPS reverse proxy for remote access.');
if(!Number.isInteger(port)||port<1||port>65535)throw new Error('Invalid RELAY_PORT.');
const database=resolve(process.env.RELAY_DB||'data/relay.sqlite');mkdirSync(dirname(database),{recursive:true,mode:0o700});
const {server,store,setupToken}=createApp({database,setupToken:process.env.RELAY_SETUP_TOKEN||undefined,publicOrigin,staticRoot:resolve('public')});
server.listen(port,bind,()=>{console.log('INDUS RELAY running at '+(publicOrigin||'http://'+bind+':'+port));if(!store.initialized())console.log('One-time owner setup token (keep private): '+setupToken)});
for(const event of ['SIGINT','SIGTERM'])process.on(event,()=>server.close(()=>process.exit(0)));
