import {spawn} from 'node:child_process'
import {readFileSync} from 'node:fs'
const {version}=JSON.parse(readFileSync(new URL('../edition.json',import.meta.url),'utf8'))
const children=[]
let stopping=false,frontendStarted=false
function start(args,ipc=false){
 const child=spawn(process.execPath,args,{stdio:ipc?['inherit','inherit','inherit','ipc']:'inherit',env:process.env})
 children.push(child)
 child.on('error',()=>{console.error('A development process could not start. Check Node.js and run npm.cmd ci.');stop(1)})
 child.on('exit',code=>{if(!stopping)stop(code??1)})
 return child
}
function stop(code){if(stopping)return;stopping=true;process.exitCode=code;for(const child of children)child.kill();setTimeout(()=>process.exit(code),300).unref()}
function startFrontend(){if(frontendStarted||stopping)return;frontendStarted=true;start(['node_modules/vite/bin/vite.js',...process.argv.slice(2)])}
process.on('SIGINT',()=>stop(0));process.on('SIGTERM',()=>stop(0))
if(version>=3){
 console.log('Checking the database and starting the API before opening the frontend…')
 const backend=start(['server/index.mjs'],true)
 backend.on('message',message=>{if(message?.type==='accesslearn-ready')startFrontend()})
}else startFrontend()
