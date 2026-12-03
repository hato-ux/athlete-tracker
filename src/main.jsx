import { StrictMode, lazy, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import App from './app/App.jsx'
import { Component } from 'react'

// 画面の途中でエラーが出ても真っ白にしない
class Boundary extends Component {
  constructor(p) { super(p); this.state = { err: null } }
  static getDerivedStateFromError(err) { return { err } }
  render() {
    if (!this.state.err) return this.props.children
    const e = this.state.err
    return (
      <div style={{ fontFamily: 'sans-serif', padding: '32px 20px', maxWidth: 520, margin: '0 auto' }}>
        <h2 style={{ margin: '0 0 10px' }}>エラーが出ました</h2>
        <p style={{ color: '#555', lineHeight: 1.7 }}>この画面をスクショして送ってください。下のボタンで開き直せます。</p>
        <button onClick={() => { location.hash = '' ; window.__hardReset ? window.__hardReset() : location.reload() }} style={{ fontSize: 17, fontWeight: 700, padding: '14px 18px', borderRadius: 12, border: 0, background: '#1c3a1c', color: '#fff', width: '100%' }}>トップに戻って開き直す</button>
        <pre style={{ whiteSpace: 'pre-wrap', fontSize: 12, color: '#a00', marginTop: 18 }}>{String(e && (e.stack || e.message || e)).slice(0, 1500)}</pre>
      </div>
    )
  }
}

// ?legacy=1 で前の画面（旧アプリ）を開く
const Legacy = lazy(() => import('./legacy/App.jsx'))
const legacy = new URLSearchParams(location.search).has('legacy')

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <Boundary>{legacy ? <Suspense fallback={null}><Legacy /></Suspense> : <App />}</Boundary>
  </StrictMode>,
)
