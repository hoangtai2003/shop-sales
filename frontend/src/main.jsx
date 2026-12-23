import '@fontsource/be-vietnam-pro/400.css'
import '@fontsource/be-vietnam-pro/500.css'
import '@fontsource/be-vietnam-pro/600.css'
import '@fontsource/signika/500.css'
import '@fontsource/signika/600.css'
import '@fontsource/signika/700.css'
import './styles/tokens.css'
import './styles/base.css'
import './styles/screens.css'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { App } from './App.jsx'

const client = new QueryClient({
  defaultOptions: {
    queries: {
      networkMode: 'always', // máy chủ có thể ở mạng nội bộ, không dựa vào cờ online của trình duyệt
      refetchOnWindowFocus: false, // useAutoReload lo việc này
      refetchOnReconnect: false,
      retry: (count, error) => error.code === 'DATABASE_UNAVAILABLE' && count < 3,
    },
    mutations: { networkMode: 'always' },
  },
})

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <QueryClientProvider client={client}>
      <BrowserRouter><App /></BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
)
