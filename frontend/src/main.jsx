import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { Toaster } from 'react-hot-toast'
import { AuthProvider } from './context/AuthContext'
import { ThemeProvider, getInitialTheme, applyThemeClass } from './context/ThemeContext'
import ErrorBoundary from './components/ErrorBoundary'
import App from './App'
import './index.css'

applyThemeClass(getInitialTheme())

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorBoundary>
      <ThemeProvider>
        <BrowserRouter>
          <AuthProvider>
            <App />
            <Toaster
              position="bottom-center"
              toastOptions={{
                duration: 4000,
                style: { background: 'var(--color-tinta)', color: '#fff', border: '1px solid var(--color-garis-kuat)', borderRadius: 4, fontSize: 15 },
                success: { iconTheme: { primary: '#63c5a1', secondary: '#14201b' } },
                error: { iconTheme: { primary: '#f29a8b', secondary: '#14201b' } },
              }}
            />
          </AuthProvider>
        </BrowserRouter>
      </ThemeProvider>
    </ErrorBoundary>
  </StrictMode>
)
