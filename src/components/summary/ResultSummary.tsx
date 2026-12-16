import type { Issue } from '../../core/types'
import { IssueItem } from './IssueItem'
import styles from './ResultSummary.module.css'

export interface IssueSource {
  /** Aparece antes da mensagem quando há mais de uma entrada. */
  label?: string
  issues: Issue[]
  onSelectLine: (line: number) => void
}

interface ResultSummaryProps {
  sources: IssueSource[]
  size?: 'normal' | 'large'
}

/** Pontos de atenção do resultado, com atalhos para as linhas que os causaram. */
export function ResultSummary({ sources, size = 'normal' }: ResultSummaryProps) {
  const total = sources.reduce((sum, { issues }) => sum + issues.length, 0)
  return (
    <section
      className={styles.summary}
      data-size={size}
      aria-label="Conferência"
      aria-live="polite"
      hidden={!total}
    >
      <h2 className={styles.title}>Conferência</h2>
      <ul className={styles.issues}>
        {sources.map(({ label, issues, onSelectLine }, source) =>
          issues.map((issue, index) => (
            <IssueItem key={`${source}:${index}`} issue={issue} label={label} onSelectLine={onSelectLine} />
          )),
        )}
      </ul>
    </section>
  )
}
