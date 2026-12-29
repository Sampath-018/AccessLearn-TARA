export async function api(path,options={}){
 if(__EDITION__===2) {
  const {demoApi}=await import('../demo/client.js')
  return demoApi(path,options)
 }
 let response
 try{response=await fetch('/api'+path,{credentials:'same-origin',cache:'no-store',...options,headers:{'Content-Type':'application/json','X-AccessLearn':'1',...options.headers},body:options.body===undefined?undefined:JSON.stringify(options.body)})}
 catch(error){if(error.name==='AbortError')throw error;throw new Error('AccessLearn cannot reach the server. Keep the application terminal open and check the connection before retrying.')}
 let data
 try{data=await response.json()}catch(error){if(error.name==='AbortError')throw error;const e=new Error('The AccessLearn API is not responding correctly. Check that the application server is running and retry.');e.status=response.status;throw e}
 if(!response.ok){const error=new Error(data.error||'Request failed.');error.status=response.status;throw error}
 return data
}
export async function downloadResearch(format,experiment=''){
 const response=await fetch('/api/research/export?format='+format+'&experiment='+encodeURIComponent(experiment),{credentials:'same-origin'})
 if(!response.ok)throw new Error('Export failed. Check that you are signed in as an administrator.')
 const url=URL.createObjectURL(await response.blob()),a=document.createElement('a')
 a.href=url;a.download='accesslearn-research.'+format;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
}
