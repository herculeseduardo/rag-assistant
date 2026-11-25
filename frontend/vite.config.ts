import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    strictPort: true,
    // Em desenvolvimento, /api vai para o backend Nest (evita CORS)
    proxy: { '/api': 'http://localhost:3000' },
  },
})
