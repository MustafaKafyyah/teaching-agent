import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Pass the page's own address through unchanged: the server only accepts requests from the page it was asked by.
const api = { target: `http://127.0.0.1:${process.env.PORT ?? 8787}`, changeOrigin: false }

export default defineConfig({
  plugins: [react()],
  server: { port: 5173, proxy: { '/api': api, '/pyodide': api } },
  build: { chunkSizeWarningLimit: 1200 },
})
