import { useEffect, useState } from 'react'
import { copyText } from '../utils/clipboard'

export type CopyStatus = 'idle' | 'copied' | 'failed'

const FEEDBACK_MS = 2000

/** Copia um texto e mantém o resultado por um instante, para dar retorno no botão. */
export function useCopy() {
  const [status, setStatus] = useState<CopyStatus>('idle')

  useEffect(() => {
    if (status === 'idle') return
    const timer = setTimeout(() => setStatus('idle'), FEEDBACK_MS)
    return () => clearTimeout(timer)
  }, [status])

  const copy = async (text: string) => {
    if (text) setStatus((await copyText(text)) ? 'copied' : 'failed')
  }

  return { status, copy }
}
