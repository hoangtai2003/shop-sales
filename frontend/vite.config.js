import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // Khi code, /api được chuyển sang FastAPI đang chạy trên máy
    proxy: { '/api': process.env.API_URL || 'http://127.0.0.1:8000' },
  },
})
