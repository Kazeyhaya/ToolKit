// Copia o build do Vite (../dist) para ./app, de onde o Electron carrega a tela.
// Roda antes de "start" e "dist". Exige que o build da raiz ja exista.
import { access, cp, rm } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const dist = path.join(here, '..', 'dist')
const appDir = path.join(here, 'app')

try {
  await access(path.join(dist, 'index.html'))
} catch {
  console.error('dist/index.html nao encontrado. Rode "npm run build" na raiz do projeto antes.')
  process.exit(1)
}

await rm(appDir, { recursive: true, force: true })
await cp(dist, appDir, { recursive: true })
console.log('dist copiado para desktop/app')
