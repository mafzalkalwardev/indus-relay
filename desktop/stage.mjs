import {cpSync,mkdirSync,rmSync,existsSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
const desktop=dirname(fileURLToPath(import.meta.url)),root=dirname(desktop),target=join(desktop,'runtime');
for(const path of ['server','public'])if(!existsSync(join(root,path)))throw new Error('Missing root '+path);
rmSync(target,{recursive:true,force:true});mkdirSync(target,{recursive:true});
for(const path of ['server','public'])cpSync(join(root,path),join(target,path),{recursive:true});
console.log('Staged reviewed relay server and public assets for Electron.');
