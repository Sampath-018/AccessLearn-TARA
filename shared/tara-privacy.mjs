// Detect obvious credential-shaped values before sending text to a cloud AI.
// This is a conservative safeguard, not a complete data-loss prevention system.
const patterns=[
 /\bAIza[A-Za-z0-9_-]{30,}\b/,
 /\bsk-(?:proj-)?[A-Za-z0-9_-]{20,}\b/,
 /\b(?:gh[pousr]_[A-Za-z0-9]{25,}|github_pat_[A-Za-z0-9_]{25,})\b/,
 /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,
 /\b(?:api[_ -]?key|access[_ -]?token|auth[_ -]?token|client[_ -]?secret|password|private[_ -]?key)\s*[:=]\s*["'][^"'\r\n]{12,}["']/i,
 /\b(?:GEMINI_API_KEY|OPENAI_API_KEY|GOOGLE_OAUTH_CLIENT_SECRET|JUDGE0_AUTH_TOKEN|JUDGE0_RAPIDAPI_KEY)\s*=\s*[^\s#"'<>]{12,}/i,
 /\b(?:postgres(?:ql)?|https?):\/\/[^\s/@:]+:[^\s/@]+@/i
]
export function containsCredential(...values){
 return values.some(v=>typeof v==='string'&&patterns.some(p=>p.test(v)))
}
export const credentialWarning='Cloud AI request blocked because the message or attached content appears to contain a credential. Remove or replace credentials with placeholders before sending.'
export function assertSafeCloudText(...values){
 if(containsCredential(...values))throw Object.assign(new Error('Sensitive content blocked'),{hint:credentialWarning})
}
