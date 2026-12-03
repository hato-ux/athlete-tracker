import { StrictMode, lazy, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import App from './app/App.jsx'

// ?legacy=1 で前の画面（旧アプリ）を開く
const Legacy = lazy(() => import('./legacy/App.jsx'))
const legacy = new URLSearchParams(location.search).has('legacy')

createRoot(document.getElementById('root')).render(
  <StrictMode>
    {legacy ? <Suspense fallback={null}><Legacy /></Suspense> : <App />}
  </StrictMode>,
)
