import { useState } from 'react'

export type NfeTool = 'key' | 'list' | 'danfe'

export interface NfeState {
  tool: NfeTool
  /** Texto do analisador de chave. */
  key: string
  /** Texto do formatador de chaves. */
  list: string
  dedupe: boolean
  onlyValid: boolean
  /** Nota mostrada na visualização, quando o XML é um lote. */
  invoice: number
}

const INITIAL: NfeState = { tool: 'key', key: '', list: '', dedupe: false, onlyValid: false, invoice: 0 }

/** Estado do "NF-e Toolkit". Fica só na memória: dados fiscais não são salvos no navegador. */
export function useNfeToolkit() {
  const [state, setState] = useState(INITIAL)
  const update = (changes: Partial<NfeState>) => setState((current) => ({ ...current, ...changes }))
  return { state, update }
}
