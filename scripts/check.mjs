import {readdir} from 'node:fs/promises'
import {spawnSync} from 'node:child_process'
async function walk(path){let out=[];for(const entry of await readdir(path,{withFileTypes:true})){const p=path+'/'+entry.name;if(entry.isDirectory())out.push(...await walk(p));else if(/\.(mjs|js)$/.test(p))out.push(p)}return out}
let failed=false
for(const folder of ['server','shared','scripts'])for(const path of await walk(folder)){const r=spawnSync(process.execPath,['--check',path],{stdio:'inherit'});if(r.status)failed=true}
if(failed)process.exit(1)
console.log('Server, shared modules and scripts passed JavaScript syntax checks.')

