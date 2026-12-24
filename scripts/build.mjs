import {cpSync,mkdirSync,rmSync} from 'node:fs';import {spawnSync} from 'node:child_process';
if(spawnSync(process.execPath,['scripts/check.mjs'],{stdio:'inherit'}).status!==0)process.exit(1);
rmSync('dist',{recursive:true,force:true});mkdirSync('dist');for(const f of ['server','public','package.json','package-lock.json','LICENSE.md','SECURITY.md','docs'])cpSync(f,'dist/'+f,{recursive:true});console.log('Runnable distribution created in dist/.');
