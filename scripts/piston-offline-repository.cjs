// Serves only verified package archive names and the generated index.
const http = require('http')
const fs = require('fs')
const path = require('path')
const allowed = new Set(['index','gcc-10.2.0.pkg.tar.gz','java-15.0.2.pkg.tar.gz','python-3.12.0.pkg.tar.gz'])
function createRepository(root='/repo') {
 return http.createServer((req,res)=>{
  const file = req.url && req.url.startsWith('/') ? req.url.slice(1) : ''
  if ((req.method!=='GET' && req.method!=='HEAD') || !allowed.has(file)) {res.writeHead(404).end();return}
  const source = path.join(root,file)
  fs.stat(source,(err,stat)=>{
    if (err || !stat.isFile()) {res.writeHead(404).end();return}
    res.writeHead(200,{'Content-Length':stat.size,'Content-Type':file==='index'?'text/plain; charset=utf-8':'application/gzip','Cache-Control':'no-store'})
    if (req.method==='HEAD') {res.end();return}
    const stream=fs.createReadStream(source)
    stream.on('error',()=>res.destroy())
    res.on('close',()=>stream.destroy())
    stream.pipe(res)
  })
})
}
module.exports={createRepository}
if(require.main===module){
  // The official Piston image uses Node 15.10; use plain built-in module names.
  // Check the bind mount before starting so permission or missing-file errors are actionable.
  try {
    for(const file of allowed){
      const full=path.join('/repo',file)
      fs.accessSync(full,fs.constants.R_OK)
      if(!fs.statSync(full).isFile())throw new Error('Not a file: '+full)
    }
    console.log('Verified repository files readable; Node '+process.version)
    createRepository().on('error',err=>{console.error('Repository listener failed: '+err.message);process.exitCode=1}).listen(2001,'127.0.0.1',()=>console.log('Verified local repository ready on container loopback'))
  } catch(err) {console.error('Repository startup failed: '+err.message);process.exitCode=1}
}
