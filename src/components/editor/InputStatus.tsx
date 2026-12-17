import { plural } from '../../core/text'
import type { InputSummary } from '../../core/types'
import styles from './InputStatus.module.css'

const VISIBLE_LINES = 4

interface InputStatusProps {
  /** Ausente enquanto não há nada colado. */
  summary: InputSummary | undefined
  onSelectLine: (line: number) => void
}

/** Totais da entrada: itens, duplicados removidos e inválidos com o número da linha. */
export function InputStatus({ summary, onSelectLine }: InputStatusProps) {
  if (!summary) return <p className={styles.none}>Nada colado ainda</p>
  const { items, noun, duplicates, invalid, invalidLines, invalidNoun = ['inválido', 'inválidos'] } = summary
  const hidden = invalidLines.length - VISIBLE_LINES
  return (
    <div className={styles.status} role="status">
      <span className={styles.total}>{plural(items, ...noun)}</span>
      {duplicates !== null && (
        <span className={duplicates ? undefined : styles.none}>
          {plural(duplicates, 'duplicado removido', 'duplicados removidos')}
        </span>
      )}
      {invalid !== null && (
        <span className={invalid ? styles.invalid : styles.none}>
          {plural(invalid, ...invalidNoun)}
          {invalidLines.length > 0 && (
            <>
              {invalidLines.length === 1 ? ' na linha ' : ' nas linhas '}
              {invalidLines.slice(0, VISIBLE_LINES).map((line) => (
                <button
                  key={line}
                  type="button"
                  aria-label={`Ir para a linha ${line}`}
                  onClick={() => onSelectLine(line)}
                >
                  {line}
                </button>
              ))}
              {hidden > 0 && ` e mais ${hidden}`}
            </>
          )}
        </span>
      )}
    </div>
  )
}
