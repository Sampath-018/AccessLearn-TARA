import {useState} from 'react'
import {useResource} from '../hooks/useResource'
import {api} from '../services/api'

export const googleMessages={
  unavailable:'Google sign-in has not been configured yet. You can still use email and password.',
  cancelled:'Google sign-in was cancelled. Try again or use email and password.',
  invalid_state:'This Google sign-in request expired or was interrupted. Start again.',
  failed:'Google sign-in could not be completed. Please try again.',
  link_required:'A student account already uses this email. Sign in with its existing password, then use Connect Google in your profile.',
  link_mismatch:'Google could not be connected. Sign in to your existing student account and choose its matching Google email.',
  already_linked:'This student account already has a different Google identity connected.',
  account_unavailable:'This account cannot use Google sign-in. Contact your administrator.',
  registration_closed:'New student registration is closed. Existing connected accounts can still sign in.'
}
export default function GoogleSignIn({returnTo,link=false,disabled=false,status:providedStatus}){
  const resource=useResource(providedStatus?null:'/auth/google/status')
  const status=providedStatus||resource.data
  const [busy,setBusy]=useState(false),[error,setError]=useState('')
  const correctOrigin=status?.origin===window.location.origin
  async function begin(){
    setBusy(true);setError('')
    try{
      const {url}=await api('/auth/google/start',{method:'POST',body:{...(returnTo?{returnTo}:{}),link}})
      const target=new URL(url)
      if(target.origin!=='https://accounts.google.com'||target.pathname!=='/o/oauth2/v2/auth')throw new Error('Invalid Google sign-in destination.')
      window.location.assign(target.href)
    }catch(e){setError(e.message);setBusy(false)}
  }
  return <div className="google-auth stack">
    {link&&status?.linked?<p role="status">Google account connected.</p>:<>
      <button type="button" className="google-sign-in" disabled={disabled||busy||!status?.enabled||!correctOrigin} onClick={begin}>{busy?'Opening Google…':link?'Connect Google':'Continue with Google'}</button>
      {resource.loading&&!providedStatus?<p className="muted" role="status">Checking Google sign-in availability.</p>:resource.error&&!providedStatus?<><p role="status">Google sign-in availability could not be checked.</p><button type="button" className="text-button" onClick={resource.reload}>Retry</button></>:!status?.enabled?<p className="muted">Google sign-in is not configured. Email and password are available.</p>:!correctOrigin?<p className="muted">Open <a href={status.origin}>{status.origin}</a> to use Google sign-in.</p>:link?<p className="muted">Connect the Google account with your current student email.</p>:null}
      {error&&<p role="alert" className="notice error">{error}</p>}
    </>}
  </div>
}
