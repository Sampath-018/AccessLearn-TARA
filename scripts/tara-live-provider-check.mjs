// Run on the user's own computer, using their existing private .env.
// Logs only timing/status, never prompts, transcripts, keys or socket URLs.
import {readFileSync} from 'node:fs'
import {parse} from 'dotenv'
import {generateLiveReply} from '../server/tara-live.mjs'
const env=parse(readFileSync(process.env.TARA_TEST_ENV||'.env'))
if(!env.GEMINI_API_KEY){console.log('Gemini API key not configured.');process.exit(1)}
const instruction='You are Tara, a concise, friendly multilingual assistant. Match the user language, answer in one or two sentences.'
let history=[]
for(const question of ['Hi Tara, how are you?','Tara, naaku Redux simple ga explain cheyyi.','\u0c24\u0c3e\u0c30\u0c3e, \u0c28\u0c3e\u0c15\u0c41 Java \u0c05\u0c30\u0c4d\u0c25\u0c02 \u0c15\u0c3e\u0c35\u0c21\u0c02 \u0c32\u0c47\u0c26\u0c41.']){
 let audioChunks=0
 try{
  const result=await generateLiveReply({question,history,instruction,env,onText:()=>{},onAudio:()=>audioChunks++})
  history.push({question,answer:result.answer});console.log(`Verified live turn ${history.length}: first audio ${result.latency.firstAudioMs}ms; first transcription ${result.latency.firstTextMs}ms; total ${result.latency.totalMs}ms; ${audioChunks} audio frames.`)
 }catch{console.log('Live provider could not be reached or did not accept this model/key. Check internet, model availability and existing Gemini quota. No latency measurement was recorded.');process.exitCode=1;break}
}
