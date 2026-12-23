import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import DisplayApp from './DisplayApp'
import DisplayErrorBoundary from './DisplayErrorBoundary'
import { initServerSync } from '../shared/serverSync'
import './display.css'

initServerSync().finally(() => {
  createRoot(document.getElementById('root')).render(
    <StrictMode>
      <DisplayErrorBoundary>
        <DisplayApp />
      </DisplayErrorBoundary>
    </StrictMode>,
  )
})
