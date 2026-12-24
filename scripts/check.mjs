import {readdirSync} from 'node:fs';import {join} from 'node:path';import {spawnSync} from 'node:child_process';
const files=[];const walk=p=>{for(const e of readdirSync(p,{withFileTypes:true})){const f=join(p,e.name);if(e.isDirectory())walk(f);else if(/\.(mjs|js)$/.test(f))files.push(f)}};for(const d of ['server','public','test','scripts'])walk(d);
for(const f of files){const r=spawnSync(process.execPath,['--check',f],{stdio:'inherit'});if(r.status!==0)process.exit(1)}console.log('Syntax checked '+files.length+' files.');
