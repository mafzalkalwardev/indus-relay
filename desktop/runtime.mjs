import {mkdirSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {pathToFileURL} from 'node:url';
export async function startLocalWorkspace({runtimeRoot,database}) {
 mkdirSync(dirname(database),{recursive:true,mode:0o700});
 const {createApp}=await import(pathToFileURL(join(runtimeRoot,'server/app.mjs')).href);
 const instance=createApp({database,staticRoot:join(runtimeRoot,'public')});
 try{
  await new Promise((resolve,reject)=>{
   instance.server.once('error',reject);
   instance.server.listen(0,'127.0.0.1',()=>{instance.server.removeListener('error',reject);resolve()});
  });
 }catch(err){instance.store.close();throw err}
 const origin='http://127.0.0.1:'+instance.server.address().port;
 let stopPromise;
 return {...instance,origin,stop(){
  if(!stopPromise)stopPromise=new Promise((resolve,reject)=>{
   instance.server.close(err=>err?reject(err):resolve());
   instance.server.closeAllConnections();
  });
  return stopPromise;
 }};
}
