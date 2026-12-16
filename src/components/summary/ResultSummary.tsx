import type { Issue } from '../../core/types'
import { IssueItem } from './IssueItem'
import styles from './ResultSummary.module.css'

interface ResultSummaryProps {
  stats: string[]
  issues: Issue[]
  onSelectLine: (line: number) => void
}

/** Conferência do resultado: totais e pontos de atenção. */
export function ResultSummary({ stats, issues, onSelectLine }: ResultSummaryProps) {
  if (!stats.length && !issues.length) return null
  return (
    <section className={styles.summary} aria-label="Conferência" aria-live="polite">
      {stats.length > 0 && (
        <ul className={styles.stats}>
          {stats.map((stat, index) => (
            <li key={index}>{stat}</li>
          ))}
        </ul>
      )}
      {issues.length > 0 && (
        <ul className={styles.issues}>
          {issues.map((issue, index) => (
            <IssueItem key={index} issue={issue} onSelectLine={onSelectLine} />
          ))}
        </ul>
      )}
    </section>
  )
}
