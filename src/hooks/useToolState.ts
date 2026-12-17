import { useState } from 'react'

/** Estado de uma ferramenta simples. Fica só na memória: o que é colado não é salvo no navegador. */
export function useToolState<T extends object>(initial: T | (() => T)) {
  const [state, setState] = useState(initial)
  const update = (changes: Partial<T>) => setState((current) => ({ ...current, ...changes }))
  return [state, update] as const
}
