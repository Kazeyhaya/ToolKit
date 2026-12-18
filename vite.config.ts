import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

/** Para testar o botão Executar: TOOLKIT_API=http://127.0.0.1:8787 npm run dev */
const api = process.env.TOOLKIT_API
const proxy = api ? { '/api': { target: api, changeOrigin: false } } : undefined

export default defineConfig({
  // Caminhos relativos: o build funciona em qualquer subpasta do servidor.
  base: './',
  plugins: [react()],
  server: { proxy },
  preview: { proxy },
  test: { environment: 'node', include: ['src/**/*.test.ts', 'server/**/*.test.ts'] },
})
