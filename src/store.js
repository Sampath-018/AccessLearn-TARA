import { configureStore, createSlice, createAsyncThunk } from '@reduxjs/toolkit'
import { api } from './services/api'
import { defaultPreferences, extras } from '../shared/preferences.mjs'
import { EDITION, DEMO } from './config'
function guestPreferences() {
  try {
    const p = JSON.parse(localStorage.getItem('accessLearnAccessibility') || '{}')
    return {
      ...defaultPreferences,
      ...extras(p),
      fontScale: Math.max(1, Math.min(2, Number(p.fontScale) || 1)),
      darkMode: p.darkMode === true,
      highContrast: p.highContrast === true,
      reducedMotion: p.reducedMotion === true,
      enhancedFocus: p.enhancedFocus !== false,
      lineSpacing: [1.5, 1.65, 2, 2.2].includes(p.lineSpacing) ? p.lineSpacing : 1.65,
      letterSpacing: [0, 0.05, 0.12].includes(p.letterSpacing) ? p.letterSpacing : 0,
      captionsEnabled: p.captionsEnabled !== false,
    }
  } catch {
    return { ...defaultPreferences }
  }
}
export const bootstrap = createAsyncThunk('auth/bootstrap', async (_, {getState,dispatch,requestId,signal}) => {
  let user
  // Only retry the read-only session check, never a login or other mutation.
  for(let i=0;i<3;i++){
    try{({user}=await api('/auth/me',{signal}));break}
    catch(e){if(signal.aborted||i===2||(e.status&&e.status<500))throw e;await new Promise(r=>setTimeout(r,300*(i+1)))}
  }
  let preferences=null
  if(user&&(EDITION>=5||DEMO)&&(getState().auth.user?.id!==user.id||getState().auth.status==='loading')){
    try{preferences=(await api('/preferences',{signal})).preferences}
    catch{/* A preferences outage is not an authentication failure. */}
  }
  if(getState().auth.requestId===requestId){
    const changed=getState().auth.user?.id!==user?.id
    if(changed){dispatch(clearLearning());dispatch(setPreferences(guestPreferences()))}
    if(preferences)dispatch(setPreferences(preferences))
  }
  return {user}
},{condition:(_, {getState})=>!getState().auth.requestId})
export const refreshLearning = createAsyncThunk('learning/refresh', () => api('/learning'))
const auth = createSlice({
  name: 'auth',
  initialState: { user: null, status: 'loading', error: '', requestId:null },
  reducers: {
    sessionChanged: (s, a) => {
      s.user = a.payload
      s.status = 'ready'
      s.error = ''
      s.requestId = null
    },
  },
  extraReducers: (b) =>
    b
      .addCase(bootstrap.pending,(s,a)=>{s.requestId=a.meta.requestId;if(s.status==='error')s.status='loading'})
      .addCase(bootstrap.fulfilled, (s, a) => {
        if(s.requestId!==a.meta.requestId)return
        s.user = a.payload.user
        s.status = 'ready'
        s.error = ''
        s.requestId = null
      })
      .addCase(bootstrap.rejected, (s, a) => {
        if(s.requestId!==a.meta.requestId)return
        s.status = 'error'
        s.error = a.error.message
        s.requestId = null
      }),
})
const access = createSlice({
  name: 'accessibility',
  initialState: guestPreferences(),
  reducers: {
    setPreferences: (s, a) => ({ ...defaultPreferences, ...a.payload }),
    updatePreference: (s, a) => {
      s[a.payload.key] = a.payload.value
    },
    resetPreferences: () => ({ ...defaultPreferences }),
  },
})
const learning = createSlice({
  name: 'learning',
  initialState: { courses: [], completed: [], results: [], status: 'idle', error: '' },
  reducers: {
    clearLearning: () => ({ courses: [], completed: [], results: [], status: 'idle', error: '' }),
  },
  extraReducers: (b) =>
    b
      .addCase(refreshLearning.pending, (s, a) => {
        s.status = 'loading'
        s.error = ''
        s.requestId = a.meta.requestId
      })
      .addCase(refreshLearning.fulfilled, (s, a) => {
        if (s.requestId === a.meta.requestId)
          Object.assign(s, a.payload, { status: 'ready', requestId: null })
      })
      .addCase(refreshLearning.rejected, (s, a) => {
        if (s.requestId === a.meta.requestId) {
          s.status = 'error'
          s.error = a.error.message
          s.requestId = null
        }
      }),
})
const ui = createSlice({
  name: 'ui',
  initialState: { announcement: '' },
  reducers: {
    announce: (s, a) => {
      s.announcement = a.payload
    },
  },
})
export const { sessionChanged } = auth.actions
export const { setPreferences, updatePreference, resetPreferences } = access.actions
export const { clearLearning } = learning.actions
export const { announce } = ui.actions
export const store = configureStore({
  reducer: {
    auth: auth.reducer,
    accessibility: access.reducer,
    learning: learning.reducer,
    ui: ui.reducer,
  },
})
export async function signOut() {
  await api('/auth/logout', { method: 'POST', body: {} })
  clearSession()
}
export function clearSession() {
  store.dispatch(sessionChanged(null))
  store.dispatch(clearLearning())
  store.dispatch(setPreferences(guestPreferences()))
}
