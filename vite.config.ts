import { createRequire } from 'node:module'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

/** Para testar o botão Executar: TOOLKIT_API=http://127.0.0.1:8787 npm run dev */
const api = process.env.TOOLKIT_API
const proxy = api ? { '/api': { target: api, changeOrigin: false } } : undefined

const { version } = createRequire(import.meta.url)('./package.json')

export default defineConfig({
  // Caminhos relativos: o build funciona em qualquer subpasta do servidor.
  base: './',
  // Versão do build, para a interface (na web). O desktop usa a sua própria.
  define: { __APP_VERSION__: JSON.stringify(version) },
  plugins: [react()],
  server: { proxy },
  preview: { proxy },
  test: { environment: 'node', include: ['src/**/*.test.ts', 'server/**/*.test.ts'] },
})
