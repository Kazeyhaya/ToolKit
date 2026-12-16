import { useEffect, useState } from 'react'
import { readStorage, writeStorage } from '../utils/storage'

/** Estado lembrado entre visitas. `parse` recebe o que estava salvo (ou null) e devolve algo válido. */
export function useStored<T>(key: string, parse: (saved: unknown) => T) {
  const [value, setValue] = useState(() => parse(readStorage(key)))
  useEffect(() => writeStorage(key, value), [key, value])
  return [value, setValue] as const
}
