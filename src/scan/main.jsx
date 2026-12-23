import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import ScanApp from './ScanApp'
import { initServerSync } from '../shared/serverSync'
import './scan.css'

initServerSync().finally(() => {
  createRoot(document.getElementById('root')).render(
    <StrictMode>
      <ScanApp />
    </StrictMode>,
  )
})
