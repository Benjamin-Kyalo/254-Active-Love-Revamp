import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import './styles.css'
import './interactions.css'
import App from './App'
import { SessionProvider } from './auth'
import { loadSiteBranding } from './siteBranding'
import { loadUiStrings } from './uiStrings'

async function start() {
  await Promise.all([loadSiteBranding(), loadUiStrings()])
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
