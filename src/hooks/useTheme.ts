import { useLayoutEffect, useState } from 'react'
import { readStorage, writeStorage } from '../utils/storage'

export type Theme = 'system' | 'light' | 'dark'

const STORAGE_KEY = 'sqlformater:theme'

function readTheme(): Theme {
  const saved = readStorage(STORAGE_KEY)
  return saved === 'light' || saved === 'dark' ? saved : 'system'
}

/** Tema da página. "system" acompanha a preferência do sistema operacional. */
export function useTheme() {
  const [theme, setTheme] = useState(readTheme)

  useLayoutEffect(() => {
    const root = document.documentElement
    if (theme === 'system') delete root.dataset.theme
    else root.dataset.theme = theme
    writeStorage(STORAGE_KEY, theme)
  }, [theme])

  return { theme, setTheme }
}
