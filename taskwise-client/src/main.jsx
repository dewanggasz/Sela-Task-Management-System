import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { applyUserPreferences, loadCachedPreferences } from './utils/userPreferences'

// Terapkan tema dan preferensi tampilan tersimpan sebelum render pertama (tanpa kedipan)
applyUserPreferences(loadCachedPreferences())

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
