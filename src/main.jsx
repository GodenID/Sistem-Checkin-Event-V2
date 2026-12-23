import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { initServerSync } from './shared/serverSync'
import './styles.css'

initServerSync().finally(() => {
  createRoot(document.getElementById('root')).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
})
