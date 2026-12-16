import { memo, useMemo, useRef, type KeyboardEvent } from 'react'
import { tokenizeSql } from '../../core/highlight'
import styles from './SqlViewer.module.css'

/** Acima disto o SQL aparece sem cores, para a tela continuar rápida. */
const HIGHLIGHT_LIMIT = 60_000

interface SqlViewerProps {
  sql: string
}

/** SQL somente leitura e colorido. Ctrl+A seleciona só o SQL. */
export const SqlViewer = memo(function SqlViewer({ sql }: SqlViewerProps) {
  const codeRef = useRef<HTMLElement>(null)
  const tokens = useMemo(() => (sql.length <= HIGHLIGHT_LIMIT ? tokenizeSql(sql) : null), [sql])

  const handleKeyDown = (event: KeyboardEvent) => {
    if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'a') return
    event.preventDefault()
    if (codeRef.current) getSelection()?.selectAllChildren(codeRef.current)
  }

  return (
    <pre className={styles.viewer} tabIndex={0} aria-label="SQL gerado" onKeyDown={handleKeyDown}>
      {sql ? (
        <code ref={codeRef}>
          {tokens
            ? tokens.map((token, index) =>
                token.kind === 'plain' ? (
                  token.text
                ) : (
                  <span key={index} className={styles[token.kind]}>
                    {token.text}
                  </span>
                ),
              )
            : sql}
        </code>
      ) : (
        <span className={styles.empty}>O SQL aparece aqui assim que você colar os dados.</span>
      )}
    </pre>
  )
})
