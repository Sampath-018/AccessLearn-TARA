import './index.css'
import { StrictMode, Component } from 'react'
import { createRoot } from 'react-dom/client'
import { Provider } from 'react-redux'
import { store } from './store'
import App from './App'

// If a deployed build replaces a lazy chunk, reload the current URL once.
// Never enter a reload loop, and provide a visible fallback for genuine errors.
window.addEventListener('vite:preloadError',event=>{
  try{
    const key='accesslearn-chunk-retry'
    if(Date.now()-Number(sessionStorage.getItem(key)||0)>30000){
      sessionStorage.setItem(key,String(Date.now()));event.preventDefault();window.location.reload()
    }
  }catch{/* Storage may be unavailable in stricter browser privacy modes. */}
})
class AppBoundary extends Component {
  state={failed:false}
  static getDerivedStateFromError(){return {failed:true}}
  render(){return this.state.failed?<main className="container main-content" role="alert"><h1>AccessLearn couldn't load this page</h1><p>Keep the website server running, then reload. Your saved account data is not affected.</p><button onClick={()=>window.location.reload()}>Reload AccessLearn</button></main>:this.props.children}
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <Provider store={store}>
      <AppBoundary><App /></AppBoundary>
    </Provider>
  </StrictMode>
)
