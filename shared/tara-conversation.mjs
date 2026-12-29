// Context stays in this assistant session; no cross-account or persistent memory.
export const MAX_EXCHANGES=12
export const CONTEXT_CHARS=18000
export function recentContext(history){
 const result=[];let remaining=CONTEXT_CHARS
 for(const item of [...history].slice(-MAX_EXCHANGES).reverse()){
  const question=String(item.question).slice(0,600),answer=String(item.answer).slice(0,1800)
  if(question.length+answer.length>remaining)break
  result.unshift({question,answer});remaining-=question.length+answer.length
 }
 return result
}
export function rememberExchange(history,question,answer){return recentContext([...history,{question,answer}])}
export function needsDeeperReasoning(question,docs=[]){
 const text=String(question)
 return text.length>240||docs.some(d=>d.title?.startsWith('Student-provided '))||/\b(?:prove|derive|debug|calculate|analy[sz]e|compare|step.by.step|detailed|in depth|complex|algorithm|detail ga|logic explain|error solve|code fix)\b/i.test(text)||/\u0c32\u0c46\u0c15\u0c4d\u0c15|\u0c35\u0c3f\u0c36\u0c26\u0c02\u0c17\u0c3e|\u0c35\u0c3f\u0c35\u0c30\u0c02\u0c17\u0c3e/u.test(text)
}

// Resolve only explicit follow-up requests about the immediately preceding
// verified, reversible step. Never infer a sensitive action from memory.
export function contextualPreference(question,previous){
 if(previous?.type!=='step'||!['fontScale','lineSpacing','letterSpacing','wordSpacing','voiceRate'].includes(previous.key))return null
 const text=String(question).toLowerCase().trim().replace(/^(?:(?:hey )?tara[, ]+|please\s+|now\s+)+/,'').replace(/[.!?]+$/,'')
 let direction
 if(/^(?:again|one more (?:step|time)|a little more|a bit more|more please|inka konchem|inka okasari)$/.test(text))direction=Math.sign(previous.delta)
 else if(/^(?:increase it(?: again)?|make it (?:bigger|larger)|penchu inka|inka penchu)$/.test(text))direction=1
 else if(/^(?:decrease it(?: again)?|make it smaller|tagginchu inka|inka tagginchu)$/.test(text))direction=-1
 return direction?{actions:[{type:'step',key:previous.key,delta:direction}],confirm:false}:null
}

// Avoid reading the user's learning records for clearly unrelated conversation.
// Retain course grounding for explicit course queries and lesson-specific tasks.
export function needsCourseContext(question,{lesson,studio,history=[]}={}){
 if(studio)return false
 const course=/\b(?:accesslearn|(?:my|this|the|our|enrolled|available|campus) (?:course|lesson|module|quiz|curriculum|syllabus)s?|course (?:content|material|details|catalogue|catalog|outline)|lesson (?:content|text|material)|enroll(?:ment|ed)?|syllabus)\b/i
 if(course.test(question)||/\b(?:courses? (?:are |do you |can i )?(?:available|offered|learn|take|find|have)|(?:available|offered|list of|browse) courses|(?:react|javascript|python|java|web development|accessibility) course)\b/i.test(question))return true
 if(lesson&&/\b(?:this|current|above|lesson|summari[sz]e|read|material|content)\b/i.test(question))return true
 if(/\b(?:course|lesson|module|quiz)s?\b/i.test(question)&&/(?:\b(?:naa|naaku|naku|ee|chadivi|details|chaduvu|vinipinchu)\b|[\u0c00-\u0c7f])/i.test(question))return true
 return /^(?:and |also |what about |tell me more|explain more|give (?:me )?an example|continue|why|how about|which one|what else)\b/i.test(question.trim())&&course.test(history.at(-1)?.question||'')
}

// Streaming parser works across arbitrary UTF-8 and network chunk boundaries.
// A malformed frame fails closed rather than silently losing part of a reply.
export async function* readFrames(body,kind='ndjson'){
 if(!body)throw Error('Response stream unavailable')
 const decoder=new TextDecoder(),reader=body.getReader();let buffer=''
 try{
  for(;;){
   const {done,value}=await reader.read();buffer+=decoder.decode(value,{stream:!done})
   if(buffer.length>1000000)throw Error('Response frame too large')
   let i
   while((i=buffer.indexOf('\n'))>=0){
    const line=buffer.slice(0,i).trim();buffer=buffer.slice(i+1)
    const data=kind==='sse'?(line.startsWith('data:')?line.slice(5).trim():''):line
    if(data&&data!=='[DONE]')yield JSON.parse(data)
   }
   if(done){const line=buffer.trim(),data=kind==='sse'?(line.startsWith('data:')?line.slice(5).trim():''):line;if(data&&data!=='[DONE]')yield JSON.parse(data);break}
  }
 }finally{try{await reader.cancel()}catch{}reader.releaseLock()}
}
