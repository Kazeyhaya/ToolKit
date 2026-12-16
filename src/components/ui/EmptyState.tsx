import type { ReactNode } from 'react'
import styles from './EmptyState.module.css'
import { Icon, type IconName } from './Icon'

interface EmptyStateProps {
  icon: IconName
  title: string
  /** "error" troca a cor do ícone: algo impediu o resultado. */
  tone?: 'normal' | 'error'
  children?: ReactNode
  /** Botões para começar. */
  actions?: ReactNode
}

/** O que aparece onde o resultado vai ficar: o que falta e como começar. */
export function EmptyState({ icon, title, tone = 'normal', children, actions }: EmptyStateProps) {
  return (
    <div className={styles.empty} data-tone={tone} role="status">
      <span className={styles.icon}>
        <Icon name={icon} size={26} />
      </span>
      <p className={styles.title}>{title}</p>
      {children && <p className={styles.text}>{children}</p>}
      {actions && <div className={styles.actions}>{actions}</div>}
    </div>
  )
}
