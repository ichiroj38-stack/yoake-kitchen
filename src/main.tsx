import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/figtree/400.css'
import '@fontsource/figtree/600.css'
import '@fontsource/figtree/700.css'
import '@fontsource/literata/600.css'
import '@fontsource/literata/700.css'
import './index.css'
import { App } from './App'
import { markReady, startLive, startSync, useApp } from './store'

const root = document.getElementById('root')
if (!root) throw new Error('Missing root')

void useApp.persist.rehydrate().catch(() => undefined).then(() => {
  markReady()
  startSync()
  startLive()
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
})
