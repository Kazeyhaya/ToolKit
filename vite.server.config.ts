import { defineConfig } from 'vite'

/** O serviço do banco em um arquivo só, para copiar ao servidor e rodar com o Node. Sem dependências. */
export default defineConfig({
  publicDir: false,
  build: {
    ssr: 'server/main.ts',
    outDir: 'dist-server',
    emptyOutDir: true,
    target: 'node18',
    minify: false,
    rolldownOptions: { output: { entryFileNames: 'toolkit-api.mjs' } },
  },
})
