import '@fontsource-variable/figtree'
import '@fontsource-variable/quicksand'
import './gaya.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import './perbarui'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
