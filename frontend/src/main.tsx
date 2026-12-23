import React from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import './styles.css'
import { AuthProvider } from './auth/AuthContext'
import { Toaster } from './components/shadcn/sonner'
import { ThemeProvider } from './theme/ThemeContext'
import '@fontsource-variable/manrope'
import '@fontsource-variable/oswald'

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ThemeProvider>
      <AuthProvider>
        <App />
        <Toaster />
      </AuthProvider>
    </ThemeProvider>
  </React.StrictMode>,
)
