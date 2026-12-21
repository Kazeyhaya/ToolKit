import { useState } from 'react'

export type NfeTool = 'key' | 'list' | 'danfe' | 'rejection'

export interface NfeState {
  tool: NfeTool
  /** Texto do analisador de chave. null mostra a chave do XML carregado. */
  key: string | null
  /** Texto do formatador de chaves. */
  list: string
  dedupe: boolean
  onlyValid: boolean
  /** Nota escolhida no analisador e na visualização, quando o XML é um lote. */
  invoice: number
  /** Código ou texto procurado em Rejeições. */
  rejection: string
}

const INITIAL: NfeState = { tool: 'key', key: null, list: '', dedupe: false, onlyValid: false, invoice: 0, rejection: '' }

/** Estado do "NF-e Toolkit". Fica só na memória: dados fiscais não são salvos no navegador. */
export function useNfeToolkit() {
  const [state, setState] = useState(INITIAL)
  const update = (changes: Partial<NfeState>) => setState((current) => ({ ...current, ...changes }))
  return { state, update }
}
