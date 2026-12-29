// Visible brand and spoken identity are deliberately different.
export const TARA_NAME='TARA'
export const TARA_EXPANSION='Thoughtful AI for Responsive Assistance'
const teluguScript=/[\u0c00-\u0c7f]/
const romanTelugu=/\b(?:naaku|naku|neeku|niku|meeru|nuvvu|nenu|manam|cheyyi|cheyi|cheyandi|cheppandi|cheppu|ardham|artham|kaavali|kavali|ledhu|ledu|ela|enduku|enti|emiti|emaina|bagundi|baagundi|chala|chaala|kuda|kooda|ante|inka|avunu|vaddu|penchu|tagginchu|thagginchu|chupinchu|choopinchu|chesanu|pakkana|ikkada|akkada|chesi|ayindi|ayyindi|unnanu|undi|vundi|avuthundi|avutundi|nerchukundam|nerchuko|parledu|parvaledu|simple ga|easy ga|open cheyyi|on cheyyi)\b/i
const extraRoman=/\b(?:chey|cheyyandi|cheppava|cheptava|chepthava|cheppagalava|chadivi|chaduvu|vinipinchu|vellu|vellandi|vellali|pettu|pettandi|chesey|cheseyi|matladu|matladandi|matladali|aithe|aithey|sare|kadu|kaadu|ayyo|emanna|telidu|teliyadu|chesuko|telusukovali|ardhamayindi|arthamayindi|tagginchandi|penchandi|chupinchandi|motham|mottam|nenu|kavali|kavali|kavala)\b/i
export function detectLanguage(text,previous='en'){
 const s=String(text||'')
 if(teluguScript.test(s))return 'te'
 if(romanTelugu.test(s)||extraRoman.test(s))return 'mixed'
 if(/^(?:ok(?:ay)?|yes|no|thanks|thank you|why|how|continue|more|go on|tell me more|give (?:me )?an example|what about it|explain more)[.!?\s]*$/i.test(s.trim()))return previous
 return 'en'
}
export function spokenIdentity(text,language=detectLanguage(text)){
 return String(text||'').replace(/\b(?:TARA|Tara|T[\s.-]+A[\s.-]+R[\s.-]+A)\b/g,language==='en'?'Tara':'\u0c24\u0c3e\u0c30\u0c3e')
}
export const speechLocale=language=>language==='en'?'en-IN':'te-IN'
// The existing verified action controller is the only executor. Translate
// full, unambiguous local commands, never free-form model output.
export function canonicalLocalCommand(text){
 const q=String(text).trim().replace(/[.!?]+$/,'').trim()
 // Exact alternate Romanized phrases only; requests for explanations or
 // negative commands must not turn into state changes.
 const variants=[
  [/^(?:naa |na |enrolled |my )courses? (?:chupinchandi|choopinchandi|chupinchu|choopinchu|open cheyyandi|open chey|open chesi ivvu)$/i,'open my courses'],
  [/^(?:courses|course catalogue) (?:ki |ku )?(?:vellu|vellandi|teesukellu|open cheyyandi|open chey|chupinchandi|choopinchandi)$/i,'open courses'],
  [/^(?:dashboard|accessibility settings|home page|profile|lessons|quizzes) (?:ki |ku )?(?:teesukellu|vellandi|open cheyyandi|open chey|chupinchandi)$/i,null],
  [/^(?:font|text)(?: size)? (?:penchandi|peddaga cheyyi|peddaga chey|peddaga cheyyandi)$/i,'increase font size'],
  [/^(?:font|text)(?: size)? (?:tagginchandi|chinnaga cheyyi|chinnaga chey)$/i,'decrease font size'],
  [/^(?:text|font) (?:chinnaga undi|chala chinnaga undi|chaala chinnaga undi)$/i,'increase font size'],
  [/^(?:dark mode|high contrast|light mode) (?:on|off) (?:cheyyandi|chey|pettu|pettandi)$/i,null],
  [/^\u0c08 \u0c2a\u0c47\u0c1c\u0c40 (?:\u0c2e\u0c4a\u0c24\u0c4d\u0c24\u0c02 )?\u0c1a\u0c26\u0c41\u0c35\u0c41$/u,'read this page']
 ]
 for(const [pattern,action] of variants)if(pattern.test(q)){
  if(action)return action
  const toggle=q.match(/^(dark mode|high contrast|light mode) (on|off) /i)
  if(toggle)return (toggle[2].toLowerCase()==='on'?'enable ':'disable ')+toggle[1].toLowerCase()
  return 'open '+q.match(/^(dashboard|accessibility settings|home page|profile|lessons|quizzes)/i)[1].toLowerCase()
 }
 if(/\b(?:ela|vaddu|enduku|explain|how|why|don't|do not|never)\b/i.test(q)||/ఎలా|వద్దు|ఎందుకు|చేయకు|చెయ్యకు|కాదు/.test(q))return q
 const contextual=[
  [/^(?:ee page|ee page motham|ee page mottam|ఈ పేజీ|ఈ పేజీ మొత్తం|ఈ పేజీని)\s*(?:chaduvu|chadivi vinipinchu|చదువు|చదివి వినిపించు)$/i,'read this page'],
  [/^(?:naaku |naku )?(?:naa |na )?course details (?:chadivi vinipinchu|chaduvu)$/i,'read my course details'],
  [/^(?:second|rendava|రెండవ) (?:course|కోర్సు) (?:open cheyyi|open cheyi|తెరువు)$/i,'open second course'],
  [/^(?:first|modati|మొదటి) (?:lesson|పాఠం) (?:chaduvu|chadivi vinipinchu|చదువు)$/i,'read first lesson'],
  [/^(?:venakki vellu|back ki vellu|వెనక్కి వెళ్ళు|వెనక్కి వెళ్ళండి)$/i,'go back'],
  [/^(?:continue cheyyi|chaduvutu undu|చదవడం కొనసాగించు)$/i,'continue reading'],
  [/^(?:aapu|ఆపు|వినడం ఆపు|listening aapu)$/i,'stop listening']
 ]
 const match=contextual.find(([re])=>re.test(q));if(match)return match[1]
 const targets=[
  [/^(?:courses|course section|కోర్సులు|కోర్సుల విభాగం)$/i,'courses'],
  [/^(?:my courses|naa courses|na courses|నా కోర్సులు|enrolled courses)$/i,'my courses'],
  [/^(?:dashboard|naa dashboard|నా డాష్‌బోర్డ్|డాష్‌బోర్డ్|డాష్బోర్డ్)$/i,'dashboard'],
  [/^(?:accessibility settings|accessibility|యాక్సెసిబిలిటీ సెట్టింగ్స్|అందుబాటు సెట్టింగ్స్)$/i,'accessibility settings'],
  [/^(?:home|home page|హోమ్ పేజీ|హోమ్)$/i,'home'],
  [/^(?:my profile|naa profile|నా ప్రొఫైల్|ప్రొఫైల్)$/i,'my profile'],
  [/^(?:lessons|లెసన్స్|పాఠాలు)$/i,'lessons'],
  [/^(?:quizzes|క్విజ్‌లు|క్విజ్లు)$/i,'quizzes']
 ]
 const nav=q.match(/^(.*?)(?:\s+(?:open (?:cheyyi|cheyi|cheyandi|chey)|ki (?:vellu|vellandi)|chupinchu|choopinchu|తెరువు|తెరవండి|ఓపెన్ చేయి|ఓపెన్ చెయ్యి|చూపించు|కి వెళ్ళు|కి వెళ్లు))$/i)
 if(nav){const target=targets.find(([re])=>re.test(nav[1].trim()));if(target)return 'open '+target[1]}
 const size=q.match(/^(?:font size|text size|font|text|అక్షరాల పరిమాణం|ఫాంట్ సైజ్|టెక్స్ట్ సైజ్)\s+(penchu|pennchu|tagginchu|thagginchu|పెంచు|పెంచండి|తగ్గించు|తగ్గించండి)$/i)
 if(size)return (/tagginchu|thagginchu|తగ్గించ/i.test(size[1])?'decrease':'increase')+' font size'
 const spacing=q.match(/^(?:text spacing|line spacing|spacing)\s+(penchu|tagginchu|thagginchu|పెంచు|పెంచండి|తగ్గించు|తగ్గించండి)$/i)
 if(spacing)return (/tagginchu|thagginchu|తగ్గించ/i.test(spacing[1])?'decrease':'increase')+' text spacing'
 const toggle=q.match(/^(high contrast(?: mode)?|dark mode|light mode|హై కాంట్రాస్ట్|డార్క్ మోడ్|లైట్ మోడ్)\s+(on|off|enable|disable|ఆన్|ఆఫ్)(?:\s+(?:cheyyi|cheyi|cheyandi|chey|చేయి|చెయ్యి|చేయండి))?$/i)
 if(toggle){const target=/dark|డార్క్/i.test(toggle[1])?'dark mode':/light|లైట్/i.test(toggle[1])?'light mode':'high contrast';return (/off|disable|ఆఫ్/i.test(toggle[2])?'disable ':'enable ')+target}
 return q
}
// Translate confirmations only after the controller has verified the result.
export function localizedControlReply(message,language){
 if(language==='en')return message
 const te=language==='te'
 return String(message).replace(/Opened ([^.]+)\./g,(_,label)=>te?label+' పేజీ తెరిచాను.':label+' page open chesanu.').replace(/Text size is now (\d+)%\./g,(_,value)=>te?'అక్షరాల పరిమాణం ఇప్పుడు '+value+'%.':'Text size ippudu '+value+'%.').replace(/High contrast (enabled|disabled)\./g,(_,state)=>te?'హై కాంట్రాస్ట్ '+(state==='enabled'?'ఆన్ చేశాను.':'ఆఫ్ చేశాను.'): 'High contrast '+(state==='enabled'?'on':'off')+' chesanu.').replace(/(Dark|Light) mode enabled\./g,(_,mode)=>te?mode+' మోడ్ ఆన్ చేశాను.':mode+' mode on chesanu.').replace(/Line spacing set to ([\d.]+)\./g,(_,value)=>te?'లైన్ స్పేసింగ్ '+value+'కి మార్చాను.':'Line spacing '+value+' ki marchanu.')
}

