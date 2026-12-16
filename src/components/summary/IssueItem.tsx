import type { Issue, IssueLevel } from '../../core/types'
import { Icon } from '../ui/Icon'
import styles from './ResultSummary.module.css'

const LEVEL_LABELS: Record<IssueLevel, string> = {
  error: 'Erro',
  warning: 'Atenção',
  info: 'Informação',
  success: 'Aprovado',
}

const VISIBLE_LINES = 8

interface IssueItemProps {
  issue: Issue
  label?: string
  onSelectLine: (line: number) => void
}

/** Um aviso, com atalhos para as linhas coladas que o causaram. */
export function IssueItem({ issue, label, onSelectLine }: IssueItemProps) {
  const { level, message, lines = [], help } = issue
  const hidden = lines.length - VISIBLE_LINES
  return (
    <li className={styles.issue}>
      <span className={styles[level]} role="img" aria-label={LEVEL_LABELS[level]}>
        <Icon name={level} size={17} />
      </span>
      <div>
        {label && <span className={styles.label}>{label}: </span>}
        {message}
        {lines.length > 0 && (
          <span className={styles.lines}>
            {lines.length === 1 ? 'Linha' : 'Linhas'}
            {lines.slice(0, VISIBLE_LINES).map((line) => (
              <button
                key={line}
                type="button"
                aria-label={`Ir para a linha ${line}`}
                onClick={() => onSelectLine(line)}
              >
                {line}
              </button>
            ))}
            {hidden > 0 && `e mais ${hidden}`}
          </span>
        )}
        {help && (
          <a className={styles.help} href={help.url} title={help.title} target="_blank" rel="noreferrer">
            {help.label}
            <Icon name="external" size={14} />
          </a>
        )}
      </div>
    </li>
  )
}
