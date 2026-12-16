import type { ReactNode } from 'react'
import styles from './Panel.module.css'

interface PanelProps {
  title: string
  /** Número ao lado do título. */
  count?: number
  description?: string
  /** Botões à direita do título. */
  actions?: ReactNode
  /** Faixa de status embaixo do conteúdo. */
  footer?: ReactNode
  children: ReactNode
}

/** Área de trabalho com título, ações e faixa de status. */
export function Panel({ title, count, description, actions, footer, children }: PanelProps) {
  return (
    <section className={styles.panel} aria-label={title}>
      <header className={styles.header}>
        <h2 className={styles.title}>
          {title}
          {count !== undefined && <span className={styles.count}>{count.toLocaleString('pt-BR')}</span>}
        </h2>
        {actions && <div className={styles.actions}>{actions}</div>}
        {description && <p className={styles.description}>{description}</p>}
      </header>
      {children}
      {footer && <footer className={styles.footer}>{footer}</footer>}
    </section>
  )
}
