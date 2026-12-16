import type { ReactNode } from 'react'
import styles from './Panel.module.css'

interface PanelProps {
  title: string
  description?: string
  /** Botões à direita do título. */
  actions?: ReactNode
  children: ReactNode
}

/** Moldura com título e ações, usada pela entrada, pelo resultado e pelos parâmetros. */
export function Panel({ title, description, actions, children }: PanelProps) {
  return (
    <section className={styles.panel} aria-label={title}>
      <header className={styles.header}>
        <div>
          <h2 className={styles.title}>{title}</h2>
          {description && <p className={styles.description}>{description}</p>}
        </div>
        {actions && <div className={styles.actions}>{actions}</div>}
      </header>
      {children}
    </section>
  )
}
