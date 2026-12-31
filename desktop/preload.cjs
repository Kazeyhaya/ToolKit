// Expõe só a versão do app ao renderer, de forma segura (contextIsolation).
// A versão chega por argumento do processo (ver main.cjs), porque o preload
// roda em sandbox e não lê arquivos.
const { contextBridge } = require('electron')

const prefixo = '--toolkit-version='
const arg = process.argv.find((a) => a.startsWith(prefixo))
const version = arg ? arg.slice(prefixo.length) : ''

contextBridge.exposeInMainWorld('toolkit', { version })
