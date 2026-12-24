// Single replica behind a managed HTTPS edge. Keep the ordinary local entrypoint loopback-only.
import {mkdirSync, statSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {createApp} from '../server/app.mjs';

export function startHosted(env=process.env, host='0.0.0.0') {
  const publicOrigin=env.RELAY_PUBLIC_ORIGIN || (env.RAILWAY_PUBLIC_DOMAIN && 'https://'+env.RAILWAY_PUBLIC_DOMAIN);
  if (!publicOrigin || new URL(publicOrigin).origin!==publicOrigin || !publicOrigin.startsWith('https://'))
    throw Error('Configure the exact public HTTPS origin.');
  const port=Number(env.PORT || 8080);
  if (!Number.isInteger(port)||port<1||port>65535) throw Error('Invalid PORT');
  const volume=env.RAILWAY_VOLUME_MOUNT_PATH || env.RELAY_VOLUME;
  if (!volume || !statSync(volume).isDirectory()) throw Error('Mount a persistent volume first.');
  const dir=join(volume,'relay');
  mkdirSync(dir,{recursive:true,mode:0o700});
  const setupToken=env.RELAY_SETUP_TOKEN;
  if (!setupToken || setupToken.trim().length<32) throw Error('Set a random RELAY_SETUP_TOKEN of at least 32 characters.');
  const {server}=createApp({database:join(dir,'workspace.sqlite'),publicOrigin,setupToken,staticRoot:resolve('public')});
  server.prependListener('request',(_req,res)=>res.setHeader('Strict-Transport-Security','max-age=86400'));
  server.listen(port,host,()=>console.log('INDUS RELAY listening behind HTTPS edge on port '+port));
  return server;
}
