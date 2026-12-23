import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import NotFoundPage from './NotFoundPage'
import './notFound.css'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <NotFoundPage />
  </StrictMode>,
)
