import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import AdminApp from './AdminApp'
import { initServerSync } from '../shared/serverSync'
import './admin.css'

initServerSync().finally(() => {
  createRoot(document.getElementById('root')).render(
    <StrictMode>
      <AdminApp />
    </StrictMode>,
  )
})
