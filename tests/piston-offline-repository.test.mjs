import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,writeFile,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {once} from 'node:events'
import repository from '../scripts/piston-offline-repository.cjs'

test('offline repository streams only the explicit index and official archive names on a private listener',async()=>{
 const root=await mkdtemp(join(tmpdir(),'piston-repository-test-'))
 const server=repository.createRepository(root)
 try{
  const bytes=Buffer.from([1,2,3,4,5,6])
  await writeFile(join(root,'index'),'test-index')
  await writeFile(join(root,'gcc-10.2.0.pkg.tar.gz'),bytes)
  await writeFile(join(root,'unapproved.txt'),'private test fixture')
  server.listen(0,'127.0.0.1');await once(server,'listening')
  const url='http://127.0.0.1:'+server.address().port
  assert.equal(await (await fetch(url+'/index')).text(),'test-index')
  const file=await fetch(url+'/gcc-10.2.0.pkg.tar.gz')
  assert.deepEqual(Buffer.from(await file.arrayBuffer()),bytes)
  assert.equal(file.headers.get('content-length'),String(bytes.length))
  for(const route of ['/unapproved.txt','/serve.cjs','/%2e%2e%2funapproved.txt','/index?query=true','/java-15.0.2.pkg.tar.gz'])assert.equal((await fetch(url+route)).status,404)
  assert.equal((await fetch(url+'/index',{method:'POST'})).status,404)
 }finally{
  if(server.listening)await new Promise(done=>server.close(done))
  await rm(root,{recursive:true,force:true})
 }
})
