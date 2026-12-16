/*
 * Inicia o Vitest. No Windows, o terminal do VS Code abre a pasta como "c:\" e o
 * Vitest resolve os módulos como "C:\": ele acaba carregado duas vezes e nenhum
 * teste roda. Importá-lo com a letra da unidade em maiúscula evita o problema.
 */
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const vitest = resolve('node_modules/vitest/vitest.mjs')
const normalized = vitest.replace(/^[a-z]:/, (drive) => drive.toUpperCase())
await import(pathToFileURL(normalized).href)
