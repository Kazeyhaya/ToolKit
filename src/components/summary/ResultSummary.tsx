import { useId } from 'react'
import { plural } from '../../core/text'
import type { Issue } from '../../core/types'
import { Icon } from '../ui/Icon'
import { IssueItem } from './IssueItem'
import styles from './ResultSummary.module.css'

export interface IssueSource {
  /** Aparece antes da mensagem quando há mais de uma entrada. */
  label?: string
  issues: Issue[]
  onSelectLine: (line: number) => void
}

/** Conferência aberta ou recolhida, lembrada em cada ferramenta. */
export interface SummaryState {
  isOpen: boolean
  onToggle: (isOpen: boolean) => void
}

interface ResultSummaryProps extends SummaryState {
  sources: IssueSource[]
  size?: 'normal' | 'large'
}

/** Pontos de atenção do resultado, com atalhos para as linhas que os causaram. */
export function ResultSummary({ sources, size = 'normal', isOpen, onToggle }: ResultSummaryProps) {
  const listId = useId()
  const all = sources.flatMap(({ issues }) => issues)
  return (
    <section
      className={styles.summary}
      data-size={size}
      aria-label="Conferência"
      aria-live="polite"
      hidden={!all.length}
    >
      <h2 className={styles.title}>
        <button
          type="button"
          aria-expanded={isOpen}
          aria-controls={listId}
          title={isOpen ? 'Recolher a conferência' : 'Abrir a conferência'}
          onClick={() => onToggle(!isOpen)}
        >
          <Icon name="chevron" size={18} />
          Conferência
          {!isOpen && <Totals issues={all} />}
        </button>
      </h2>
      <ul id={listId} className={styles.issues} hidden={!isOpen}>
        {sources.map(({ label, issues, onSelectLine }, source) =>
          issues.map((issue, index) => (
            <IssueItem key={`${source}:${index}`} issue={issue} label={label} onSelectLine={onSelectLine} />
          )),
        )}
      </ul>
    </section>
  )
}

/** Resumo mostrado com a conferência recolhida, para nenhum erro passar despercebido. */
function Totals({ issues }: { issues: Issue[] }) {
  const count = (level: Issue['level']) => issues.filter((issue) => issue.level === level).length
  const errors = count('error')
  const warnings = count('warning')
  return (
    <span className={styles.totals}>
      {errors > 0 && <span className={styles.error}>{plural(errors, 'erro', 'erros')}</span>}
      {!errors && count('success') > 0 && <span className={styles.success}>Nenhum erro</span>}
      {warnings > 0 && (
        <span className={styles.warning}>{plural(warnings, 'ponto de atenção', 'pontos de atenção')}</span>
      )}
      {!errors && !warnings && !count('success') && <span>{plural(issues.length, 'aviso', 'avisos')}</span>}
    </span>
  )
}
