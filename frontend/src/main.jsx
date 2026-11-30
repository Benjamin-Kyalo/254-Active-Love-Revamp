import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import './styles.css'
import App from './App'
import { SessionProvider } from './auth'
import { loadSiteBranding } from './siteBranding'

async function start() {
  await loadSiteBranding()
  ReactDOM.createRoot(document.getElementById('root')).render(
    <React.StrictMode>
      <BrowserRouter>
        <SessionProvider>
          <App />
        </SessionProvider>
      </BrowserRouter>
    </React.StrictMode>,
  )
}

start()
