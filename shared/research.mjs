export const metricInfo = {
 performance_score:['Performance score','points',1],accessibility_score:['Accessibility score','points',1],
 lcp_ms:['LCP','ms',-1],fcp_ms:['FCP','ms',-1],tbt_ms:['Total blocking time','ms',-1],cls:['CLS','',-1],
 transfer_bytes:['Transferred bytes','bytes',-1],script_ms:['JavaScript work','ms',-1],
 violations:['Automated violations','count',-1],incomplete:['Needs review','count',-1],
 manual_pass:['Manual checks passed','count',1],manual_fail:['Manual checks failed','count',-1],manual_untested:['Manual checks untested','count',-1],
 total_render_ms:['React render duration','ms',-1],commit_count:['React commits','count',-1],
 energy_mwh:['Measured energy','mWh',-1],battery_drop_percent:['Battery level drop','percentage points',-1],
}
export function median(values) {
 const a=[...values].sort((a,b)=>a-b),n=a.length
 return n?n%2?a[(n-1)/2]:(a[n/2-1]+a[n/2])/2:null
}
export function compareRuns(runs) {
 const groups=new Map()
 for(const run of runs){
  const key=JSON.stringify([run.experiment,run.tool,run.page,run.conditions])
  if(!groups.has(key))groups.set(key,{experiment:run.experiment,tool:run.tool,page:run.page,conditions:run.conditions,baseline:[],optimized:[]})
  groups.get(key)[run.stage].push(run)
 }
 return [...groups.values()].map(g=>({...g,baseline:g.baseline.length,optimized:g.optimized.length,metrics:Object.entries(metricInfo).flatMap(([key,[label,unit,direction]])=>{
  const b=g.baseline.map(r=>r.metrics[key]).filter(Number.isFinite),o=g.optimized.map(r=>r.metrics[key]).filter(Number.isFinite)
  if(!b.length&&!o.length)return []
  const baseline=median(b),optimized=median(o)
  return [{key,label,unit,nBaseline:b.length,nOptimized:o.length,baseline,optimized,baselineMin:b.length?Math.min(...b):null,baselineMax:b.length?Math.max(...b):null,optimizedMin:o.length?Math.min(...o):null,optimizedMax:o.length?Math.max(...o):null,delta:baseline!==null&&optimized!==null?optimized-baseline:null,improvementPercent:baseline!==null&&baseline!==0&&optimized!==null?direction*(optimized-baseline)/Math.abs(baseline)*100:null}]
 })}))
}
export function csvCell(value){
 const s=typeof value==='object'?JSON.stringify(value):String(value??'')
 const safe=/^[\t\r\n ]*[=+\-@]/.test(s)?"'"+s:s
 return '"'+safe.replaceAll('"','""')+'"'
}
export function runsCsv(runs){
 const headers=['id','experiment','tool','stage','page','conditions','measured_at','metric','value','unit']
 const rows=runs.flatMap(r=>Object.entries(r.metrics).map(([m,v])=>[r.id,r.experiment,r.tool,r.stage,r.page,r.conditions,r.measured_at,m,v,metricInfo[m]?.[1]||'']))
 return [headers,...rows].map(row=>row.map(csvCell).join(',')).join('\r\n')
}
